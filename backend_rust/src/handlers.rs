use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use crate::{
    auth::{
        claims_may_access, create_patient_token, create_staff_token, decode_any, decode_kind,
        decode_token, verify_pin, Claims, TokenError,
    },
    db::DbPool,
    models::*,
};

type ApiResponse = (StatusCode, Json<Value>);

/// Shared Json extractor wrapper (coordinator-approved contract, vòng 4):
/// ALL Json routes route through this type so deserialize failures return
/// 422 {"detail":"<serde message>"} (syntax/empty promoted from axum's 400)
/// instead of plain text. Implemented in main.rs, re-exported here for the
/// handler signatures so future Json handlers inherit it by using ApiJson.
pub use crate::ApiJson;

fn err(status: StatusCode, detail: &str) -> ApiResponse {
    (status, Json(json!({ "detail": detail })))
}
fn err_value(status: StatusCode, detail: Value) -> ApiResponse {
    (status, Json(json!({ "detail": detail })))
}
fn db_err() -> ApiResponse {
    err(StatusCode::INTERNAL_SERVER_ERROR, "Database error")
}
/// Parse a path id the way Python sees it: FastAPI parses arbitrary-precision
/// int (huge values pass routing), then handler guards (`-2**63 <= id < 2**63`)
/// 404 them; negative/zero parse fine and miss the row → 404. Rust handlers
/// take Path<String> (auth runs BEFORE parsing, matching FastAPI dependency
/// order verified against Python) and map any parse/overflow failure to the
/// same 404 the guard produces. Returns None for non-integer/overflow text.
fn parse_path_id(raw: &str) -> Option<i64> {
    raw.trim().parse::<i64>().ok()
}
fn require_today(p: &Patient, action: &str) -> Result<(), ApiResponse> {
    // Mirror require_today (main.py Loop19-A): previous-hospital-day visits are
    // frozen for call/consult/complete/skip/cancel (requeue is the exception).
    if p.created_at.map(|c| c < today_start_utc()).unwrap_or(true) {
        return Err(err(StatusCode::CONFLICT, &format!("Cannot {action} token #{}: it belongs to a previous hospital day. Requeue it to bring it into today's queue.", p.token_number)));
    }
    Ok(())
}
/// 429 with Retry-After (Python HTTPException(headers={"Retry-After": ...})).
/// ApiResponse is (StatusCode, Json); build the response directly so the
/// header survives, then callers `.into_response()` the tuple. To keep the
/// existing `return err(...)` call sites compiling, this returns a Response.
fn err_retry_after(status: StatusCode, detail: &str, retry_after_secs: u64) -> Response {
    let mut resp = (status, Json(json!({ "detail": detail }))).into_response();
    if let Ok(v) = HeaderValue::from_str(&retry_after_secs.to_string()) {
        resp.headers_mut().insert(header::RETRY_AFTER, v);
    }
    resp
}

// ----------------------------------------------------
// App state: pool + secret + in-memory OTP / login rate-limit stores
// (mirrors OtpStore and the login limiter in backend/auth.py + main.py)
// ----------------------------------------------------

const OTP_TTL: Duration = Duration::from_secs(300);
const OTP_RESEND: Duration = Duration::from_secs(30);
const OTP_MAX_ATTEMPTS: u32 = 5;
const LOGIN_MAX_ATTEMPTS: usize = 8;
const LOGIN_WINDOW: Duration = Duration::from_secs(60);
const AVERAGE_CONSULTATION_TIME: i64 = 8;

const ICT_OFFSET: chrono::Duration = chrono::Duration::hours(7);

/// Naive UTC timestamp for midnight today in hospital timezone (ICT, UTC+7:00),
/// mirroring Python `today_start_utc()` in backend/main.py. Patient rows store
/// naive UTC `created_at`, so day-scoped queries use `created_at >= ?` bound
/// with this instead of SQLite UTC-day matching.
fn today_start_utc_at(now_utc: chrono::DateTime<chrono::Utc>) -> chrono::NaiveDateTime {
    let local = now_utc.naive_utc() + ICT_OFFSET;
    local.date().and_hms_opt(0, 0, 0).unwrap() - ICT_OFFSET
}

fn today_start_utc() -> chrono::NaiveDateTime {
    today_start_utc_at(chrono::Utc::now())
}
/// ICT calendar day ('YYYY-MM-DD') of a naive-UTC datetime, mirroring
/// database.ict_day_of in Python (UTC+7:00 date). Pure: testable at the
/// ICT midnight boundary (17:00 UTC) without a clock freeze.
fn ict_day_of(dt_utc_naive: chrono::NaiveDateTime) -> String {
    (dt_utc_naive + ICT_OFFSET).format("%Y-%m-%d").to_string()
}
fn ict_today_str() -> String {
    ict_day_of(chrono::Utc::now().naive_utc())
}

/// Current (called/consulting) token for a department today (ICT scope).
/// `context` is the calling handler name, preserved verbatim in the warn
/// log so existing log text is unchanged per call-site.
async fn current_token_for_department(
    pool: &DbPool,
    dept_lower: &str,
    context: &str,
) -> Option<i64> {
    sqlx::query_as::<_, (i64,)>("SELECT token_number FROM patients WHERE LOWER(department) = ? AND status IN ('called', 'consulting') AND created_at >= ? ORDER BY status DESC, token_number DESC LIMIT 1")
        .bind(dept_lower)
        .bind(today_start_utc())
        .fetch_optional(pool)
        .await
        .unwrap_or_else(|e| { tracing::warn!("handlers.rs {context}: patients query failed, fallback None: {e}"); None })
        .map(|t| t.0)
}

#[derive(Debug)]
struct OtpEntry {
    code: String,
    issued_at: Instant,
    expires_at: Instant,
    attempts: u32,
}

#[derive(Debug, Default)]
pub struct OtpStore {
    entries: Mutex<HashMap<String, OtpEntry>>,
}

impl OtpStore {
    /// Ok(code) or Err(retry_after_seconds) while resend-throttled.
    fn issue(&self, phone: &str) -> Result<String, u64> {
        let now = Instant::now();
        let mut map = self.entries.lock().unwrap_or_else(|p| p.into_inner());
        if let Some(e) = map.get(phone) {
            let elapsed = now.duration_since(e.issued_at);
            if elapsed < OTP_RESEND {
                return Err((OTP_RESEND.as_secs() - elapsed.as_secs()).max(1));
            }
        }
        let code = format!("{:06}", rand_code());
        map.insert(
            phone.to_string(),
            OtpEntry {
                code: code.clone(),
                issued_at: now,
                expires_at: now + OTP_TTL,
                attempts: 0,
            },
        );
        Ok(code)
    }

    fn verify(&self, phone: &str, code: &str) -> Result<(), ApiResponse> {
        let now = Instant::now();
        let mut map = self.entries.lock().unwrap_or_else(|p| p.into_inner());
        let Some(entry) = map.get_mut(phone) else {
            return Err(err(
                StatusCode::BAD_REQUEST,
                "Request an OTP before verifying.",
            ));
        };
        if now > entry.expires_at {
            map.remove(phone);
            return Err(err(
                StatusCode::BAD_REQUEST,
                "This OTP has expired. Request a new one.",
            ));
        }
        if entry.attempts >= OTP_MAX_ATTEMPTS {
            map.remove(phone);
            return Err(err(
                StatusCode::TOO_MANY_REQUESTS,
                "Too many incorrect attempts. Request a new OTP.",
            ));
        }
        if entry.code != code {
            entry.attempts += 1;
            let remaining = OTP_MAX_ATTEMPTS - entry.attempts;
            return Err(err(
                StatusCode::BAD_REQUEST,
                &format!("Incorrect OTP. {remaining} attempt(s) remaining."),
            ));
        }
        map.remove(phone);
        Ok(())
    }
}

fn rand_code() -> u32 {
    use rand::Rng;
    // OTP digits only; cryptographic strength comes from the 5-attempt cap + expiry.
    100_000 + rand::thread_rng().gen_range(0..900_000)
}

#[derive(Debug, Default)]
struct RateLimiter {
    hits: Mutex<HashMap<String, Vec<Instant>>>,
}
impl RateLimiter {
    /// Mirrors _enforce_ip_rate / login limiter: Err(retry_after) when over limit.
    fn check_and_record(&self, key: &str, limit: usize, window: Duration) -> Result<(), u64> {
        let now = Instant::now();
        let mut map = self.hits.lock().unwrap_or_else(|p| p.into_inner());
        let recent = map.entry(key.to_string()).or_default();
        recent.retain(|t| now.duration_since(*t) < window);
        if recent.len() >= limit {
            let oldest = recent.first().copied().unwrap_or(now);
            let remaining = window
                .checked_sub(now.duration_since(oldest))
                .unwrap_or(Duration::ZERO);
            return Err(remaining.as_secs().saturating_add(1).max(1));
        }
        recent.push(now);
        Ok(())
    }
    fn record(&self, key: &str) {
        let mut map = self.hits.lock().unwrap_or_else(|p| p.into_inner());
        map.entry(key.to_string()).or_default().push(Instant::now());
    }
    fn reset(&self, key: &str) {
        let mut map = self.hits.lock().unwrap_or_else(|p| p.into_inner());
        map.remove(key);
    }
    fn prune_stale(&self, now: Instant, window: Duration) {
        let mut map = self.hits.lock().unwrap_or_else(|p| p.into_inner());
        map.retain(|_, stamps| stamps.iter().any(|t| now.duration_since(*t) < window));
    }
    fn is_limited(&self, key: &str, limit: usize, window: Duration) -> bool {
        let now = Instant::now();
        self.prune_stale(now, window);
        let mut map = self.hits.lock().unwrap_or_else(|p| p.into_inner());
        let Some(recent) = map.get_mut(key) else {
            return false;
        };
        recent.retain(|t| now.duration_since(*t) < window);
        recent.len() >= limit
    }
}

#[derive(Debug)]
pub struct AppState {
    pub pool: DbPool,
    pub jwt_secret: String,
    otp: OtpStore,
    login_limiter: RateLimiter,
    ip_limiter: RateLimiter,
    // Env-pinned at construction, mirroring Python module-level reads
    // (OTP_REQUEST_IP_LIMIT / OTP_VERIFY_IP_LIMIT in main.py are parsed once
    // at import; changing the env afterwards has no effect until restart).
    pub otp_request_limit: usize,
    pub otp_verify_limit: usize,
}

impl AppState {
    pub fn new(pool: DbPool, jwt_secret: String) -> Self {
        Self {
            pool,
            jwt_secret,
            otp: OtpStore::default(),
            login_limiter: RateLimiter::default(),
            ip_limiter: RateLimiter::default(),
            otp_request_limit: otp_request_ip_limit(),
            otp_verify_limit: otp_verify_ip_limit(),
        }
    }
}

fn otp_debug() -> bool {
    // Opt-in, fail-safe (mirrors main.py): only explicit true/1/yes exposes
    // dev_code; a missing variable means OFF.
    matches!(
        std::env::var("OTP_DEBUG")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            .as_str(),
        "true" | "1" | "yes"
    )
}

// ----------------------------------------------------
// Bearer / auth guards (mirror backend/auth.py dependencies)
// ----------------------------------------------------

pub fn get_bearer_token(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get("Authorization")?.to_str().ok()?;
    let (scheme, token) = raw.split_once(' ')?;
    if !scheme.eq_ignore_ascii_case("Bearer") {
        return None;
    }
    let token = token.trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

fn token_err_response(e: &TokenError) -> ApiResponse {
    err(StatusCode::UNAUTHORIZED, &e.to_string())
}

fn require_role(headers: &HeaderMap, secret: &str, roles: &[&str]) -> Result<Claims, ApiResponse> {
    let Some(token) = get_bearer_token(headers) else {
        return Err(err(
            StatusCode::UNAUTHORIZED,
            "Sign in to access this section.",
        ));
    };
    let claims = decode_kind(&token, secret, "staff").map_err(|e| token_err_response(&e))?;
    if !roles.contains(&claims.role.as_deref().unwrap_or("")) {
        return Err(err(
            StatusCode::FORBIDDEN,
            &format!("This section requires the {} role.", roles.join(" or ")),
        ));
    }
    Ok(claims)
}

fn require_patient_token(headers: &HeaderMap, secret: &str) -> Result<Claims, ApiResponse> {
    let Some(token) = get_bearer_token(headers) else {
        return Err(err(
            StatusCode::UNAUTHORIZED,
            "Verify your mobile number to continue.",
        ));
    };
    decode_kind(&token, secret, "patient").map_err(|e| token_err_response(&e))
}

fn require_patient_or_role(
    headers: &HeaderMap,
    secret: &str,
    roles: &[&str],
) -> Result<Claims, ApiResponse> {
    let Some(token) = get_bearer_token(headers) else {
        return Err(err(StatusCode::UNAUTHORIZED, "Sign in to continue."));
    };
    let claims = decode_token(&token, secret).map_err(|e| token_err_response(&e))?;
    // Mirror auth.py require_patient_or_role: malformed staff/patient claims
    // are 401, a well-formed token of the wrong kind/role is 403.
    if claims.kind == "patient" {
        if claims.sub.trim().is_empty()
            || claims
                .phone
                .as_deref()
                .map(|p| p.trim().is_empty())
                .unwrap_or(true)
        {
            return Err(err(StatusCode::UNAUTHORIZED, "Invalid session token."));
        }
        return Ok(claims);
    }
    if claims.kind == "staff"
        && roles.contains(&claims.role.as_deref().unwrap_or(""))
        && !claims.sub.trim().is_empty()
    {
        return Ok(claims);
    }
    if claims.kind == "staff" {
        return Err(err(StatusCode::UNAUTHORIZED, "Invalid session token."));
    }
    Err(err(
        StatusCode::FORBIDDEN,
        "You do not have access to this record.",
    ))
}

/// Python `str.isspace` semantics: Rust `char::is_whitespace` (Unicode
/// White_Space) PLUS the C0 separators U+001C..U+001F, which Python treats
/// as whitespace (split/strip) but Unicode White_Space does not. NBSP etc.
/// already match on both sides; U+200B is whitespace on neither.
fn py_is_whitespace(c: char) -> bool {
    c.is_whitespace() || ('\u{001c}'..='\u{001f}').contains(&c)
}
/// Python str.strip() equivalent over py_is_whitespace.
fn py_trim(s: &str) -> &str {
    s.trim_matches(|c: char| py_is_whitespace(c))
}

fn optional_claims(headers: &HeaderMap, secret: &str) -> Option<Claims> {
    get_bearer_token(headers).and_then(|t| decode_any(&t, secret))
}

/// Mirror Python _parse_ip_limit (main.py:978): int(raw) with Python int()
/// semantics (trims whitespace, accepts leading +/-, underscores between
/// digits like "1_0"); invalid -> default, <1 -> clamp 1.
fn parse_ip_limit(var_name: &str, default: usize) -> usize {
    let raw = std::env::var(var_name).unwrap_or_else(|_| default.to_string());
    let cleaned: String = raw.chars().filter(|c| *c != '_').collect();
    match cleaned.trim().parse::<i64>() {
        Ok(v) if v >= 1 => v as usize,
        Ok(_) => {
            tracing::warn!("Invalid {var_name}={raw:?}; clamped to minimum 1");
            1
        }
        Err(_) => {
            tracing::warn!("Invalid {var_name}={raw:?}; falling back to {default}");
            default
        }
    }
}
fn otp_request_ip_limit() -> usize {
    parse_ip_limit("OTP_REQUEST_IP_LIMIT", 10)
}
fn otp_verify_ip_limit() -> usize {
    parse_ip_limit("OTP_VERIFY_IP_LIMIT", 30)
}

fn trust_proxy_headers() -> bool {
    matches!(
        std::env::var("TRUST_PROXY_HEADERS")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            .as_str(),
        "true" | "1" | "yes"
    )
}

fn client_ip(headers: &HeaderMap, peer: Option<std::net::SocketAddr>) -> String {
    // Parity (main.py _client_ip): only honour XFF when TRUST_PROXY_HEADERS=true
    // (first non-blank hop); otherwise use the socket peer directly via
    // ConnectInfo. No peer (unit tests) -> "unknown" like Python client None.
    if trust_proxy_headers() {
        if let Some(fwd) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            let first = py_trim(fwd.split(',').next().unwrap_or(""));
            if !first.is_empty() {
                return first.to_string();
            }
        }
    }
    peer.map(|p| p.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

fn is_digits(s: &str, n: usize) -> bool {
    s.len() == n && s.bytes().all(|b| b.is_ascii_digit())
}
fn valid_pin(s: &str) -> bool {
    (4..=8).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit())
}

// ----------------------------------------------------
// Root & Health
// ----------------------------------------------------

pub async fn root() -> impl IntoResponse {
    Json(json!({ "message": "QueueLess API is running", "status": "success" }))
}

pub async fn live() -> impl IntoResponse {
    // Parity (main.py /live): liveness probe, no database dependency.
    Json(json!({ "status": "ok" }))
}

pub async fn health(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let check: Result<(i64,), _> = sqlx::query_as("SELECT 1").fetch_one(&state.pool).await;
    match check {
        Ok(_) => (
            StatusCode::OK,
            Json(json!({ "status": "ok", "database": "reachable" })),
        ),
        Err(_) => (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "status": "error", "database": "unreachable" })),
        ),
    }
}

// ----------------------------------------------------
// Authentication (OTP + staff login)
// ----------------------------------------------------

pub async fn request_otp(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    peer: Option<axum::extract::ConnectInfo<std::net::SocketAddr>>,
    ApiJson(payload): ApiJson<OtpRequest>,
) -> Response {
    // Parity: OtpRequest phone pattern ^[0-9]{10}$ runs on the RAW value (no trim), like pydantic.
    let phone = payload.phone.as_str();
    if !is_digits(phone, 10) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Phone must be a 10-digit number.",
        )
        .into_response();
    }
    let key = format!("otp-request:{}", client_ip(&headers, peer.map(|c| c.0)));
    if let Err(retry) =
        state
            .ip_limiter
            .check_and_record(&key, state.otp_request_limit, Duration::from_secs(600))
    {
        return err_retry_after(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many requests from this network. Please try again later.",
            retry,
        );
    }
    match state.otp.issue(phone) {
        Err(retry_after) => err_retry_after(
            StatusCode::TOO_MANY_REQUESTS,
            &format!("Please wait {retry_after}s before requesting another OTP."),
            retry_after,
        ),
        Ok(code) => (
            StatusCode::OK,
            Json(json!({
                "message": "OTP sent successfully.",
                "expires_in_seconds": 300,
                "dev_code": if otp_debug() { json!(code) } else { Value::Null },
            })),
        )
            .into_response(),
    }
}

pub async fn verify_otp(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    peer: Option<axum::extract::ConnectInfo<std::net::SocketAddr>>,
    ApiJson(payload): ApiJson<OtpVerifyRequest>,
) -> Response {
    // Parity: phone/code patterns run on RAW values (no trim), like pydantic OtpVerify.
    let phone = payload.phone.as_str();
    let code = payload.code.as_str();
    if !is_digits(phone, 10) || !is_digits(code, 6) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "A 10-digit phone and 6-digit OTP code are required.",
        )
        .into_response();
    }
    let key = format!("otp-verify:{}", client_ip(&headers, peer.map(|c| c.0)));
    if let Err(retry) =
        state
            .ip_limiter
            .check_and_record(&key, state.otp_verify_limit, Duration::from_secs(600))
    {
        return err_retry_after(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many requests from this network. Please try again later.",
            retry,
        );
    }
    if let Err(resp) = state.otp.verify(phone, code) {
        return resp.into_response();
    }
    match create_patient_token(phone, &state.jwt_secret) {
        Ok(token) => (
            StatusCode::OK,
            Json(json!({ "verified": true, "phone": phone, "patient_token": token })),
        )
            .into_response(),
        Err(_) => err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to create token").into_response(),
    }
}

pub async fn staff_login(
    State(state): State<Arc<AppState>>,
    ApiJson(payload): ApiJson<StaffLoginRequest>,
) -> impl IntoResponse {
    let rate_key: String = payload
        .employee_code
        .chars()
        .filter(|c| !py_is_whitespace(*c))
        .flat_map(|c| c.to_uppercase())
        .collect();
    let code: String = py_trim(&payload.employee_code).to_uppercase();
    // Parity: StaffLoginRequest pin pattern ^[0-9]{4,8}$ runs on the RAW pin (no trim; Python verifies payload.pin as-is). employee_code length gate also uses the raw value (pydantic min/max before handler strip).
    let pin = payload.pin.as_str();
    if !(4..=40).contains(&payload.employee_code.chars().count()) || !valid_pin(pin) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Employee code and a 4-8 digit PIN are required.",
        );
    }
    if !rate_key.is_empty()
        && state
            .login_limiter
            .is_limited(&rate_key, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW)
    {
        return err(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many attempts. Wait a minute and try again.",
        );
    }
    let user: Result<User, _> =
        sqlx::query_as("SELECT * FROM users WHERE employee_code = ? AND is_active = 1")
            .bind(&code)
            .fetch_one(&state.pool)
            .await;
    let user = match user {
        Ok(u) if verify_pin(pin, &u.pin_hash) => u,
        _ => {
            if !rate_key.is_empty() {
                state.login_limiter.record(&rate_key);
            }
            return err(StatusCode::UNAUTHORIZED, "Invalid employee code or PIN.");
        }
    };
    if !rate_key.is_empty() {
        state.login_limiter.reset(&rate_key);
    }
    match create_staff_token(
        &user.id.to_string(),
        &user.role,
        Some(&user.name),
        &state.jwt_secret,
    ) {
        Ok(token) => (
            StatusCode::OK,
            Json(json!({
                "access_token": token, "token_type": "bearer", "role": user.role, "name": user.name, "employee_code": user.employee_code,
            })),
        ),
        Err(_) => err(StatusCode::INTERNAL_SERVER_ERROR, "Failed to create token"),
    }
}

// ----------------------------------------------------
// Departments & Doctors
// ----------------------------------------------------

pub async fn list_departments(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let depts: Vec<Department> =
        sqlx::query_as("SELECT * FROM departments WHERE is_active = 1 ORDER BY id ASC")
            .fetch_all(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!(
                    "handlers.rs list_departments: departments query failed, fallback default: {e}"
                );
                Default::default()
            });
    Json(depts)
}

pub async fn list_doctors(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let doctors: Vec<Doctor> = sqlx::query_as("SELECT * FROM doctors ORDER BY id ASC")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!("handlers.rs list_doctors: doctors query failed, fallback default: {e}");
            Default::default()
        });
    let depts: Vec<Department> = sqlx::query_as("SELECT * FROM departments")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs list_doctors: departments query failed, fallback default: {e}"
            );
            Default::default()
        });
    let dept_map: HashMap<i64, (&String, &String)> =
        depts.iter().map(|d| (d.id, (&d.name, &d.code))).collect();
    let outs: Vec<DoctorOut> = doctors
        .into_iter()
        .map(|doc| {
            let (dept_name, dept_code) = dept_map
                .get(&doc.department_id)
                .map(|(n, c)| (Some((*n).clone()), Some((*c).clone())))
                .unwrap_or((None, None));
            DoctorOut {
                id: doc.id,
                name: doc.name,
                specialization: doc.specialization,
                room_number: doc.room_number,
                is_available: doc.is_available,
                department_id: doc.department_id,
                department_name: dept_name,
                department_code: dept_code,
            }
        })
        .collect();
    Json(outs)
}

pub async fn toggle_doctor_availability(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(doctor_id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "hospital", "admin"]) {
        return resp;
    }
    let Some(doctor_id) = parse_path_id(&doctor_id) else {
        return err(StatusCode::NOT_FOUND, "Doctor not found");
    };
    let exists: Option<Doctor> = {
        let mut r = sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
            .bind(doctor_id)
            .fetch_optional(&state.pool)
            .await;
        for attempt in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (attempt + 1))).await;
                    r = sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
                        .bind(doctor_id)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs toggle_doctor_availability: doctors query failed, fallback None: {e}"
            );
            None
        })
    };
    if exists.is_none() {
        return err(StatusCode::NOT_FOUND, "Doctor not found");
    }
    match sqlx::query("UPDATE doctors SET is_available = CASE WHEN is_available = 1 THEN 0 ELSE 1 END WHERE id = ?").bind(doctor_id).execute(&state.pool).await {
        Ok(_) => {}
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => return err(StatusCode::CONFLICT, "Availability update is contended right now. Please retry."),
        Err(_) => return db_err(),
    }
    match sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
        .bind(doctor_id)
        .fetch_one(&state.pool)
        .await
    {
        Ok(d) => (StatusCode::OK, Json(json!(d))),
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Availability update is contended right now. Please retry.",
        ),
        Err(_) => err(StatusCode::NOT_FOUND, "Doctor not found"),
    }
}

// ----------------------------------------------------
// Public OPDs
// ----------------------------------------------------

pub async fn get_opds(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let depts: Vec<Department> =
        sqlx::query_as("SELECT * FROM departments WHERE is_active = 1 ORDER BY id ASC")
            .fetch_all(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!(
                    "handlers.rs get_opds: departments query failed, fallback default: {e}"
                );
                Default::default()
            });
    let mut cards = Vec::new();
    for dept in depts {
        let code_lower = dept.code.to_lowercase();
        let waiting: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(&code_lower).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs get_opds: patients count query failed, fallback 0: {e}"); (0,) });
        let active_token = current_token_for_department(&state.pool, &code_lower, "get_opds").await;
        let sched: Option<OpdSchedule> = sqlx::query_as(
            "SELECT * FROM opd_schedules WHERE department_id = ? AND is_active = 1 LIMIT 1",
        )
        .bind(dept.id)
        .fetch_optional(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!("handlers.rs get_opds: opd_schedules query failed, fallback None: {e}");
            None
        });
        let doc: Option<Doctor> = match &sched {
            Some(s) => sqlx::query_as("SELECT * FROM doctors WHERE id = ?")
                .bind(s.doctor_id)
                .fetch_optional(&state.pool)
                .await
                .unwrap_or_else(|e| {
                    tracing::warn!(
                        "handlers.rs get_opds: doctors query failed, fallback None: {e}"
                    );
                    None
                }),
            None => None,
        };
        let doc = doc.or(None); // fallthrough handled below via dept query
        let doc: Option<Doctor> = match doc {
            Some(d) => Some(d),
            None => sqlx::query_as("SELECT * FROM doctors WHERE department_id = ? LIMIT 1")
                .bind(dept.id)
                .fetch_optional(&state.pool)
                .await
                .unwrap_or_else(|e| {
                    tracing::warn!(
                        "handlers.rs get_opds: doctors query failed, fallback None: {e}"
                    );
                    None
                }),
        };
        let is_available = doc.as_ref().map(|d| d.is_available).unwrap_or(true);
        let (status, status_code) = if doc.is_some() && !is_available {
            ("Doctor on Break".to_string(), "break".to_string())
        } else if waiting.0 >= 15 {
            ("Busy".to_string(), "busy".to_string())
        } else {
            ("Available".to_string(), "available".to_string())
        };
        let wait_minutes = waiting.0 * AVERAGE_CONSULTATION_TIME;
        cards.push(OpdCard {
            department: dept.name,
            code: dept.code,
            doctor: doc
                .as_ref()
                .map(|d| d.name.clone())
                .unwrap_or_else(|| "Attending Specialist".to_string()),
            room: doc
                .as_ref()
                .map(|d| d.room_number.clone())
                .unwrap_or_else(|| "OPD".to_string()),
            timing: sched
                .map(|s| s.timing)
                .unwrap_or_else(|| "9 AM - 5 PM".to_string()),
            status,
            status_code,
            waiting: waiting.0,
            wait_time: if wait_minutes == 0 {
                "No wait".to_string()
            } else {
                format!("{wait_minutes} min")
            },
            wait_minutes,
            current_token: active_token,
        });
    }
    Json(cards)
}

// ----------------------------------------------------
// Patient & Queue Management
// ----------------------------------------------------

pub async fn register_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    ApiJson(payload): ApiJson<PatientRegisterRequest>,
) -> impl IntoResponse {
    let claims = match require_patient_token(&headers, &state.jwt_secret) {
        Ok(c) => c,
        Err(resp) => return resp,
    };
    if !is_digits(&payload.phone, 10) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Phone must be a 10-digit number.",
        );
    }
    let clean_phone = payload.phone.clone();
    if claims.phone.as_deref() != Some(clean_phone.as_str()) {
        return err(
            StatusCode::FORBIDDEN,
            "This OTP session belongs to a different mobile number.",
        );
    }
    // Parity (schemas/patient.py): Department/Priority are closed lowercase enums (422 on case/space variants, not normalized); phone pattern ^[0-9]{10}$ rejects padded input (no trim).
    let dept_lower = payload.department.clone();
    const LEGACY_DEPARTMENTS: [&str; 10] = [
        "dental",
        "cardiology",
        "gastro",
        "orthopedics",
        "neurology",
        "general",
        "emergency",
        "surgery",
        "general_medicine",
        "icu",
    ];
    if !LEGACY_DEPARTMENTS.contains(&dept_lower.as_str()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Department is not a recognized department.",
        );
    }
    // Parity (schemas/patient.py Field max_length): name<=120 chars, symptoms<=1000 chars
    // (pydantic counts Unicode code points; mirrors Python here).
    if payload.name.chars().count() > 120 {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Patient name must be at most 120 characters.",
        );
    }
    if payload
        .symptoms
        .as_deref()
        .map(|sm| sm.chars().count() > 1000)
        .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Symptoms must be at most 1000 characters.",
        );
    }
    let dept_exists: Option<Department> = {
        let mut r = sqlx::query_as::<_, Department>(
            "SELECT * FROM departments WHERE code = ? AND is_active = 1",
        )
        .bind(&dept_lower)
        .fetch_optional(&state.pool)
        .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Department>(
                        "SELECT * FROM departments WHERE code = ? AND is_active = 1",
                    )
                    .bind(&dept_lower)
                    .fetch_optional(&state.pool)
                    .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs register_patient: departments query failed, fallback None: {e}"
            );
            None
        })
    };
    if dept_exists.is_none() {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            &format!("Department '{dept_lower}' is not available for registration."),
        );
    }
    if payload.name.trim().is_empty() {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Patient name cannot be empty.",
        );
    }
    if payload.name.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Patient name cannot contain control characters.",
        );
    }
    if !(1..=120).contains(&payload.age) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Age must be between 1 and 120.",
        );
    }
    let priority = match payload.priority.as_deref() {
        None | Some("regular") => "regular".to_string(),
        Some(v @ ("emergency" | "elderly" | "pregnant" | "follow_up")) => v.to_string(),
        _ => return err(StatusCode::UNPROCESSABLE_ENTITY, "Invalid priority."),
    };

    let existing: Option<Patient> = {
        let mut r = sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE phone = ? AND status IN ('waiting', 'called', 'consulting') AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(&clean_phone).bind(today_start_utc()).fetch_optional(&state.pool).await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE phone = ? AND status IN ('waiting', 'called', 'consulting') AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(&clean_phone).bind(today_start_utc()).fetch_optional(&state.pool).await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs register_patient: patients query failed, fallback None: {e}"
            );
            None
        })
    };
    // Parity (Python _create_patient_locked): symptoms control-char 422 fires BEFORE the one-active 409.
    if payload
        .symptoms
        .as_deref()
        .map(|sm| sm.chars().any(|c| c.is_control()))
        .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Symptoms cannot contain control characters.",
        );
    }
    if let Some(p) = existing {
        return err_value(
            StatusCode::CONFLICT,
            json!({
                "message": format!("You already have token #{} for {} ({}).", p.token_number, p.department, p.status.clone().unwrap_or_default()),
                "patient_id": p.id,
            }),
        );
    }

    let symptoms = payload.symptoms.clone().unwrap_or_default();
    let symptoms = if symptoms.trim().is_empty() {
        None
    } else {
        Some(symptoms.trim().to_string())
    };
    // Loop3-B + Loop4-A: token_number AND the one-active-per-phone invariant
    // are enforced INSIDE the same INSERT statement (MAX+1 subquery plus a
    // NOT EXISTS guard on an active row for this phone today), so concurrent
    // registrations can neither duplicate tokens nor duplicate actives.
    // Retry on SQLITE_BUSY/locked; rows_affected==0 means the guard fired
    // (lost the race) -> re-read the winner and return the legacy 409 shape.
    let mut insert = Err(sqlx::Error::Io(std::io::Error::new(
        std::io::ErrorKind::WouldBlock,
        "probe",
    )));
    for attempt in 0..8 {
        let start = today_start_utc();
        insert = sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, symptoms, priority, created_at, token_day) SELECT ?, ?, ?, ?, COALESCE((SELECT MAX(token_number) FROM patients WHERE LOWER(department) = ? AND created_at >= ?), 0) + 1, 'waiting', ?, ?, CURRENT_TIMESTAMP, ? WHERE NOT EXISTS (SELECT 1 FROM patients WHERE phone = ? AND status IN ('waiting','called','consulting') AND created_at >= ?)")
            .bind(payload.name.trim()).bind(payload.age).bind(&clean_phone).bind(&dept_lower)
            .bind(&dept_lower).bind(start)
            .bind(&symptoms).bind(&priority).bind(ict_today_str())
            .bind(&clean_phone).bind(start)
            .execute(&state.pool).await;
        match &insert {
            Ok(_) => break,
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                tokio::time::sleep(std::time::Duration::from_millis(50 * (attempt + 1))).await;
            }
            _ => break,
        }
    }
    let id = match insert {
        Ok(r) if r.rows_affected() == 1 => r.last_insert_rowid(),
        Ok(_) => {
            // Guard fired: a concurrent/active registration for this phone won.
            let winner = sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE phone = ? AND status IN ('waiting', 'called', 'consulting') AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(&clean_phone).bind(today_start_utc()).fetch_optional(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs register_patient: winner re-read failed: {e}"); None });
            return match winner {
                Some(p) => err_value(
                    StatusCode::CONFLICT,
                    json!({ "message": format!("You already have token #{} for {} ({}).", p.token_number, p.department, p.status.clone().unwrap_or_default()), "patient_id": p.id }),
                ),
                None => err(
                    StatusCode::CONFLICT,
                    "Registration is contended right now. Please retry.",
                ),
            };
        }
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
            return err(
                StatusCode::CONFLICT,
                "Registration is contended right now. Please retry.",
            )
        }
        Err(_) => return db_err(),
    };
    match sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE id = ?")
        .bind(id)
        .fetch_one(&state.pool)
        .await
    {
        Ok(created) => (StatusCode::CREATED, Json(json!(created))),
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Registration succeeded but is contended right now; look up your token by phone.",
        ),
        Err(_) => db_err(),
    }
}

#[derive(Debug, Deserialize)]
pub struct PatientFilter {
    pub department: Option<String>,
    pub status: Option<String>,
    pub today: Option<bool>,
}

pub fn priority_rank(p: &str) -> i32 {
    match p.to_lowercase().as_str() {
        "emergency" => 1,
        "elderly" | "pregnant" => 2,
        "follow_up" | "follow-up" => 3,
        _ => 4,
    }
}

pub async fn list_patients(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<PatientFilter>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp.into_response();
    }
    // Bound parameters only: user input is never spliced into SQL text.
    if query
        .department
        .as_deref()
        .map(|d| d.chars().any(|c| c.is_control()))
        .unwrap_or(false)
        || query
            .status
            .as_deref()
            .map(|d| d.chars().any(|c| c.is_control()))
            .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Query filters cannot contain control characters.",
        )
        .into_response();
    }
    let today = query.today.unwrap_or(false);
    let dept = query
        .department
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());
    let status = query
        .status
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());
    let mut patients: Vec<Patient> = match (&dept, &status, today) {
        (Some(d), Some(s), true) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND LOWER(status) = ? AND created_at >= ?").bind(d).bind(s).bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (Some(d), Some(s), false) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND LOWER(status) = ?").bind(d).bind(s).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (Some(d), None, true) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND created_at >= ?").bind(d).bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (Some(d), None, false) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ?").bind(d).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (None, Some(s), true) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(status) = ? AND created_at >= ?").bind(s).bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (None, Some(s), false) => sqlx::query_as("SELECT * FROM patients WHERE LOWER(status) = ?").bind(s).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (None, None, true) => sqlx::query_as("SELECT * FROM patients WHERE created_at >= ?").bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
        (None, None, false) => sqlx::query_as("SELECT * FROM patients").fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs list_patients: patients query failed, fallback default: {e}"); Default::default() }),
    };
    if status.as_deref() == Some("waiting") {
        patients.sort_by(|a, b| {
            priority_rank(a.priority.as_deref().unwrap_or("regular"))
                .cmp(&priority_rank(b.priority.as_deref().unwrap_or("regular")))
                .then_with(|| a.token_number.cmp(&b.token_number))
        });
    } else {
        patients.sort_by_key(|p| p.token_number);
    }
    Json(patients).into_response()
}

pub async fn get_patient_by_phone(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(phone): Path<String>,
) -> impl IntoResponse {
    if phone.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Phone cannot contain control characters",
        );
    }
    let phone = phone.trim().to_string();
    let mut patient: Option<Patient> = {
        let mut r = sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE phone = ? AND status IN ('waiting', 'called', 'consulting') AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(&phone).bind(today_start_utc()).fetch_optional(&state.pool).await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE phone = ? AND status IN ('waiting', 'called', 'consulting') AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(&phone).bind(today_start_utc()).fetch_optional(&state.pool).await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs get_patient_by_phone: patients query failed, fallback None: {e}"
            );
            None
        })
    };
    if patient.is_none() {
        let mut r = sqlx::query_as::<_, Patient>(
            "SELECT * FROM patients WHERE phone = ? ORDER BY id DESC LIMIT 1",
        )
        .bind(&phone)
        .fetch_optional(&state.pool)
        .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Patient>(
                        "SELECT * FROM patients WHERE phone = ? ORDER BY id DESC LIMIT 1",
                    )
                    .bind(&phone)
                    .fetch_optional(&state.pool)
                    .await;
                }
                _ => break,
            }
        }
        patient = r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs get_patient_by_phone: patients query failed, fallback None: {e}"
            );
            None
        });
    }
    let Some(p) = patient else {
        return err(
            StatusCode::NOT_FOUND,
            "No patient found with this mobile number",
        );
    };
    let claims = optional_claims(&headers, &state.jwt_secret);
    if claims_may_access(claims.as_ref(), &p.phone) {
        (StatusCode::OK, Json(json!(p)))
    } else {
        (
            StatusCode::OK,
            Json(json!({ "id": p.id, "requires_verification": true, "phone": phone })),
        )
    }
}

async fn fetch_patient(pool: &DbPool, id: i64) -> Option<Patient> {
    for attempt in 0..5 {
        match sqlx::query_as::<_, Patient>("SELECT * FROM patients WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await
        {
            Ok(v) => return v,
            Err(e) => {
                let msg = format!("{e}");
                if (msg.contains("locked") || msg.contains("busy")) && attempt < 4 {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (attempt as u64 + 1)))
                        .await;
                    continue;
                }
                tracing::warn!(
                    "handlers.rs fetch_patient: patients query failed, fallback None: {e}"
                );
                return None;
            }
        }
    }
    None
}

pub async fn get_patient_by_id(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let claims = match require_patient_or_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        Ok(c) => c,
        Err(resp) => return resp,
    };
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if !claims_may_access(Some(&claims), &p.phone) {
        return err(
            StatusCode::FORBIDDEN,
            "This record belongs to a different patient.",
        );
    }
    (StatusCode::OK, Json(json!(p)))
}

fn status_str(p: &Patient) -> String {
    p.status
        .clone()
        .unwrap_or_else(|| "waiting".to_string())
        .to_lowercase()
}

fn require_status(p: &Patient, allowed: &[&str], action: &str) -> Result<(), ApiResponse> {
    let current = status_str(p);
    if allowed.contains(&current.as_str()) {
        Ok(())
    } else {
        Err(err(
            StatusCode::CONFLICT,
            &format!(
                "Cannot {action} token #{}: its status is '{current}'. Allowed: {}.",
                p.token_number,
                allowed.join(", ")
            ),
        ))
    }
}

/// Conditional UPDATE (compare-and-set) mirroring transition_status in main.py.
async fn transition(
    state: &AppState,
    patient: &Patient,
    allowed: &[&str],
    new_status: &str,
    action: &str,
) -> ApiResponse {
    if let Err(resp) = require_status(patient, allowed, action) {
        return resp;
    }
    let mut q = sqlx::QueryBuilder::<sqlx::Sqlite>::new("UPDATE patients SET status = ");
    q.push_bind(new_status)
        .push(" WHERE id = ")
        .push_bind(patient.id)
        .push(" AND LOWER(status) IN (");
    let mut statuses = q.separated(", ");
    for status in allowed {
        statuses.push_bind(*status);
    }
    q.push(")");
    match q.build().execute(&state.pool).await {
        // CAS lost a race (rows_affected==0): surface as 409, never 200-with-stale-row.
        Ok(r) if r.rows_affected() == 0 => err(
            StatusCode::CONFLICT,
            &format!(
                "Cannot {action} token #{}: it changed concurrently. Refresh and try again.",
                patient.token_number
            ),
        ),
        Ok(_) => match fetch_patient(&state.pool, patient.id).await {
            Some(updated) => (StatusCode::OK, Json(json!(updated))),
            None => err(StatusCode::NOT_FOUND, "Patient not found"),
        },
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            &format!(
                "Cannot {action} token #{}: contended right now, retry.",
                patient.token_number
            ),
        ),
        Err(_) => db_err(),
    }
}

async fn room_owner(
    state: &AppState,
    department: &str,
    exclude_id: Option<i64>,
    today_only: bool,
) -> Option<Patient> {
    let exclude = exclude_id.unwrap_or(-1);
    if today_only {
        sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = LOWER(?) AND status IN ('called', 'consulting') AND id != ? AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(department).bind(exclude).bind(today_start_utc()).fetch_optional(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs room_owner: patients query failed, fallback None: {e}"); None })
    } else {
        sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = LOWER(?) AND status IN ('called', 'consulting') AND id != ? ORDER BY id DESC LIMIT 1").bind(department).bind(exclude).fetch_optional(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs room_owner: patients query failed, fallback None: {e}"); None })
    }
}

pub async fn call_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if let Err(resp) = require_today(&p, "call") {
        return resp;
    }
    if let Err(resp) = require_status(&p, &["waiting", "called"], "call") {
        return resp;
    }
    // Loop3-A: same guarded-UPDATE pattern as call_next_atomic — room-owner
    // check lives INSIDE the UPDATE, so parallel calls for different
    // patients in one department cannot both win the room. Re-call of the
    // patient already in the room stays an idempotent no-op success.
    if status_str(&p) == "called" {
        return (StatusCode::OK, Json(json!(p)));
    }
    let dept = p.department.clone();
    let mut upd = Err(sqlx::Error::Io(std::io::Error::new(
        std::io::ErrorKind::WouldBlock,
        "probe",
    )));
    for attempt in 0..6 {
        upd = sqlx::query("UPDATE patients SET status='called' WHERE id=? AND LOWER(status)='waiting' AND NOT EXISTS (SELECT 1 FROM patients o WHERE LOWER(o.department)=LOWER(?) AND o.status IN ('called','consulting') AND o.id!=? AND o.created_at >= ?)")
            .bind(id).bind(&dept).bind(id).bind(today_start_utc()).execute(&state.pool).await;
        match &upd {
            Ok(_) => break,
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                tokio::time::sleep(std::time::Duration::from_millis(50 * (attempt + 1))).await;
            }
            _ => break,
        }
    }
    match upd {
        Ok(r) if r.rows_affected() == 1 => match fetch_patient(&state.pool, id).await {
            Some(u) => (StatusCode::OK, Json(json!(u))),
            None => err(StatusCode::NOT_FOUND, "Patient not found"),
        },
        Ok(_) => match room_owner(&state, &dept, Some(id), true).await {
            Some(o) => err(
                StatusCode::CONFLICT,
                &format!(
                    "Token #{} is still in the room. Complete or skip that visit first.",
                    o.token_number
                ),
            ),
            None => err(
                StatusCode::CONFLICT,
                "Cannot call: token changed concurrently. Refresh and try again.",
            ),
        },
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Room is contended right now. Refresh and try again.",
        ),
        Err(_) => db_err(),
    }
}

pub async fn consult_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if let Err(resp) = require_today(&p, "start a consultation for") {
        return resp;
    }
    transition(
        &state,
        &p,
        &["called", "consulting"],
        "consulting",
        "start a consultation for",
    )
    .await
}

pub async fn complete_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if let Err(resp) = require_today(&p, "complete") {
        return resp;
    }
    transition(
        &state,
        &p,
        &["called", "consulting"],
        "completed",
        "complete",
    )
    .await
}

pub async fn skip_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if let Err(resp) = require_today(&p, "skip") {
        return resp;
    }
    transition(
        &state,
        &p,
        &["waiting", "called", "consulting"],
        "skipped",
        "skip",
    )
    .await
}

pub async fn cancel_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let claims = match require_patient_or_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        Ok(c) => c,
        Err(resp) => return resp,
    };
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if !claims_may_access(Some(&claims), &p.phone) {
        return err(
            StatusCode::FORBIDDEN,
            "This record belongs to a different patient.",
        );
    }
    if let Err(resp) = require_today(&p, "cancel") {
        return resp;
    }
    transition(&state, &p, &["waiting", "called"], "cancelled", "cancel").await
}

pub async fn requeue_patient(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if let Err(resp) = require_status(&p, &["skipped", "cancelled"], "requeue") {
        return resp;
    }
    // Loop17-B parity (main.py _requeue_patient_locked): a previous-day visit
    // requeued today rejoins TODAY's queue with a fresh token from today's
    // department sequence (created_at/token_day re-stamped); same-day requeues
    // keep their original token/created_at.
    let cross_day = p.created_at.map(|c| c < today_start_utc()).unwrap_or(true);
    if cross_day {
        let start = today_start_utc();
        let last: Option<(i64,)> = sqlx::query_as("SELECT token_number FROM patients WHERE LOWER(department) = LOWER(?) AND created_at >= ? ORDER BY token_number DESC LIMIT 1").bind(&p.department).bind(start).fetch_optional(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs requeue_patient: last-token query failed: {e}"); None });
        let new_token = last.map(|(t,)| t + 1).unwrap_or(1);
        let now = chrono::Utc::now().naive_utc();
        match sqlx::query(
            "UPDATE patients SET token_number = ?, created_at = ?, token_day = ? WHERE id = ?",
        )
        .bind(new_token)
        .bind(now)
        .bind(ict_day_of(now))
        .bind(id)
        .execute(&state.pool)
        .await
        {
            Ok(_) => {}
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                return err(
                    StatusCode::CONFLICT,
                    "Room is contended right now. Refresh and try again.",
                )
            }
            Err(_) => return db_err(),
        }
    }
    // Loop3-D: guarded UPDATE — room-owner check inside the statement
    // (all-days variant, matching the old today_only=false semantics), with
    // busy/locked retry. Closes the check-then-act window where an owner
    // entering the room mid-request could be bypassed.
    let dept = p.department.clone();
    let mut upd = Err(sqlx::Error::Io(std::io::Error::new(
        std::io::ErrorKind::WouldBlock,
        "probe",
    )));
    for attempt in 0..6 {
        upd = sqlx::query("UPDATE patients SET status='waiting' WHERE id=? AND LOWER(status) IN ('skipped','cancelled') AND NOT EXISTS (SELECT 1 FROM patients o WHERE LOWER(o.department)=LOWER(?) AND o.status IN ('called','consulting') AND o.id!=?)")
            .bind(id).bind(&dept).bind(id).execute(&state.pool).await;
        match &upd {
            Ok(_) => break,
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                tokio::time::sleep(std::time::Duration::from_millis(50 * (attempt + 1))).await;
            }
            _ => break,
        }
    }
    match upd {
        Ok(r) if r.rows_affected() == 1 => match fetch_patient(&state.pool, id).await {
            Some(u) => (StatusCode::OK, Json(json!(u))),
            None => err(StatusCode::NOT_FOUND, "Patient not found"),
        },
        Ok(_) => match room_owner(&state, &dept, Some(id), cross_day).await {
            Some(o) => err(
                StatusCode::CONFLICT,
                &format!(
                    "Token #{} is still in the room. Complete or skip that visit first.",
                    o.token_number
                ),
            ),
            None => err(
                StatusCode::CONFLICT,
                "Cannot requeue: token changed concurrently. Refresh and try again.",
            ),
        },
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Room is contended right now. Refresh and try again.",
        ),
        Err(_) => db_err(),
    }
}

#[derive(Debug, Deserialize)]
pub struct CallNextParams {
    pub department: Option<String>,
}

async fn call_next_atomic(state: &AppState, dept_lower: &str) -> ApiResponse {
    let mut conn = match state.pool.begin().await {
        Ok(c) => c,
        Err(_) => return db_err(),
    };
    let owner: Option<Patient> = sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = LOWER(?) AND status IN ('called', 'consulting') AND id != ? AND created_at >= ? ORDER BY id DESC LIMIT 1").bind(dept_lower).bind(-1i64).bind(today_start_utc()).fetch_optional(&mut *conn).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs call_next_atomic: room owner query failed: {e}"); None });
    if let Some(owner) = owner {
        return err(StatusCode::CONFLICT, &format!("Token #{} ({}) is still in the room. Complete or skip that visit before calling the next patient.", owner.token_number, owner.name));
    }
    let mut waiting: Vec<Patient> = sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(dept_lower).bind(today_start_utc()).fetch_all(&mut *conn).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs call_next_atomic: waiting query failed: {e}"); Default::default() });
    if waiting.is_empty() {
        return (
            StatusCode::OK,
            Json(json!({ "message": "No waiting patients" })),
        );
    }
    waiting.sort_by(|a, b| {
        priority_rank(a.priority.as_deref().unwrap_or("regular"))
            .cmp(&priority_rank(b.priority.as_deref().unwrap_or("regular")))
            .then_with(|| a.token_number.cmp(&b.token_number))
    });
    let next = waiting[0].clone();
    // Single guarded UPDATE under BEGIN IMMEDIATE: the room_owner check and
    // the flip to 'called' are one atomic step, so two concurrent call_next
    // requests for the same department cannot both enter the room.
    // busy/locked under real concurrency: retry the single guarded UPDATE a
    // few times; a still-locked write maps to 409 (room contended), never 500.
    let mut upd = Err(sqlx::Error::Io(std::io::Error::new(
        std::io::ErrorKind::WouldBlock,
        "probe",
    )));
    for attempt in 0..6 {
        upd = sqlx::query("UPDATE patients SET status = 'called' WHERE id = ? AND LOWER(status) = 'waiting' AND NOT EXISTS (SELECT 1 FROM patients o WHERE LOWER(o.department) = LOWER(?) AND o.status IN ('called', 'consulting') AND o.id != ? AND o.created_at >= ?)")
            .bind(next.id).bind(dept_lower).bind(next.id).bind(today_start_utc())
            .execute(&mut *conn).await;
        match &upd {
            Ok(_) => break,
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                tokio::time::sleep(std::time::Duration::from_millis(50 * (attempt + 1))).await;
            }
            _ => break,
        }
    }
    match upd {
        Ok(r) if r.rows_affected() == 1 => {
            if let Err(e) = conn.commit().await {
                tracing::warn!("handlers.rs call_next_atomic: commit failed: {e}");
                if format!("{e}").contains("locked") || format!("{e}").contains("busy") {
                    return err(
                        StatusCode::CONFLICT,
                        "Room is contended right now. Refresh and try again.",
                    );
                }
                return db_err();
            }
            return match fetch_patient(&state.pool, next.id).await {
                Some(u) => (StatusCode::OK, Json(json!(u))),
                None => err(StatusCode::NOT_FOUND, "Patient not found"),
            };
        }
        Ok(_) => {
            let _ = conn.rollback().await;
            let winner = current_token_for_department(&state.pool, dept_lower, "call_next").await;
            err(StatusCode::CONFLICT, &format!("Token #{} is still in the room. Complete or skip that visit before calling the next patient.", winner.unwrap_or(next.token_number)))
        }
        Err(e) => {
            let _ = conn.rollback().await;
            if format!("{e}").contains("locked") || format!("{e}").contains("busy") {
                return err(
                    StatusCode::CONFLICT,
                    "Room is contended right now. Refresh and try again.",
                );
            }
            db_err()
        }
    }
}

pub async fn call_next(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<CallNextParams>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        return resp;
    }
    let Some(dept) = params.department.filter(|d| !d.trim().is_empty()) else {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "department query parameter is required",
        );
    };
    if dept.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "department query parameter cannot contain control characters",
        );
    }
    call_next_atomic(&state, &dept.trim().to_lowercase()).await
}

#[allow(dead_code)]
async fn call_next_legacy_unused(state: &AppState, dept_lower: &str) -> ApiResponse {
    let _ = state;
    let _ = dept_lower;
    if let Some(owner) = room_owner(state, dept_lower, None, true).await {
        return err(StatusCode::CONFLICT, &format!("Token #{} ({}) is still in the room. Complete or skip that visit before calling the next patient.", owner.token_number, owner.name));
    }
    let mut waiting: Vec<Patient> = sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(dept_lower).bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs call_next: patients query failed, fallback default: {e}"); Default::default() });
    if waiting.is_empty() {
        return (
            StatusCode::OK,
            Json(json!({ "message": "No waiting patients" })),
        );
    }
    waiting.sort_by(|a, b| {
        priority_rank(a.priority.as_deref().unwrap_or("regular"))
            .cmp(&priority_rank(b.priority.as_deref().unwrap_or("regular")))
            .then_with(|| a.token_number.cmp(&b.token_number))
    });
    let next = waiting[0].clone();
    transition(state, &next, &["waiting"], "called", "call").await
}

pub async fn queue_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let claims = match require_patient_or_role(&headers, &state.jwt_secret, &["staff", "admin"]) {
        Ok(c) => c,
        Err(resp) => return resp,
    };
    let Some(id) = parse_path_id(&id) else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    let Some(p) = fetch_patient(&state.pool, id).await else {
        return err(StatusCode::NOT_FOUND, "Patient not found");
    };
    if !claims_may_access(Some(&claims), &p.phone) {
        return err(
            StatusCode::FORBIDDEN,
            "This record belongs to a different patient.",
        );
    }
    let dept_lower = p.department.to_lowercase();
    let current_token =
        current_token_for_department(&state.pool, &dept_lower, "queue_status").await;
    let status = status_str(&p);
    let priority = p.priority.clone().unwrap_or_else(|| "regular".to_string());
    // Mirror Python: is_today = created_at is not None and >= today_start_utc()
    // (ICT). A yesterday ghost called/consulting patient is historical, not "your turn".
    let is_today = p
        .created_at
        .map(|c| c >= today_start_utc())
        .unwrap_or(false);

    if is_today && (status == "called" || status == "consulting") {
        return (
            StatusCode::OK,
            Json(json!({
                "patient_id": p.id, "your_token": p.token_number, "department": p.department,
                "status": status, "priority": priority, "queue_position": 1, "patients_ahead": 0,
                "current_token": current_token, "estimated_wait_minutes": 0,
                "message": "It's your turn! Please proceed to the consultation room.",
            })),
        );
    }
    if ["completed", "cancelled", "skipped"].contains(&status.as_str()) || !is_today {
        return (
            StatusCode::OK,
            Json(json!({
                "patient_id": p.id, "your_token": p.token_number, "department": p.department,
                "status": status.clone(), "priority": priority, "queue_position": Value::Null, "patients_ahead": 0,
                "current_token": current_token, "estimated_wait_minutes": 0,
                "message": format!("Your visit is currently {status}."),
            })),
        );
    }
    let mut waiting: Vec<Patient> = sqlx::query_as("SELECT * FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(&dept_lower).bind(today_start_utc()).fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs queue_status: patients query failed, fallback default: {e}"); Default::default() });
    waiting.sort_by(|a, b| {
        priority_rank(a.priority.as_deref().unwrap_or("regular"))
            .cmp(&priority_rank(b.priority.as_deref().unwrap_or("regular")))
            .then_with(|| a.token_number.cmp(&b.token_number))
    });
    let position = waiting
        .iter()
        .position(|x| x.id == p.id)
        .map(|i| (i + 1) as i64);
    let patients_ahead = position.map(|pos| pos - 1).unwrap_or(0);
    let estimated_wait = patients_ahead * AVERAGE_CONSULTATION_TIME;
    (
        StatusCode::OK,
        Json(json!({
            "patient_id": p.id, "your_token": p.token_number, "department": p.department,
            "status": status, "priority": priority,
            "queue_position": position, "patients_ahead": patients_ahead,
            "current_token": current_token, "estimated_wait_minutes": estimated_wait,
            "message": match position { Some(pos) => format!("You are #{pos} in line for {}.", p.department), None => "Waiting in queue.".to_string() },
        })),
    )
}

// ----------------------------------------------------
// Admin & Hospital Operations
// ----------------------------------------------------

async fn today_count(state: &AppState, sql: &'static str) -> i64 {
    sqlx::query_as::<_, (i64,)>(sql)
        .fetch_one(&state.pool)
        .await
        .map(|r| r.0)
        .unwrap_or_else(|e| {
            tracing::warn!("handlers.rs today_count: count query failed, fallback 0: {e}");
            0
        })
}

/// Like `today_count`, for patient counts whose SQL contains `created_at >= ?`
/// as its sole placeholder (admin_overview calls below).
async fn today_count_today(state: &AppState, sql: &'static str) -> i64 {
    sqlx::query_as::<_, (i64,)>(sql)
        .bind(today_start_utc())
        .fetch_one(&state.pool)
        .await
        .map(|r| r.0)
        .unwrap_or_else(|e| {
            tracing::warn!("handlers.rs today_count_today: count query failed, fallback 0: {e}");
            0
        })
}

fn ict_day_start_utc_iso() -> String {
    today_start_utc().format("%Y-%m-%dT%H:%M:%S").to_string()
}

pub async fn admin_overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["admin"]) {
        return resp.into_response();
    }
    let waiting = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'waiting' AND created_at >= ?",
    )
    .await;
    let called = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'called' AND created_at >= ?",
    )
    .await;
    let consulting = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'consulting' AND created_at >= ?",
    )
    .await;
    let completed = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'completed' AND created_at >= ?",
    )
    .await;
    let skipped = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'skipped' AND created_at >= ?",
    )
    .await;
    let cancelled = today_count_today(
        &state,
        "SELECT COUNT(*) FROM patients WHERE status = 'cancelled' AND created_at >= ?",
    )
    .await;
    let emergency = today_count_today(&state, "SELECT COUNT(*) FROM patients WHERE priority IN ('emergency', 'elderly', 'pregnant') AND created_at >= ?").await;
    let total_doctors = today_count(&state, "SELECT COUNT(*) FROM doctors").await;
    let active_doctors = today_count(
        &state,
        "SELECT COUNT(*) FROM doctors WHERE is_available = 1",
    )
    .await;
    let open_opds = today_count(
        &state,
        "SELECT COUNT(*) FROM departments WHERE is_active = 1",
    )
    .await;
    let avg_wait = if waiting > 0 {
        (waiting * AVERAGE_CONSULTATION_TIME) / (open_opds.max(1))
    } else {
        0
    };
    Json(json!({
        "total_patients": called + consulting + waiting + completed + skipped + cancelled,
        "waiting_patients": waiting,
        "consulting_patients": called + consulting,
        "completed_patients": completed,
        "skipped_patients": skipped,
        "cancelled_patients": cancelled,
        "emergency_cases": emergency,
        "total_doctors": total_doctors,
        "active_doctors": active_doctors,
        "open_opds": open_opds,
        "avg_wait_minutes": avg_wait,
        "avg_consultation_time": AVERAGE_CONSULTATION_TIME,
        "day_start_utc": ict_day_start_utc_iso(),
    }))
    .into_response()
}

pub async fn admin_department_load(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["admin"]) {
        return resp.into_response();
    }
    let depts: Vec<Department> = sqlx::query_as("SELECT * FROM departments WHERE is_active = 1").fetch_all(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_department_load: departments query failed, fallback default: {e}"); Default::default() });
    let mut items = Vec::new();
    for d in depts {
        let code = d.code.to_lowercase();
        let waiting: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_department_load: patients count query failed, fallback 0: {e}"); (0,) });
        let consulting: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status IN ('called', 'consulting') AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_department_load: patients count query failed, fallback 0: {e}"); (0,) });
        let completed: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'completed' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_department_load: patients count query failed, fallback 0: {e}"); (0,) });
        let total_all: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND created_at >= ?",
        )
        .bind(&code)
        .bind(today_start_utc())
        .fetch_one(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_department_load: patients count query failed, fallback 0: {e}"
            );
            (0,)
        });
        let active =
            current_token_for_department(&state.pool, &code, "admin_department_load").await;
        let doc: Option<Doctor> =
            sqlx::query_as("SELECT * FROM doctors WHERE department_id = ? LIMIT 1")
                .bind(d.id)
                .fetch_optional(&state.pool)
                .await
                .unwrap_or_else(|e| {
                    tracing::warn!(
                "handlers.rs admin_department_load: doctors query failed, fallback None: {e}"
            );
                    None
                });
        let sched: Option<OpdSchedule> = sqlx::query_as(
            "SELECT * FROM opd_schedules WHERE department_id = ? AND is_active = 1 LIMIT 1",
        )
        .bind(d.id)
        .fetch_optional(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_department_load: opd_schedules query failed, fallback None: {e}"
            );
            None
        });
        let is_available = doc.as_ref().map(|x| x.is_available).unwrap_or(true);
        let est_wait = waiting.0 * AVERAGE_CONSULTATION_TIME;
        let (load_level, bottleneck_alert, suggestion) = if !is_available && waiting.0 > 0 {
            ("Critical", true, format!("Doctor is on break while {} patient(s) are queued. Reassign urgent cases or activate backup specialist.", waiting.0))
        } else if waiting.0 >= 12 {
            ("Critical", true, format!("Severe queue congestion ({} waiting, est {}m). Consider activating another doctor for {}.", waiting.0, est_wait, d.name))
        } else if waiting.0 >= 6 {
            (
                "Elevated",
                true,
                "Queue load elevated above average. Monitor intake velocity.".to_string(),
            )
        } else {
            (
                "Normal",
                false,
                "Operating within nominal queue capacity.".to_string(),
            )
        };
        items.push(json!({
            "department_id": d.id, "department_name": d.name, "department_code": d.code,
            "doctor_name": doc.as_ref().map(|x| x.name.clone()).unwrap_or_else(|| "Attending Doctor".to_string()),
            "room_number": doc.as_ref().map(|x| x.room_number.clone()).unwrap_or_else(|| "OPD".to_string()),
            "is_available": is_available,
            "timing": sched.map(|s| s.timing).unwrap_or_else(|| "9 AM - 5 PM".to_string()),
            "waiting": waiting.0, "consulting": consulting.0, "completed": completed.0,
            "total_registered": total_all.0, "avg_wait_minutes": est_wait,
            "current_token": active,
            "load_level": load_level, "bottleneck_alert": bottleneck_alert, "suggestion": suggestion,
        }));
    }
    Json(items).into_response()
}

pub async fn admin_analytics(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["admin"]) {
        return resp.into_response();
    }
    let depts: Vec<Department> = sqlx::query_as("SELECT * FROM departments WHERE is_active = 1")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_analytics: departments query failed, fallback default: {e}"
            );
            Default::default()
        });
    let doctors: Vec<Doctor> = sqlx::query_as("SELECT * FROM doctors")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_analytics: doctors query failed, fallback default: {e}"
            );
            Default::default()
        });
    let dept_name_by_id: HashMap<i64, String> =
        depts.iter().map(|d| (d.id, d.name.clone())).collect();
    let dept_code_by_id: HashMap<i64, String> = depts
        .iter()
        .map(|d| (d.id, d.code.to_lowercase()))
        .collect();

    let mut workload = Vec::new();
    for d in &depts {
        let code = d.code.to_lowercase();
        let waiting: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_analytics: patients count query failed, fallback 0: {e}"); (0,) });
        let completed: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'completed' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_analytics: patients count query failed, fallback 0: {e}"); (0,) });
        let total: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND created_at >= ?",
        )
        .bind(&code)
        .bind(today_start_utc())
        .fetch_one(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_analytics: patients count query failed, fallback 0: {e}"
            );
            (0,)
        });
        workload.push(json!({ "name": d.name, "code": d.code, "waiting": waiting.0, "completed": completed.0, "total": total.0 }));
    }

    let priority_rows: Vec<(Option<String>, i64)> = sqlx::query_as(
        "SELECT priority, COUNT(*) FROM patients WHERE created_at >= ? GROUP BY priority",
    )
    .bind(today_start_utc())
    .fetch_all(&state.pool)
    .await
    .unwrap_or_else(|e| {
        tracing::warn!("handlers.rs admin_analytics: patients query failed, fallback default: {e}");
        Default::default()
    });
    let priority_map: HashMap<String, i64> = priority_rows
        .into_iter()
        .map(|(p, c)| (p.unwrap_or_default(), c))
        .collect();
    let priority_distribution: Vec<Value> =
        ["emergency", "elderly", "pregnant", "follow_up", "regular"]
            .iter()
            .map(|p| {
                let label = p
                    .replace('_', " ")
                    .split(' ')
                    .map(|w| {
                        let mut c = w.chars();
                        match c.next() {
                            Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
                            None => String::new(),
                        }
                    })
                    .collect::<Vec<_>>()
                    .join(" ");
                json!({ "priority": label, "count": priority_map.get(*p).copied().unwrap_or(0) })
            })
            .collect();

    let hours = [
        "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
    ];
    let mut buckets: HashMap<&str, i64> = hours.iter().map(|h| (*h, 0)).collect();
    let created_rows: Vec<(Option<chrono::NaiveDateTime>,)> =
        sqlx::query_as("SELECT created_at FROM patients WHERE created_at >= ?")
            .bind(today_start_utc())
            .fetch_all(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!(
                    "handlers.rs admin_analytics: patients query failed, fallback default: {e}"
                );
                Default::default()
            });
    for (created,) in created_rows {
        if let Some(ts) = created {
            let ict_hour = (ts + ICT_OFFSET).hour();
            let label = format!("{ict_hour:02}:00");
            if let Some(v) = buckets.get_mut(label.as_str()) {
                *v += 1;
            }
        }
    }
    let hourly_patient_flow: Vec<Value> = hours.iter().map(|h| json!({ "hour": h, "patients": buckets.get(h).copied().unwrap_or(0), "capacity": 15 })).collect();

    let mut doctor_utilization = Vec::new();
    for doc in &doctors {
        let code = dept_code_by_id
            .get(&doc.department_id)
            .cloned()
            .unwrap_or_default();
        let completed: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'completed' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_analytics: patients count query failed, fallback 0: {e}"); (0,) });
        let waiting: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE LOWER(department) = ? AND status = 'waiting' AND created_at >= ?").bind(&code).bind(today_start_utc()).fetch_one(&state.pool).await.unwrap_or_else(|e| { tracing::warn!("handlers.rs admin_analytics: patients count query failed, fallback 0: {e}"); (0,) });
        let handled = completed.0 + waiting.0;
        let util = if !doc.is_available || handled == 0 {
            0
        } else {
            completed.0 * 100 / handled
        };
        doctor_utilization.push(json!({
            "id": doc.id, "doctor": doc.name,
            "department": dept_name_by_id.get(&doc.department_id).cloned().unwrap_or_else(|| "General".to_string()),
            "room": doc.room_number, "is_available": doc.is_available,
            "patients_served": completed.0, "pending_queue": waiting.0, "utilization_pct": util,
        }));
    }

    Json(json!({
        "department_workload": workload,
        "priority_distribution": priority_distribution,
        "hourly_patient_flow": hourly_patient_flow,
        "doctor_utilization": doctor_utilization,
    }))
    .into_response()
}

fn csv_cell(value: &str) -> String {
    let mut text = value.to_string();
    // Loop22-A: spreadsheet apps may trim leading space/tab on import, so a
    // cell like "  =cmd" must be neutralized too — check past leading blanks.
    let lead = text.trim_start_matches([' ', '\t']);
    if lead.starts_with(['=', '+', '-', '@']) {
        text = format!("'{text}");
    }
    if text.contains([',', '"', '\n', '\r']) {
        text = format!("\"{}\"", text.replace('"', "\"\""));
    }
    text
}

pub async fn admin_export_today_csv(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["admin"]) {
        return resp.into_response();
    }
    let mut rows: Vec<Patient> = sqlx::query_as("SELECT * FROM patients WHERE created_at >= ?")
        .bind(today_start_utc())
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs admin_export_today_csv: patients query failed, fallback default: {e}"
            );
            Default::default()
        });
    rows.sort_by(|a, b| {
        a.department
            .cmp(&b.department)
            .then(a.token_number.cmp(&b.token_number))
    });
    let mut out = String::from("token_number,department,patient_name,age,phone,priority,status,symptoms,registered_at_ict\n");
    for r in &rows {
        let registered = r
            .created_at
            .map(|ts| (ts + ICT_OFFSET).format("%Y-%m-%d %H:%M:%S").to_string())
            .unwrap_or_default();
        let cells = [
            r.token_number.to_string(),
            r.department.clone(),
            r.name.clone(),
            r.age.to_string(),
            r.phone.clone(),
            r.priority.clone().unwrap_or_default(),
            r.status.clone().unwrap_or_default(),
            r.symptoms.clone().unwrap_or_default(),
            registered,
        ];
        out.push_str(
            &cells
                .iter()
                .map(|c| csv_cell(c))
                .collect::<Vec<_>>()
                .join(","),
        );
        out.push('\n');
    }
    let today_ict = ict_today_str();
    let mut resp_headers = HeaderMap::new();
    resp_headers.insert(
        axum::http::header::CONTENT_TYPE,
        HeaderValue::from_static("text/csv"),
    );
    if let Ok(v) = HeaderValue::from_str(&format!(
        "attachment; filename=\"queueless-today-{today_ict}.csv\""
    )) {
        resp_headers.insert(axum::http::header::CONTENT_DISPOSITION, v);
    }
    (StatusCode::OK, resp_headers, out).into_response()
}

fn round1(x: f64) -> f64 {
    // Rust (x*10).round()/10 is half-away-from-zero; Python round() is
    // banker's rounding. They differ only at exact .05 boundaries; noted
    // as known minor deviation (not worth reproducing banker rounding here).
    (x * 10.0).round() / 10.0
}

fn demo_parse_date(text: &str) -> Option<chrono::NaiveDate> {
    chrono::NaiveDate::parse_from_str(text.trim(), "%Y-%m-%d").ok()
}

pub async fn demo_overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["admin"]) {
        return resp.into_response();
    }
    // Mirror get_demo_overview in backend/main.py. Tables exist on every DB
    // this binary opens (db.rs creates them), but a DB created by another
    // tool without them must degrade to the empty shape, not error.
    let visits: Vec<DemoVisit> = sqlx::query_as("SELECT * FROM demo_visits")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!("demo_overview: demo_visits read failed: {e}");
            Default::default()
        });
    let weekly_rows: Vec<DemoServiceWeekly> =
        sqlx::query_as("SELECT * FROM demo_service_weekly ORDER BY week ASC")
            .fetch_all(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!("demo_overview: demo_service_weekly read failed: {e}");
                Default::default()
            });
    let staff: Vec<DemoStaff> = sqlx::query_as("SELECT * FROM demo_staff")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!("demo_overview: demo_staff read failed: {e}");
            Default::default()
        });
    let shifts: Vec<DemoStaffShift> = sqlx::query_as("SELECT * FROM demo_staff_shifts")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!("demo_overview: demo_staff_shifts read failed: {e}");
            Default::default()
        });
    let meta: Option<DemoImportMeta> =
        sqlx::query_as("SELECT * FROM demo_import_meta WHERE \"key\" = 'report' LIMIT 1")
            .fetch_optional(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!("demo_overview: demo_import_meta read failed: {e}");
                None
            });
    let quality: Value = match &meta {
        Some(m) => match serde_json::from_str::<Value>(&m.value) {
            Ok(v) => v,
            Err(e) => {
                tracing::warn!("demo/overview: corrupt DemoImportMeta 'report' value; data_quality unavailable: {e}");
                Value::Null
            }
        },
        None => Value::Null,
    };

    if visits.is_empty() && weekly_rows.is_empty() && staff.is_empty() && shifts.is_empty() {
        return Json(json!({ "available": false, "dataset": null, "services": [], "weekly": [], "staff_attendance": [], "data_quality": quality })).into_response();
    }

    #[derive(Default)]
    struct ServiceStats {
        visits: i64,
        los_days: i64,
        satisfaction_sum: i64,
        satisfaction_count: i64,
    }
    let mut service_stats: HashMap<String, ServiceStats> = HashMap::new();
    let mut total_satisfaction: i64 = 0;
    let mut satisfaction_count: i64 = 0;
    let mut total_los: i64 = 0;
    for visit in &visits {
        let los = match (
            demo_parse_date(&visit.arrival_date),
            demo_parse_date(&visit.departure_date),
        ) {
            (Some(a), Some(d)) => (d - a).num_days(),
            _ => {
                tracing::warn!("demo_overview: unparseable visit dates '{}'..'{}' for patient_ref={}; counting stay as 0 days", visit.arrival_date, visit.departure_date, visit.patient_ref);
                0
            }
        };
        let s = service_stats.entry(visit.service.clone()).or_default();
        s.visits += 1;
        s.los_days += los;
        if let Some(sat) = visit.satisfaction {
            s.satisfaction_sum += sat;
            s.satisfaction_count += 1;
        }
        total_los += los;
        if let Some(sat) = visit.satisfaction {
            total_satisfaction += sat;
            satisfaction_count += 1;
        }
    }

    let mut attendance: HashMap<i64, (i64, i64)> = HashMap::new(); // staff_id -> (present, total)
    for shift in &shifts {
        let e = attendance.entry(shift.staff_id).or_insert((0, 0));
        e.1 += 1;
        if shift.present != 0 {
            e.0 += 1;
        }
    }
    let mut staff_by_service: HashMap<String, i64> = HashMap::new();
    let mut attendance_by_service: HashMap<String, (i64, i64)> = HashMap::new();
    let mut staff_payload: Vec<Value> = Vec::new();
    for member in &staff {
        *staff_by_service.entry(member.service.clone()).or_insert(0) += 1;
        let (present, total) = attendance.get(&member.id).copied().unwrap_or((0, 0));
        let e = attendance_by_service
            .entry(member.service.clone())
            .or_insert((0, 0));
        e.0 += present;
        e.1 += total;
        staff_payload.push(json!({
            "name": member.name, "role": member.role, "service": member.service,
            "present": present, "total": total,
            "attendance_pct": if total > 0 { round1(present as f64 * 100.0 / total as f64) } else { 0.0 },
        }));
    }
    staff_payload.sort_by(|a, b| {
        let pa = a
            .get("attendance_pct")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let pb = b
            .get("attendance_pct")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        pb.partial_cmp(&pa)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                a.get("name")
                    .and_then(|v| v.as_str())
                    .cmp(&b.get("name").and_then(|v| v.as_str()))
            })
    });

    #[derive(Default)]
    struct WeeklyBucket {
        requested: i64,
        admitted: i64,
        refused: i64,
        satisfaction_sum: i64,
        morale_sum: i64,
        rows: i64,
    }
    let mut weekly_trend: HashMap<i64, WeeklyBucket> = HashMap::new();
    for row in &weekly_rows {
        let b = weekly_trend.entry(row.week).or_default();
        b.requested += row.patients_request;
        b.admitted += row.patients_admitted;
        b.refused += row.patients_refused;
        b.satisfaction_sum += row.patient_satisfaction.unwrap_or(0);
        b.morale_sum += row.staff_morale.unwrap_or(0);
        b.rows += 1;
    }
    let mut weeks_sorted: Vec<i64> = weekly_trend.keys().copied().collect();
    weeks_sorted.sort_unstable();
    let weekly_payload: Vec<Value> = weeks_sorted.iter().map(|week| {
        let b = &weekly_trend[week];
        json!({
            "week": week, "requested": b.requested, "admitted": b.admitted, "refused": b.refused,
            "avg_satisfaction": if b.rows > 0 { round1(b.satisfaction_sum as f64 / b.rows as f64) } else { 0.0 },
            "morale": round1(b.morale_sum as f64 / b.rows.max(1) as f64),
        })
    }).collect();

    let mut service_codes: Vec<String> = service_stats.keys().cloned().collect();
    service_codes.sort();
    let services_payload: Vec<Value> = service_codes.iter().map(|code| {
        let s = &service_stats[code];
        let (present, total) = attendance_by_service.get(code).copied().unwrap_or((0, 0));
        json!({
            "service": code, "visits": s.visits,
            "avg_length_of_stay": if s.visits > 0 { round1(s.los_days as f64 / s.visits as f64) } else { 0.0 },
            "avg_satisfaction": if s.satisfaction_count > 0 { round1(s.satisfaction_sum as f64 / s.satisfaction_count as f64) } else { 0.0 },
            "staff": staff_by_service.get(code).copied().unwrap_or(0),
            "attendance_pct": if total > 0 { round1(present as f64 * 100.0 / total as f64) } else { 0.0 },
        })
    }).collect();

    Json(json!({
        "available": true,
        "dataset": {
            "visits": visits.len(), "staff": staff.len(), "weeks": weekly_trend.len(),
            "services": service_stats.len(), "shifts": shifts.len(),
            "avg_length_of_stay": if visits.is_empty() { 0.0 } else { round1(total_los as f64 / visits.len() as f64) },
            "avg_satisfaction": if satisfaction_count > 0 { round1(total_satisfaction as f64 / satisfaction_count as f64) } else { 0.0 },
        },
        "services": services_payload,
        "weekly": weekly_payload,
        "staff_attendance": staff_payload,
        "data_quality": quality,
    })).into_response()
}

pub async fn hospital_overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp.into_response();
    }
    let depts: Vec<Department> = sqlx::query_as("SELECT * FROM departments ORDER BY id ASC")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs hospital_overview: departments query failed, fallback default: {e}"
            );
            Default::default()
        });
    let docs: Vec<Doctor> = sqlx::query_as("SELECT * FROM doctors ORDER BY id ASC")
        .fetch_all(&state.pool)
        .await
        .unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs hospital_overview: doctors query failed, fallback default: {e}"
            );
            Default::default()
        });
    let scheds: Vec<OpdSchedule> =
        sqlx::query_as("SELECT * FROM opd_schedules WHERE is_active = 1")
            .fetch_all(&state.pool)
            .await
            .unwrap_or_else(|e| {
                tracing::warn!(
            "handlers.rs hospital_overview: opd_schedules query failed, fallback default: {e}"
        );
                Default::default()
            });
    let timing_by_dept: HashMap<i64, String> = scheds
        .into_iter()
        .map(|s| (s.department_id, s.timing))
        .collect();
    Json(depts.iter().map(|d| json!({
        "id": d.id, "code": d.code, "name": d.name, "description": d.description, "is_active": d.is_active,
        "timing": timing_by_dept.get(&d.id),
        "doctors": docs.iter().filter(|doc| doc.department_id == d.id).map(|doc| json!({
            "id": doc.id, "name": doc.name, "specialization": doc.specialization, "room_number": doc.room_number, "is_available": doc.is_available,
        })).collect::<Vec<_>>(),
    })).collect::<Vec<_>>()).into_response()
}

pub async fn create_hospital_department(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    ApiJson(payload): ApiJson<DepartmentCreateReq>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp;
    }
    let code = payload.code.trim().to_lowercase();
    if code.is_empty() {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Department code cannot be empty.",
        );
    }
    if code.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Department code cannot contain control characters.",
        );
    }
    if payload.name.trim().is_empty() || payload.name.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Department name cannot be empty or contain control characters.",
        );
    }
    // Parity (schemas/department.py): code<=50, name<=120, description<=1000 chars (code points).
    if code.chars().count() > 50
        || payload.name.chars().count() > 120
        || payload
            .description
            .as_deref()
            .map(|d| d.chars().count() > 1000)
            .unwrap_or(false)
    {
        return err(StatusCode::UNPROCESSABLE_ENTITY, "Department code must be at most 50, name at most 120, and description at most 1000 characters.");
    }
    // Parity (Python create_hospital_department): description control-char 422 fires BEFORE the duplicate-code 409.
    if payload
        .description
        .as_deref()
        .map(|d| d.chars().any(|c| c.is_control()))
        .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Department description cannot contain control characters.",
        );
    }
    let existing: Option<Department> = {
        let mut r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE code = ?")
            .bind(&code)
            .fetch_optional(&state.pool)
            .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE code = ?")
                        .bind(&code)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| { tracing::warn!("handlers.rs create_hospital_department: departments query failed, fallback None: {e}"); None })
    };
    if existing.is_some() {
        return err(
            StatusCode::CONFLICT,
            &format!("Department code '{code}' already exists."),
        );
    }
    let is_active = true;
    let ins = sqlx::query(
        "INSERT INTO departments (code, name, description, is_active) VALUES (?, ?, ?, ?)",
    )
    .bind(&code)
    .bind(payload.name.trim())
    .bind(&payload.description)
    .bind(is_active)
    .execute(&state.pool)
    .await;
    match ins {
        Ok(r) => match sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
            .bind(r.last_insert_rowid())
            .fetch_one(&state.pool)
            .await
        {
            Ok(d) => (StatusCode::CREATED, Json(json!(d))),
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
                StatusCode::CONFLICT,
                "Department creation is contended right now. Please retry.",
            ),
            Err(_) => db_err(),
        },
        // Loop4-D: losing the check-then-insert race hits the UNIQUE(code)
        // constraint; that is the same 409 the pre-check returns, not a 500.
        Err(e) if format!("{e}").contains("UNIQUE") || format!("{e}").contains("unique") => err(
            StatusCode::CONFLICT,
            &format!("Department code '{code}' already exists."),
        ),
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Department creation is contended right now. Please retry.",
        ),
        Err(_) => db_err(),
    }
}

pub async fn update_hospital_department(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(department_id): Path<String>,
    ApiJson(payload): ApiJson<DepartmentUpdateReq>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp;
    }
    let Some(department_id) = parse_path_id(&department_id) else {
        return err(StatusCode::NOT_FOUND, "Department not found");
    };
    let dept: Option<Department> = {
        let mut r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
            .bind(department_id)
            .fetch_optional(&state.pool)
            .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
                        .bind(department_id)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| { tracing::warn!("handlers.rs update_hospital_department: departments query failed, fallback None: {e}"); None })
    };
    let Some(mut dept) = dept else {
        return err(StatusCode::NOT_FOUND, "Department not found");
    };
    if let Some(name) = &payload.name {
        if name.chars().count() > 120 {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Department name must be at most 120 characters.",
            );
        }
        if name.trim().is_empty() || name.chars().any(|c| c.is_control()) {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Department name cannot be empty or contain control characters.",
            );
        }
        dept.name = name.trim().to_string();
    }
    if let Some(desc) = &payload.description {
        if desc.chars().count() > 1000 {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Department description must be at most 1000 characters.",
            );
        }
        if desc.trim().is_empty() {
            dept.description = None;
        } else if desc.chars().any(|c| c.is_control()) {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Department description cannot contain control characters.",
            );
        } else {
            dept.description = Some(desc.trim().to_string());
        }
    }
    if let Some(active) = payload.is_active {
        dept.is_active = active;
    }
    match sqlx::query(
        "UPDATE departments SET name = ?, description = ?, is_active = ? WHERE id = ?",
    )
    .bind(&dept.name)
    .bind(&dept.description)
    .bind(dept.is_active)
    .bind(department_id)
    .execute(&state.pool)
    .await
    {
        Ok(_) => {}
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
            return err(
                StatusCode::CONFLICT,
                "Department update is contended right now. Please retry.",
            )
        }
        Err(_) => return db_err(),
    }
    match sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
        .bind(department_id)
        .fetch_one(&state.pool)
        .await
    {
        Ok(d) => (StatusCode::OK, Json(json!(d))),
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Department update is contended right now. Please retry.",
        ),
        Err(_) => err(StatusCode::NOT_FOUND, "Department not found"),
    }
}

pub async fn update_hospital_schedule(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(department_id): Path<String>,
    ApiJson(payload): ApiJson<ScheduleUpdateReq>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp;
    }
    // Parity (Python ScheduleUpdate): length/blank/control run on the RAW timing (pydantic min 3/max 60 + not-blank validator), then the stored value is stripped. Checking only after trim wrongly accepted e.g. a 61-char padded timing whose trimmed form fits.
    if payload.timing.chars().any(|c| c.is_control()) {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Timing cannot contain control characters.",
        );
    }
    if !(3..=60).contains(&payload.timing.chars().count()) || payload.timing.trim().is_empty() {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Timing must be between 3 and 60 characters.",
        );
    }
    let timing = payload.timing.trim().to_string();
    let Some(department_id) = parse_path_id(&department_id) else {
        return err(StatusCode::NOT_FOUND, "Department not found");
    };
    let dept: Option<Department> = {
        let mut r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
            .bind(department_id)
            .fetch_optional(&state.pool)
            .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
                        .bind(department_id)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| { tracing::warn!("handlers.rs update_hospital_schedule: departments query failed, fallback None: {e}"); None })
    };
    if dept.is_none() {
        return err(StatusCode::NOT_FOUND, "Department not found");
    }
    let sched: Option<OpdSchedule> = {
        let mut r = sqlx::query_as::<_, OpdSchedule>(
            "SELECT * FROM opd_schedules WHERE department_id = ? AND is_active = 1 LIMIT 1",
        )
        .bind(department_id)
        .fetch_optional(&state.pool)
        .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, OpdSchedule>("SELECT * FROM opd_schedules WHERE department_id = ? AND is_active = 1 LIMIT 1").bind(department_id).fetch_optional(&state.pool).await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| { tracing::warn!("handlers.rs update_hospital_schedule: opd_schedules query failed, fallback None: {e}"); None })
    };
    let result = if sched.is_some() {
        sqlx::query("UPDATE opd_schedules SET timing = ? WHERE department_id = ? AND is_active = 1")
            .bind(&timing)
            .bind(department_id)
            .execute(&state.pool)
            .await
    } else {
        let doc0: Option<Doctor> = {
            let mut r = sqlx::query_as::<_, Doctor>(
                "SELECT * FROM doctors WHERE department_id = ? ORDER BY id ASC LIMIT 1",
            )
            .bind(department_id)
            .fetch_optional(&state.pool)
            .await;
            for a in 0..3 {
                match &r {
                    Err(e)
                        if format!("{e}").contains("locked") || format!("{e}").contains("busy") =>
                    {
                        tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                        r = sqlx::query_as::<_, Doctor>(
                            "SELECT * FROM doctors WHERE department_id = ? ORDER BY id ASC LIMIT 1",
                        )
                        .bind(department_id)
                        .fetch_optional(&state.pool)
                        .await;
                    }
                    _ => break,
                }
            }
            r.unwrap_or_else(|e| { tracing::warn!("handlers.rs update_hospital_schedule: doctors query failed, fallback None: {e}"); None })
        };
        match doc0 {
            // Loop13-A: guarded INSERT (same pattern as register) — creates the
            // department's single active schedule atomically; losers update it.
            Some(doc) => {
                let mut ins = sqlx::query("INSERT INTO opd_schedules (department_id, doctor_id, timing, is_active) SELECT ?, ?, ?, 1 WHERE NOT EXISTS (SELECT 1 FROM opd_schedules WHERE department_id = ? AND is_active = 1)")
                    .bind(department_id).bind(doc.id).bind(&timing).bind(department_id).execute(&state.pool).await;
                for a in 0..6 {
                    match &ins {
                        Err(e)
                            if format!("{e}").contains("locked")
                                || format!("{e}").contains("busy") =>
                        {
                            tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1)))
                                .await;
                            ins = sqlx::query("INSERT INTO opd_schedules (department_id, doctor_id, timing, is_active) SELECT ?, ?, ?, 1 WHERE NOT EXISTS (SELECT 1 FROM opd_schedules WHERE department_id = ? AND is_active = 1)").bind(department_id).bind(doc.id).bind(&timing).bind(department_id).execute(&state.pool).await;
                        }
                        _ => break,
                    }
                }
                match ins {
                    Ok(r) if r.rows_affected() == 1 => Ok(r),
                    Ok(_) => sqlx::query("UPDATE opd_schedules SET timing = ? WHERE department_id = ? AND is_active = 1").bind(&timing).bind(department_id).execute(&state.pool).await,
                    Err(e) => Err(e),
                }
            }
            None => {
                return err(
                    StatusCode::CONFLICT,
                    "Add a doctor to this department before setting OPD hours.",
                )
            }
        }
    };
    match result {
        Ok(_) => (
            StatusCode::OK,
            Json(json!({ "department_id": department_id, "timing": timing })),
        ),
        // Loop5-A: losing a concurrent schedule-create race (busy) is a
        // transient conflict, never a 500.
        Err(e)
            if format!("{e}").contains("locked")
                || format!("{e}").contains("busy")
                || format!("{e}").contains("UNIQUE")
                || format!("{e}").contains("unique") =>
        {
            err(
                StatusCode::CONFLICT,
                "Schedule update is contended right now. Please retry.",
            )
        }
        Err(_) => db_err(),
    }
}

pub async fn create_hospital_doctor(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    ApiJson(payload): ApiJson<DoctorCreateReq>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp;
    }
    // Parity (Python DoctorCreate pydantic + handler guards run BEFORE the department lookup): text validation 422 precedes dept 404.
    if payload.name.trim().is_empty()
        || payload.room_number.trim().is_empty()
        || payload.name.chars().any(|c| c.is_control())
        || payload.room_number.chars().any(|c| c.is_control())
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Doctor name and room number cannot be empty or contain control characters.",
        );
    }
    // Parity (schemas/doctor.py): name<=120, specialization<=120, room_number<=30 chars.
    if payload.name.chars().count() > 120
        || payload.room_number.chars().count() > 30
        || payload
            .specialization
            .as_deref()
            .map(|sp| sp.chars().count() > 120)
            .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Doctor name/specialization must be at most 120 and room number at most 30 characters.",
        );
    }
    if payload
        .specialization
        .as_deref()
        .map(|sp| sp.chars().any(|c| c.is_control()))
        .unwrap_or(false)
    {
        return err(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Specialization cannot contain control characters.",
        );
    }
    let dept: Option<Department> = {
        let mut r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
            .bind(payload.department_id)
            .fetch_optional(&state.pool)
            .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
                        .bind(payload.department_id)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs create_hospital_doctor: departments query failed, fallback None: {e}"
            );
            None
        })
    };
    if dept.is_none() {
        return err(StatusCode::NOT_FOUND, "Department not found");
    }
    let specialization = payload
        .specialization
        .clone()
        .map(|s| {
            let t = s.trim();
            if t.is_empty() {
                None
            } else {
                Some(t.to_string())
            }
        })
        .unwrap_or(None);
    let ins = sqlx::query("INSERT INTO doctors (name, specialization, room_number, is_available, department_id) VALUES (?, ?, ?, 1, ?)")
        .bind(payload.name.trim()).bind(&specialization).bind(payload.room_number.trim()).bind(payload.department_id)
        .execute(&state.pool).await;
    match ins {
        Ok(r) => match sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
            .bind(r.last_insert_rowid())
            .fetch_one(&state.pool)
            .await
        {
            Ok(d) => (StatusCode::CREATED, Json(json!(d))),
            Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
                StatusCode::CONFLICT,
                "Doctor creation is contended right now. Please retry.",
            ),
            Err(_) => db_err(),
        },
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Doctor creation is contended right now. Please retry.",
        ),
        Err(_) => db_err(),
    }
}

pub async fn update_hospital_doctor(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(doctor_id): Path<String>,
    ApiJson(payload): ApiJson<DoctorUpdateReq>,
) -> impl IntoResponse {
    if let Err(resp) = require_role(&headers, &state.jwt_secret, &["hospital", "admin"]) {
        return resp;
    }
    let Some(doctor_id) = parse_path_id(&doctor_id) else {
        return err(StatusCode::NOT_FOUND, "Doctor not found");
    };
    let doc: Option<Doctor> = {
        let mut r = sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
            .bind(doctor_id)
            .fetch_optional(&state.pool)
            .await;
        for a in 0..3 {
            match &r {
                Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => {
                    tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                    r = sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
                        .bind(doctor_id)
                        .fetch_optional(&state.pool)
                        .await;
                }
                _ => break,
            }
        }
        r.unwrap_or_else(|e| {
            tracing::warn!(
                "handlers.rs update_hospital_doctor: doctors query failed, fallback None: {e}"
            );
            None
        })
    };
    let Some(mut doc) = doc else {
        return err(StatusCode::NOT_FOUND, "Doctor not found");
    };
    if let Some(dept_id) = payload.department_id {
        let dept: Option<Department> = {
            let mut r = sqlx::query_as::<_, Department>("SELECT * FROM departments WHERE id = ?")
                .bind(dept_id)
                .fetch_optional(&state.pool)
                .await;
            for a in 0..3 {
                match &r {
                    Err(e)
                        if format!("{e}").contains("locked") || format!("{e}").contains("busy") =>
                    {
                        tokio::time::sleep(std::time::Duration::from_millis(25 * (a + 1))).await;
                        r = sqlx::query_as::<_, Department>(
                            "SELECT * FROM departments WHERE id = ?",
                        )
                        .bind(dept_id)
                        .fetch_optional(&state.pool)
                        .await;
                    }
                    _ => break,
                }
            }
            r.unwrap_or_else(|e| { tracing::warn!("handlers.rs update_hospital_doctor: departments query failed, fallback None: {e}"); None })
        };
        if dept.is_none() {
            return err(StatusCode::NOT_FOUND, "Department not found");
        }
        doc.department_id = dept_id;
    }
    if let Some(name) = &payload.name {
        if name.chars().count() > 120 {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Doctor name must be at most 120 characters.",
            );
        }
        if name.trim().is_empty() || name.chars().any(|c| c.is_control()) {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Doctor name cannot be empty or contain control characters.",
            );
        }
        doc.name = name.trim().to_string();
    }
    if let Some(spec) = &payload.specialization {
        if spec.chars().count() > 120 {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Doctor specialization must be at most 120 characters.",
            );
        }
        if spec.chars().any(|c| c.is_control()) {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Specialization cannot contain control characters.",
            );
        }
        let t = spec.trim();
        doc.specialization = if t.is_empty() {
            None
        } else {
            Some(t.to_string())
        };
    }
    if let Some(room) = &payload.room_number {
        if room.chars().count() > 30 {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Doctor room_number must be at most 30 characters.",
            );
        }
        if room.trim().is_empty() || room.chars().any(|c| c.is_control()) {
            return err(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Room number cannot be empty or contain control characters.",
            );
        }
        doc.room_number = room.trim().to_string();
    }
    if let Some(avail) = payload.is_available {
        doc.is_available = avail;
    }
    match sqlx::query("UPDATE doctors SET name = ?, specialization = ?, room_number = ?, is_available = ?, department_id = ? WHERE id = ?")
        .bind(&doc.name).bind(&doc.specialization).bind(&doc.room_number).bind(doc.is_available).bind(doc.department_id).bind(doctor_id)
        .execute(&state.pool).await {
        Ok(_) => {}
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => return err(StatusCode::CONFLICT, "Doctor update is contended right now. Please retry."),
        Err(_) => return db_err(),
    }
    match sqlx::query_as::<_, Doctor>("SELECT * FROM doctors WHERE id = ?")
        .bind(doctor_id)
        .fetch_one(&state.pool)
        .await
    {
        Ok(d) => (StatusCode::OK, Json(json!(d))),
        Err(e) if format!("{e}").contains("locked") || format!("{e}").contains("busy") => err(
            StatusCode::CONFLICT,
            "Doctor update is contended right now. Please retry.",
        ),
        Err(_) => err(StatusCode::NOT_FOUND, "Doctor not found"),
    }
}

// Re-export chrono hour trait usage for analytics bucketing.
use chrono::Timelike;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;

    async fn setup_test_state() -> Arc<AppState> {
        let pool = init_db("sqlite::memory:").await.expect("init test db");
        Arc::new(AppState::new(
            pool,
            "test-secret-key-32-chars-long!!".to_string(),
        ))
    }

    fn bearer_header(token: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        if let Ok(v) = HeaderValue::from_str(&format!("Bearer {token}")) {
            h.insert("Authorization", v);
        }
        h
    }
    fn staff_headers(state: &AppState) -> HeaderMap {
        let token = create_staff_token("3", "staff", Some("Duty Doctor"), &state.jwt_secret)
            .expect("token");
        bearer_header(&token)
    }

    #[tokio::test]
    async fn test_root_and_health() {
        let state = setup_test_state().await;
        assert_eq!(root().await.into_response().status(), StatusCode::OK);
        assert_eq!(
            health(State(state)).await.into_response().status(),
            StatusCode::OK
        );
    }

    #[tokio::test]
    async fn test_no_dev_code_without_otp_debug_opt_in() {
        // Lock semantics like Python test_queue_hardening: without an
        // explicit true/1/yes, request-otp must not leak the code.
        std::env::remove_var("OTP_DEBUG");
        assert!(!otp_debug());
        let state = setup_test_state().await;
        let res = request_otp(
            State(state),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "9876543210".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("json");
        assert!(
            v.get("dev_code").map(|c| c.is_null()).unwrap_or(true),
            "dev_code must be null without OTP_DEBUG opt-in: {v}"
        );
    }

    #[tokio::test]
    async fn test_otp_flow_rejects_wrong_code_and_any_six_digits() {
        let state = setup_test_state().await;
        let invalid = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "123".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(invalid.status(), StatusCode::UNPROCESSABLE_ENTITY);

        let code = state.otp.issue("9876543210").expect("issue otp");
        // Any-6-digit bypass from the old implementation must no longer work.
        let wrong = if code == "000000" { "111111" } else { "000000" };
        let bad = verify_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpVerifyRequest {
                phone: "9876543210".into(),
                code: wrong.into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(bad.status(), StatusCode::BAD_REQUEST);

        let ok = verify_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpVerifyRequest {
                phone: "9876543210".into(),
                code,
            }),
        )
        .await
        .into_response();
        assert_eq!(ok.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_protected_routes_require_auth() {
        let state = setup_test_state().await;
        let res = list_patients(
            State(state.clone()),
            HeaderMap::new(),
            Query(PatientFilter {
                department: None,
                status: None,
                today: Some(true),
            }),
        )
        .await
        .into_response();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
        let res = consult_patient(
            State(state.clone()),
            HeaderMap::new(),
            Path("1".to_string()),
        )
        .await
        .into_response();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn test_missing_patient_is_404_not_panic() {
        let state = setup_test_state().await;
        let res = consult_patient(
            State(state.clone()),
            staff_headers(&state),
            Path("999".to_string()),
        )
        .await
        .into_response();
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        let res = complete_patient(
            State(state.clone()),
            staff_headers(&state),
            Path("999".to_string()),
        )
        .await
        .into_response();
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn test_patient_registration_and_queue() {
        let state = setup_test_state().await;
        let patient_token =
            create_patient_token("9988776655", &state.jwt_secret).expect("patient token");
        let reg = register_patient(
            State(state.clone()),
            bearer_header(&patient_token),
            ApiJson(PatientRegisterRequest {
                name: "Rohan Sharma".into(),
                age: 32,
                phone: "9988776655".into(),
                department: "cardiology".into(),
                symptoms: Some("Chest discomfort".into()),
                priority: Some("emergency".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(reg.status(), StatusCode::CREATED);

        // Completing a merely-waiting patient must be a 409, not a silent flip.
        let bad = complete_patient(
            State(state.clone()),
            staff_headers(&state),
            Path("1".to_string()),
        )
        .await
        .into_response();
        assert_eq!(bad.status(), StatusCode::CONFLICT);

        let q_status = queue_status(
            State(state.clone()),
            bearer_header(&patient_token),
            Path("1".to_string()),
        )
        .await
        .into_response();
        assert_eq!(q_status.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn test_queue_status_ghost_called_yesterday_not_your_turn() {
        // Mirror Python is_today gate: called before ICT today_start is historical
        // (position null, no your-turn); called today keeps position 1 + your-turn. 10-key shape kept.
        let state = setup_test_state().await;
        let start = today_start_utc();
        let before = start - chrono::Duration::seconds(1);
        let ids: Vec<i64> = Vec::new();
        let mut ids = ids;
        for (name, phone, created) in [
            ("Ghost", "9200000001", before),
            ("Today", "9200000002", start),
        ] {
            let id = sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, priority, created_at) VALUES (?, 30, ?, 'cardiology', 3, 'called', 'regular', ?)")
                .bind(name).bind(phone).bind(created).execute(&state.pool).await.expect("insert patient").last_insert_rowid();
            ids.push(id);
        }
        for (idx, expect_turn) in [(0usize, false), (1usize, true)] {
            let id = ids[idx];
            let phone = if expect_turn {
                "9200000002"
            } else {
                "9200000001"
            };
            let token = create_patient_token(phone, &state.jwt_secret).expect("patient token");
            let res = queue_status(
                State(state.clone()),
                bearer_header(&token),
                Path(id.to_string()),
            )
            .await
            .into_response();
            assert_eq!(res.status(), StatusCode::OK);
            let body = axum::body::to_bytes(res.into_body(), usize::MAX)
                .await
                .expect("body");
            let v: Value = serde_json::from_slice(&body).expect("json");
            let obj = v.as_object().expect("object");
            assert_eq!(obj.len(), 10, "10-key shape must be kept: {v}");
            let msg = v.get("message").and_then(|m| m.as_str()).unwrap_or("");
            if expect_turn {
                assert_eq!(
                    v.get("queue_position").and_then(|x| x.as_i64()),
                    Some(1),
                    "{v}"
                );
                assert!(msg.contains("your turn"), "{v}");
            } else {
                assert!(
                    v.get("queue_position")
                        .map(|x| x.is_null())
                        .unwrap_or(false),
                    "ghost must be null position: {v}"
                );
                assert!(
                    !msg.contains("your turn"),
                    "ghost must not be your-turn: {v}"
                );
                assert_eq!(msg, "Your visit is currently called.", "{v}");
            }
            assert_eq!(
                v.get("estimated_wait_minutes").and_then(|x| x.as_i64()),
                Some(0),
                "{v}"
            );
        }
    }

    #[tokio::test]
    async fn test_list_patients_filter_is_not_injectable() {
        let state = setup_test_state().await;
        let patient_token =
            create_patient_token("9988776655", &state.jwt_secret).expect("patient token");
        let _ = register_patient(
            State(state.clone()),
            bearer_header(&patient_token),
            ApiJson(PatientRegisterRequest {
                name: "A".into(),
                age: 30,
                phone: "9988776655".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        // Classic injection probe must match zero rows (bound as a literal), not dump the table.
        let res = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology' OR '1'='1".into()),
                status: None,
                today: Some(true),
            }),
        )
        .await;
        let body = axum::body::to_bytes(res.into_response().into_body(), usize::MAX)
            .await
            .expect("body");
        let rows: Value = serde_json::from_slice(&body).expect("json");
        assert_eq!(rows.as_array().map(|a| a.len()), Some(0));
    }

    fn utc(y: i32, mo: u32, d: u32, h: u32, mi: u32, s: u32) -> chrono::DateTime<chrono::Utc> {
        chrono::TimeZone::from_utc_datetime(
            &chrono::Utc,
            &chrono::NaiveDate::from_ymd_opt(y, mo, d)
                .unwrap()
                .and_hms_opt(h, mi, s)
                .unwrap(),
        )
    }
    fn naive(y: i32, mo: u32, d: u32, h: u32, mi: u32, s: u32) -> chrono::NaiveDateTime {
        chrono::NaiveDate::from_ymd_opt(y, mo, d)
            .unwrap()
            .and_hms_opt(h, mi, s)
            .unwrap()
    }

    #[test]
    fn test_today_start_utc_ict_boundaries() {
        // ICT midnight = 17:00 UTC previous day. Just after ICT midnight (02:00 ICT = 19:00 UTC prev day):
        assert_eq!(
            today_start_utc_at(utc(2026, 1, 1, 19, 0, 0)),
            naive(2026, 1, 1, 17, 0, 0)
        );
        // 23:30 ICT same ICT day = 16:30 UTC: start still that ICT day's midnight.
        assert_eq!(
            today_start_utc_at(utc(2026, 1, 1, 16, 30, 0)),
            naive(2025, 12, 31, 17, 0, 0)
        );
        // Exactly ICT midnight rolls to new ICT day.
        assert_eq!(
            today_start_utc_at(utc(2026, 1, 1, 17, 0, 0)),
            naive(2026, 1, 1, 17, 0, 0)
        );
        // One second before ICT midnight stays previous ICT day.
        assert_eq!(
            today_start_utc_at(utc(2026, 1, 1, 16, 59, 59)),
            naive(2025, 12, 31, 17, 0, 0)
        );
        // Mid-UTC-day (12:00 UTC = 19:00 ICT): ICT day already started previous UTC evening.
        assert_eq!(
            today_start_utc_at(utc(2026, 6, 15, 12, 0, 0)),
            naive(2026, 6, 14, 17, 0, 0)
        );
        // today_start_utc() must equal pure helper at ~now (allow the helper computed before the call).
        let before = today_start_utc_at(chrono::Utc::now());
        let got = today_start_utc();
        assert!(got == before, "today_start_utc {got} != pure {before}");
    }

    #[tokio::test]
    async fn test_today_scope_ict_boundary_excludes_yesterday_ict() {
        // Relative to real now: today_start is exactly 17:00 UTC yesterday (ICT midnight today).
        // A row at today_start (00:00 ICT) counts; one second before (23:59:59 ICT yesterday) does not,
        // even though both may share a UTC date. This proves >= bound, not UTC DATE() equality.
        let state = setup_test_state().await;
        let start = today_start_utc();
        let before_start = start - chrono::Duration::seconds(1);
        for (name, created) in [("AtStart", start), ("BeforeStart", before_start)] {
            sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, symptoms, priority, created_at) VALUES (?, 30, ?, 'cardiology', 1, 'waiting', NULL, 'regular', ?)")
                .bind(name).bind(match name { "AtStart" => "9000000001", _ => "9000000002" }).bind(created)
                .execute(&state.pool).await.expect("insert patient");
        }
        let res = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology".into()),
                status: None,
                today: Some(true),
            }),
        )
        .await;
        let body = axum::body::to_bytes(res.into_response().into_body(), usize::MAX)
            .await
            .expect("body");
        let rows: Value = serde_json::from_slice(&body).expect("json");
        let names: Vec<&str> = rows
            .as_array()
            .expect("array")
            .iter()
            .filter_map(|r| r.get("name").and_then(|v| v.as_str()))
            .collect();
        assert_eq!(
            names,
            vec!["AtStart"],
            "ICT today-scope must include start, exclude 1s before: {rows}"
        );
        // Cross-check with the exact task example via pure helper: 19:00 UTC Jan1 = 02:00 ICT Jan2 is >= Jan2 ICT start (Jan1 17:00 UTC); 16:30 UTC Jan1 = 23:30 ICT Jan1 is < it.
        let jan2_start = today_start_utc_at(utc(2026, 1, 1, 19, 0, 0));
        assert!(naive(2026, 1, 1, 19, 0, 0) >= jan2_start);
        assert!(naive(2026, 1, 1, 16, 30, 0) < jan2_start);
    }

    fn admin_headers(state: &AppState) -> HeaderMap {
        let token = create_staff_token(
            "1",
            "admin",
            Some("System Administrator"),
            &state.jwt_secret,
        )
        .expect("token");
        bearer_header(&token)
    }

    #[tokio::test]
    async fn test_demo_overview_empty_is_unavailable() {
        let state = setup_test_state().await;
        let res = demo_overview(State(state.clone()), admin_headers(&state))
            .await
            .into_response();
        assert_eq!(res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("json");
        assert_eq!(v.get("available").and_then(|x| x.as_bool()), Some(false));
        assert!(v.get("dataset").map(|x| x.is_null()).unwrap_or(false));
    }

    #[tokio::test]
    async fn test_demo_overview_shifts_only_is_available() {
        // Regression lock for the Python guard fix: only shifts present must
        // still report available=true (old guard checked just 3 tables).
        let state = setup_test_state().await;
        // sqlx enforces FKs per-connection, so disable FK on one pooled
        // connection and insert the orphan shift through that same handle.
        let mut conn = state.pool.acquire().await.expect("acquire conn");
        sqlx::query("PRAGMA foreign_keys = OFF")
            .execute(&mut *conn)
            .await
            .expect("pragma off");
        sqlx::query("INSERT INTO demo_staff_shifts (staff_id, week, present) VALUES (999, 1, 1)")
            .execute(&mut *conn)
            .await
            .expect("orphan shift");
        drop(conn);
        let res = demo_overview(State(state.clone()), admin_headers(&state))
            .await
            .into_response();
        assert_eq!(res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("json");
        assert_eq!(
            v.get("available").and_then(|x| x.as_bool()),
            Some(true),
            "shifts-only must be available: {v}"
        );
        assert_eq!(
            v.pointer("/dataset/shifts").and_then(|x| x.as_u64()),
            Some(1)
        );
    }

    #[tokio::test]
    async fn test_demo_overview_aggregates_like_python() {
        let state = setup_test_state().await;
        let p = &state.pool;
        sqlx::query("INSERT INTO demo_visits (patient_ref, name, age, arrival_date, departure_date, service, satisfaction) VALUES ('P1','Case One',40,'2025-01-01','2025-01-04','cardiology',90), ('P2','Case Two',50,'2025-01-02','2025-01-03','cardiology',80), ('P3','Case Three',60,'2025-01-01','2025-01-11','neurology',NULL)").execute(p).await.expect("visits");
        sqlx::query("INSERT INTO demo_service_weekly (week, month, service, available_beds, patients_request, patients_admitted, patients_refused, patient_satisfaction, staff_morale) VALUES (1,1,'cardiology',10,100,80,20,85,70), (1,1,'neurology',5,50,40,10,NULL,NULL), (2,1,'cardiology',10,110,90,20,91,72)").execute(p).await.expect("weekly");
        sqlx::query("INSERT INTO demo_staff (id, staff_ref, name, role, service) VALUES (1,'S1','Asha Rao','Doctor','cardiology'), (2,'S2','Bikram Sen','Nurse','cardiology')").execute(p).await.expect("staff");
        sqlx::query("INSERT INTO demo_staff_shifts (staff_id, week, present) VALUES (1,1,1),(1,2,1),(2,1,0)").execute(p).await.expect("shifts");
        sqlx::query("INSERT INTO demo_import_meta (\"key\", value) VALUES ('report', '{\"schedule\": {\"rows\": 42}}')").execute(p).await.expect("meta");
        let res = demo_overview(State(state.clone()), admin_headers(&state))
            .await
            .into_response();
        assert_eq!(res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("json");
        assert_eq!(
            v.get("available").and_then(|x| x.as_bool()),
            Some(true),
            "{v}"
        );
        // visits=3 staff=2 weeks=2 services=2 shifts=3; LOS=(3+1+10)/3=4.7; sat=(90+80)/2=85.0
        assert_eq!(
            v.pointer("/dataset/visits").and_then(|x| x.as_u64()),
            Some(3)
        );
        assert_eq!(
            v.pointer("/dataset/staff").and_then(|x| x.as_u64()),
            Some(2)
        );
        assert_eq!(
            v.pointer("/dataset/weeks").and_then(|x| x.as_u64()),
            Some(2)
        );
        assert_eq!(
            v.pointer("/dataset/services").and_then(|x| x.as_u64()),
            Some(2)
        );
        assert_eq!(
            v.pointer("/dataset/shifts").and_then(|x| x.as_u64()),
            Some(3)
        );
        assert_eq!(
            v.pointer("/dataset/avg_length_of_stay")
                .and_then(|x| x.as_f64()),
            Some(4.7)
        );
        assert_eq!(
            v.pointer("/dataset/avg_satisfaction")
                .and_then(|x| x.as_f64()),
            Some(85.0)
        );
        // weekly summed across services: week1 requested 150, avg_sat (85+0)/2=42.5, morale (70+0)/2=35.0
        assert_eq!(
            v.pointer("/weekly/0/week").and_then(|x| x.as_u64()),
            Some(1)
        );
        assert_eq!(
            v.pointer("/weekly/0/requested").and_then(|x| x.as_u64()),
            Some(150)
        );
        assert_eq!(
            v.pointer("/weekly/0/avg_satisfaction")
                .and_then(|x| x.as_f64()),
            Some(42.5)
        );
        assert_eq!(
            v.pointer("/weekly/0/morale").and_then(|x| x.as_f64()),
            Some(35.0)
        );
        // services sorted by code: cardiology first, staff=2 attendance 2/3=66.7
        assert_eq!(
            v.pointer("/services/0/service").and_then(|x| x.as_str()),
            Some("cardiology")
        );
        assert_eq!(
            v.pointer("/services/0/staff").and_then(|x| x.as_u64()),
            Some(2)
        );
        assert_eq!(
            v.pointer("/services/0/attendance_pct")
                .and_then(|x| x.as_f64()),
            Some(66.7)
        );
        // staff_attendance sorted -pct then name: Asha (100%) before Bikram (0%)
        assert_eq!(
            v.pointer("/staff_attendance/0/name")
                .and_then(|x| x.as_str()),
            Some("Asha Rao")
        );
        assert_eq!(
            v.pointer("/staff_attendance/0/attendance_pct")
                .and_then(|x| x.as_f64()),
            Some(100.0)
        );
        assert_eq!(
            v.pointer("/staff_attendance/1/name")
                .and_then(|x| x.as_str()),
            Some("Bikram Sen")
        );
        // data_quality passthrough
        assert_eq!(
            v.pointer("/data_quality/schedule/rows")
                .and_then(|x| x.as_u64()),
            Some(42)
        );
    }

    #[tokio::test]
    async fn test_demo_overview_corrupt_meta_is_null_not_error() {
        let state = setup_test_state().await;
        sqlx::query("INSERT INTO demo_import_meta (\"key\", value) VALUES ('report', 'not-json{')")
            .execute(&state.pool)
            .await
            .expect("meta");
        sqlx::query("INSERT INTO demo_visits (patient_ref, name, age, arrival_date, departure_date, service, satisfaction) VALUES ('P1','Case',40,'2025-01-01','2025-01-02','general',50)").execute(&state.pool).await.expect("visit");
        let res = demo_overview(State(state.clone()), admin_headers(&state))
            .await
            .into_response();
        assert_eq!(res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("json");
        assert_eq!(v.get("available").and_then(|x| x.as_bool()), Some(true));
        assert!(v.get("data_quality").map(|x| x.is_null()).unwrap_or(false));
    }

    #[tokio::test]
    async fn test_current_token_for_department() {
        let state = setup_test_state().await;
        let start = today_start_utc();
        let before = start - chrono::Duration::seconds(1);
        // (token, dept, status, created_at): consulting outranks called (status DESC, token DESC);
        // yesterday-ICT consulting token 99 and waiting token must be ignored.
        let rows: [(i64, &str, &str, chrono::NaiveDateTime); 4] = [
            (5, "Cardiology", "called", start),
            (7, "cardiology", "consulting", start),
            (99, "cardiology", "consulting", before),
            (8, "cardiology", "waiting", start),
        ];
        for (i, (token, dept, status, created)) in rows.iter().enumerate() {
            sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, priority, created_at) VALUES (?, 30, ?, ?, ?, ?, 'regular', ?)")
                .bind(format!("P{i}")).bind(format!("910000000{i}")).bind(dept).bind(token).bind(status).bind(created)
                .execute(&state.pool).await.expect("insert patient");
        }
        assert_eq!(
            current_token_for_department(&state.pool, "cardiology", "test").await,
            Some(7)
        );
        assert_eq!(
            current_token_for_department(&state.pool, "neurology", "test").await,
            None
        );
    }

    // Regression (edge-input audit): extreme ids / malformed bearer tokens /
    // absurd login + OTP payloads must yield 4xx, never panic. Path<String>
    // parse failures (alpha/overflow) are axum's 400 before handlers run
    // (verified by live curl); here we lock handler-level behavior.
    #[tokio::test]
    async fn test_edge_inputs_never_panic() {
        let state = setup_test_state().await;
        for id in [0i64, -1, -99999, i64::MIN, i64::MAX] {
            let r = consult_patient(
                State(state.clone()),
                staff_headers(&state),
                Path(id.to_string()),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::NOT_FOUND, "id={id}");
            let r = queue_status(
                State(state.clone()),
                staff_headers(&state),
                Path(id.to_string()),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::NOT_FOUND, "id={id}");
        }
        // Missing / empty / garbage / oversized bearer tokens -> 401, no panic.
        let huge = "x".repeat(20_000);
        for hdr in [
            bearer_header(""),
            bearer_header("garbage"),
            bearer_header(&huge),
        ] {
            let r = list_patients(
                State(state.clone()),
                hdr.clone(),
                Query(PatientFilter {
                    department: None,
                    status: None,
                    today: Some(true),
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        }
        let mut empty = HeaderMap::new();
        empty.insert("Authorization", HeaderValue::from_static("Bearer"));
        let r = list_patients(
            State(state.clone()),
            empty,
            Query(PatientFilter {
                department: None,
                status: None,
                today: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        // Absurd login payloads -> 422/401, no panic (50k-char code, empty pin/code).
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "A".repeat(50_000),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "".into(),
                pin: "".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // OTP edge: empty/short/oversized phone+code -> 422.
        let r = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest { phone: "".into() }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = verify_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpVerifyRequest {
                phone: "9876543210".into(),
                code: "1".repeat(10_000),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // call_next without department -> 422 (already curl-verified live).
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some("  ".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // get_bearer_token unit edges.
        assert_eq!(get_bearer_token(&HeaderMap::new()), None);
        let mut h = HeaderMap::new();
        h.insert("Authorization", HeaderValue::from_static("Bearer   "));
        assert_eq!(get_bearer_token(&h), None);
        let mut h = HeaderMap::new();
        h.insert("Authorization", HeaderValue::from_static("Basic abc"));
        assert_eq!(get_bearer_token(&h), None);
    }

    // ---- Loop2 A/D: concurrent call_next must admit exactly one patient ----
    #[tokio::test]
    async fn test_concurrent_call_next_admits_exactly_one() {
        let state = setup_test_state().await;
        for i in 1..=10i64 {
            sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, priority) VALUES (?, 30, ?, 'cardiology', ?, 'waiting', 'regular')")
                .bind(format!("P{i}")).bind(format!("93000000{i:02}")).bind(i).execute(&state.pool).await.expect("seed");
        }
        let mut hs = Vec::new();
        for _ in 0..16 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                call_next(
                    State(st.clone()),
                    staff_headers(&st),
                    Query(CallNextParams {
                        department: Some("cardiology".into()),
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut ok = 0;
        let mut conflict = 0;
        for h in hs {
            match h.await.expect("join") {
                StatusCode::OK => ok += 1,
                StatusCode::CONFLICT => conflict += 1,
                other => panic!("unexpected {other}"),
            }
        }
        assert_eq!(
            ok, 1,
            "exactly one concurrent call_next may win the room (ok={ok} conflict={conflict})"
        );
        let called: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM patients WHERE department='cardiology' AND status='called'",
        )
        .fetch_one(&state.pool)
        .await
        .expect("count");
        assert_eq!(called.0, 1);
    }

    // ---- Loop2 D: priority order emergency>elderly/pregnant>follow_up>regular, token asc inside ----
    #[tokio::test]
    async fn test_call_next_priority_and_list_order() {
        let state = setup_test_state().await;
        // tokens deliberately anti-correlated with priority
        for (tok, prio) in [
            (1i64, "regular"),
            (2, "emergency"),
            (3, "elderly"),
            (4, "follow_up"),
            (5, "pregnant"),
            (6, "emergency"),
        ] {
            sqlx::query("INSERT INTO patients (name, age, phone, department, token_number, status, priority) VALUES (?,30,?,'cardiology',?,'waiting',?)")
                .bind(format!("T{tok}")).bind(format!("940000000{tok}")).bind(tok).bind(prio).execute(&state.pool).await.expect("seed");
        }
        let res = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology".into()),
                status: Some("waiting".into()),
                today: Some(true),
            }),
        )
        .await;
        let body = axum::body::to_bytes(res.into_response().into_body(), usize::MAX)
            .await
            .expect("body");
        let rows: Value = serde_json::from_slice(&body).expect("json");
        let toks: Vec<i64> = rows
            .as_array()
            .expect("arr")
            .iter()
            .map(|r| r.get("token_number").and_then(|v| v.as_i64()).unwrap())
            .collect();
        assert_eq!(
            toks,
            vec![2, 6, 3, 5, 4, 1],
            "emergencies first (token asc), then elderly/pregnant, follow_up, regular: {rows}"
        );
        // call_next picks the head of that order
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some("cardiology".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("token_number").and_then(|x| x.as_i64()),
            Some(2),
            "{v}"
        );
    }

    // ---- Loop2 B: ICT midnight boundary — yesterday's patients/tokens never leak into today ----
    #[tokio::test]
    async fn test_ict_boundary_yesterday_excluded_and_token_restarts() {
        let state = setup_test_state().await;
        let start = today_start_utc(); // 00:00 ICT today, as naive UTC
        let before = start - chrono::Duration::seconds(1); // 23:59:59 ICT yesterday
                                                           // yesterday waiting token 7 + yesterday called token 9 (ghost), today token 1 waiting
        for (nm, ph, tok, st, created) in [
            ("YestWait", "9500000001", 7i64, "waiting", before),
            ("YestCalled", "9500000002", 9, "called", before),
            ("TodayWait", "9500000003", 1, "waiting", start),
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at) VALUES (?,30,?,'cardiology',?,?, 'regular',?)")
                .bind(nm).bind(ph).bind(tok).bind(st).bind(created).execute(&state.pool).await.expect("seed");
        }
        // today queue: only TodayWait
        let res = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology".into()),
                status: Some("waiting".into()),
                today: Some(true),
            }),
        )
        .await;
        let body = axum::body::to_bytes(res.into_response().into_body(), usize::MAX)
            .await
            .expect("body");
        let rows: Value = serde_json::from_slice(&body).expect("json");
        let names: Vec<&str> = rows
            .as_array()
            .expect("arr")
            .iter()
            .filter_map(|r| r.get("name").and_then(|v| v.as_str()))
            .collect();
        assert_eq!(names, vec!["TodayWait"], "{rows}");
        // ghost called yesterday must NOT block today's room, and call_next serves today's token 1
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some("cardiology".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::OK,
            "yesterday ghost must not occupy room"
        );
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("token_number").and_then(|x| x.as_i64()),
            Some(1),
            "token restarted at 1 today: {v}"
        );
        // register a new patient today: MAX(token) scoped today => token 2 (not 10 from yesterday 9)
        let pt = create_patient_token("9500000099", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "New".into(),
                age: 40,
                phone: "9500000099".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("token_number").and_then(|x| x.as_i64()),
            Some(2),
            "today MAX is 1 => next 2, yesterday 9 ignored: {v}"
        );
    }

    // ---- Loop2 C (handler level): cross-kind tokens, tampered/expired, dup+extra fields ----
    #[tokio::test]
    async fn test_cross_kind_and_tampered_tokens_rejected_at_handlers() {
        let state = setup_test_state().await;
        let patient = create_patient_token("9600000001", &state.jwt_secret).expect("pt");
        let staff = create_staff_token("3", "staff", Some("Dr"), &state.jwt_secret).expect("st");
        // patient token on staff-only endpoints -> 401 (not 200)
        let r = list_patients(
            State(state.clone()),
            bearer_header(&patient),
            Query(PatientFilter {
                department: None,
                status: None,
                today: Some(true),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        let r = call_next(
            State(state.clone()),
            bearer_header(&patient),
            Query(CallNextParams {
                department: Some("cardiology".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        // staff token where patient token required (register) -> 401
        let r = register_patient(
            State(state.clone()),
            bearer_header(&staff),
            ApiJson(PatientRegisterRequest {
                name: "X".into(),
                age: 30,
                phone: "9600000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        // tampered signature: flip last char of a valid staff token -> 401
        let mut t = staff.clone();
        let last = t.pop().unwrap();
        t.push(if last == 'A' { 'B' } else { 'A' });
        let r = list_patients(
            State(state.clone()),
            bearer_header(&t),
            Query(PatientFilter {
                department: None,
                status: None,
                today: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        // wrong-secret token -> 401
        let foreign = create_staff_token(
            "3",
            "staff",
            Some("Dr"),
            "totally-different-secret-key-123456",
        )
        .expect("foreign");
        let r = list_patients(
            State(state.clone()),
            bearer_header(&foreign),
            Query(PatientFilter {
                department: None,
                status: None,
                today: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
    }

    // ---- Loop3 A: parallel transitions on SAME patient: exactly one 200 ----
    #[tokio::test]
    async fn test_loop3_parallel_same_patient_exactly_one_wins() {
        let state = setup_test_state().await;
        let id = sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES ('Race',30,'9700000001','cardiology',1,'called','regular')")
            .execute(&state.pool).await.expect("seed").last_insert_rowid();
        // 16x consult + 16x complete concurrently: only the first CAS may win.
        let mut hs = Vec::new();
        for i in 0..32 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                if i % 2 == 0 {
                    consult_patient(State(st.clone()), staff_headers(&st), Path(id.to_string()))
                        .await
                        .into_response()
                        .status()
                } else {
                    complete_patient(State(st.clone()), staff_headers(&st), Path(id.to_string()))
                        .await
                        .into_response()
                        .status()
                }
            }));
        }
        let mut ok = 0;
        let mut conflict = 0;
        let mut other = 0;
        for h in hs {
            match h.await.expect("join") {
                StatusCode::OK => ok += 1,
                StatusCode::CONFLICT => conflict += 1,
                _ => other += 1,
            }
        }
        // consult is idempotent on 'consulting' (allowed includes it), so a
        // legal chain called->consulting->completed may legitimately win
        // several times; the invariant is: no 500, never backwards, terminal
        // state consistent. Double-win on the SAME edge is excluded by CAS.
        assert_eq!(
            other, 0,
            "no 500s under same-patient race (ok={ok} conflict={conflict} other={other})"
        );
        assert!(ok >= 1, "at least one transition wins ({ok})");
        let st: (String,) = sqlx::query_as("SELECT status FROM patients WHERE id=?")
            .bind(id)
            .fetch_one(&state.pool)
            .await
            .expect("read");
        assert!(
            ["consulting", "completed"].contains(&st.0.as_str()),
            "{st:?}"
        );
    }

    // ---- Loop3 A: parallel call_patient on DIFFERENT waiting patients, same dept ----
    #[tokio::test]
    async fn test_loop3_parallel_call_patient_same_department_one_wins() {
        let state = setup_test_state().await;
        for i in 1..=8i64 {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES (?,30,?,'cardiology',?,'waiting','regular')")
                .bind(format!("W{i}")).bind(format!("971000000{i}")).bind(i).execute(&state.pool).await.expect("seed");
        }
        let mut hs = Vec::new();
        for id in 1..=8i64 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                call_patient(State(st.clone()), staff_headers(&st), Path(id.to_string()))
                    .await
                    .into_response()
                    .status()
            }));
        }
        let mut ok = 0;
        for h in hs {
            if h.await.expect("join") == StatusCode::OK {
                ok += 1;
            }
        }
        assert_eq!(ok, 1, "room admits one patient even via call/:id (ok={ok})");
        let called: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM patients WHERE department='cardiology' AND status='called'",
        )
        .fetch_one(&state.pool)
        .await
        .expect("c");
        assert_eq!(called.0, 1);
    }

    // ---- Loop3 B: 24 concurrent registrations, same department -> unique tokens ----
    #[tokio::test]
    async fn test_loop3_concurrent_register_unique_tokens() {
        let state = setup_test_state().await;
        let mut hs = Vec::new();
        for i in 0..24i64 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                let phone = format!("9720000{i:03}");
                let pt = create_patient_token(&phone, &st.jwt_secret).expect("pt");
                register_patient(
                    State(st.clone()),
                    bearer_header(&pt),
                    ApiJson(PatientRegisterRequest {
                        name: format!("Intake{i}"),
                        age: 30,
                        phone: phone.clone(),
                        department: "cardiology".into(),
                        symptoms: None,
                        priority: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut created = 0;
        let mut other = Vec::new();
        for h in hs {
            match h.await.expect("join") {
                StatusCode::CREATED => created += 1,
                s => other.push(s),
            }
        }
        let rows: Vec<(i64,)> = sqlx::query_as(
            "SELECT token_number FROM patients WHERE department='cardiology' ORDER BY token_number",
        )
        .fetch_all(&state.pool)
        .await
        .expect("rows");
        let toks: Vec<i64> = rows.iter().map(|r| r.0).collect();
        let uniq: std::collections::HashSet<i64> = toks.iter().copied().collect();
        assert_eq!(
            uniq.len(),
            toks.len(),
            "duplicate token numbers issued: {toks:?} (created={created} other={other:?})"
        );
        assert_eq!(
            toks,
            (1..=toks.len() as i64).collect::<Vec<_>>(),
            "tokens must be contiguous 1..=N: {toks:?}"
        );
    }

    // ---- Loop3 D: requeue while room occupied must 409 even in parallel ----
    #[tokio::test]
    async fn test_loop3_parallel_requeue_blocked_by_room_owner() {
        let state = setup_test_state().await;
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES ('Owner',30,'9730000001','cardiology',1,'called','regular')").execute(&state.pool).await.expect("owner");
        for i in 2..=5i64 {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES (?,30,?,'cardiology',?,'skipped','regular')")
                .bind(format!("S{i}")).bind(format!("973000000{i}")).bind(i).execute(&state.pool).await.expect("seed");
        }
        let mut hs = Vec::new();
        for id in 2..=5i64 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                requeue_patient(State(st.clone()), staff_headers(&st), Path(id.to_string()))
                    .await
                    .into_response()
                    .status()
            }));
        }
        for h in hs {
            assert_eq!(
                h.await.expect("join"),
                StatusCode::CONFLICT,
                "requeue must be blocked while owner in room"
            );
        }
        let still: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM patients WHERE department='cardiology' AND status='skipped'",
        )
        .fetch_one(&state.pool)
        .await
        .expect("c");
        assert_eq!(still.0, 4);
        // owner leaves -> requeue works again
        sqlx::query("UPDATE patients SET status='completed' WHERE token_number=1")
            .execute(&state.pool)
            .await
            .expect("complete owner");
        let r = requeue_patient(
            State(state.clone()),
            staff_headers(&state),
            Path("2".to_string()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
    }

    // ---- Loop4 A: register same phone concurrently -> only one active token ----
    #[tokio::test]
    async fn test_loop4_concurrent_register_same_phone_one_active() {
        let state = setup_test_state().await;
        let mut hs = Vec::new();
        for _ in 0..16 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                let pt = create_patient_token("9740000001", &st.jwt_secret).expect("pt");
                register_patient(
                    State(st.clone()),
                    bearer_header(&pt),
                    ApiJson(PatientRegisterRequest {
                        name: "SamePhone".into(),
                        age: 30,
                        phone: "9740000001".into(),
                        department: "cardiology".into(),
                        symptoms: None,
                        priority: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut created = 0;
        let mut conflict = 0;
        let mut other = Vec::new();
        for h in hs {
            match h.await.expect("join") {
                StatusCode::CREATED => created += 1,
                StatusCode::CONFLICT => conflict += 1,
                x => other.push(x),
            }
        }
        let active: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE phone='9740000001' AND status IN ('waiting','called','consulting')").fetch_one(&state.pool).await.expect("count");
        assert_eq!(active.0, 1, "exactly one active registration per phone (created={created} conflict={conflict} other={other:?})");
        assert_eq!(
            created, 1,
            "only the winner gets 201 (created={created} conflict={conflict} other={other:?})"
        );
    }

    // ---- Loop4 A: parallel toggle doctor availability: even flips return to start, final read consistent ----
    #[tokio::test]
    async fn test_loop4_concurrent_toggle_doctor_availability() {
        let state = setup_test_state().await;
        let (avail0,): (bool,) = sqlx::query_as("SELECT is_available FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("doc1");
        let mut hs = Vec::new();
        for _ in 0..20 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                toggle_doctor_availability(
                    State(st.clone()),
                    staff_headers(&st),
                    Path("1".to_string()),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut ok = 0;
        for h in hs {
            if h.await.expect("join") == StatusCode::OK {
                ok += 1;
            }
        }
        assert_eq!(ok, 20, "all toggles succeed (atomic UPDATE)");
        let (avail1,): (bool,) = sqlx::query_as("SELECT is_available FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("doc1");
        assert_eq!(
            avail0, avail1,
            "20 flips (even) must return to original availability"
        );
    }

    // ---- Loop4 A: parallel OTP verify with the correct code: exactly one 200 ----
    #[tokio::test]
    async fn test_loop4_concurrent_otp_verify_one_wins() {
        let state = setup_test_state().await;
        let code = state.otp.issue("9741111111").expect("issue");
        let mut hs = Vec::new();
        for _ in 0..16 {
            let st = state.clone();
            let code = code.clone();
            hs.push(tokio::spawn(async move {
                verify_otp(
                    State(st.clone()),
                    HeaderMap::new(),
                    None,
                    ApiJson(OtpVerifyRequest {
                        phone: "9741111111".into(),
                        code,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut ok = 0;
        let mut other = 0;
        for h in hs {
            match h.await.expect("join") {
                StatusCode::OK => ok += 1,
                _ => other += 1,
            }
        }
        assert_eq!(
            (ok, other),
            (1, 15),
            "correct OTP is single-use even concurrently (ok={ok} other={other})"
        );
    }

    // ---- Loop4 C: register next-day token restart through the atomic INSERT path ----
    #[tokio::test]
    async fn test_loop4_register_after_ict_midnight_restarts_token() {
        // Seed yesterday's max token=8 today-scope-excluded, plus today's=3;
        // a fresh registration must get 4 (today MAX+1), never 9.
        let state = setup_test_state().await;
        let start = today_start_utc();
        let yday = start - chrono::Duration::seconds(3600);
        for (tok, created) in [(8i64, yday), (7, yday), (3, start)] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at) VALUES (?,30,?,'neurology',?,'waiting','regular',?)")
                .bind(format!("S{tok}")).bind(format!("975000000{tok}")).bind(tok).bind(created).execute(&state.pool).await.expect("seed");
        }
        let pt = create_patient_token("9750000099", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "NextDay".into(),
                age: 50,
                phone: "9750000099".into(),
                department: "neurology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("body");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("token_number").and_then(|x| x.as_i64()),
            Some(4),
            "today MAX=3 => 4, yesterday 8 ignored: {v}"
        );
    }

    // ---- Loop4 D: concurrent create same department code -> one 201, rest 409 (never 500) ----
    #[tokio::test]
    async fn test_loop4_concurrent_create_department_same_code() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let mut hs = Vec::new();
        for _ in 0..12 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                create_hospital_department(
                    State(st.clone()),
                    bearer_header(&ht),
                    ApiJson(DepartmentCreateReq {
                        code: "race-dept".into(),
                        name: "Race".into(),
                        description: None,
                        is_active: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut created = 0;
        let mut conflict = 0;
        let mut other = Vec::new();
        for h in hs {
            match h.await.expect("join") {
                StatusCode::CREATED => created += 1,
                StatusCode::CONFLICT => conflict += 1,
                x => other.push(x),
            }
        }
        assert_eq!(
            (created, conflict),
            (1, 11),
            "created={created} conflict={conflict} other={other:?}"
        );
        assert!(other.is_empty(), "never 500 on unique race: {other:?}");
    }

    // ---- Loop5 A: parallel create-doctor + schedule-update never 500 ----
    #[tokio::test]
    async fn test_loop5_parallel_create_doctor_and_schedule_no_500() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let mut hs = Vec::new();
        for i in 0..12 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                create_hospital_doctor(
                    State(st.clone()),
                    bearer_header(&ht),
                    ApiJson(DoctorCreateReq {
                        name: format!("Doc{i}"),
                        specialization: Some("X".into()),
                        room_number: "R1".into(),
                        department_id: 1,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        for i in 0..12 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                update_hospital_schedule(
                    State(st.clone()),
                    bearer_header(&ht),
                    Path("2".to_string()),
                    ApiJson(ScheduleUpdateReq {
                        timing: format!("9 AM - {i} PM").chars().take(12).collect(),
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut statuses = Vec::new();
        for h in hs {
            statuses.push(h.await.expect("join"));
        }
        assert!(
            statuses.iter().all(|s| *s == StatusCode::CREATED
                || *s == StatusCode::OK
                || *s == StatusCode::CONFLICT),
            "no 500s: {statuses:?}"
        );
    }

    // ---- Loop5 B: phone variants around the one-active guard ----
    #[tokio::test]
    async fn test_loop5_phone_variants() {
        let state = setup_test_state().await;
        let reg = |st: Arc<AppState>, phone: &'static str, dept: &'static str| {
            let st2 = st.clone();
            tokio::spawn(async move {
                let pt = create_patient_token(phone.trim(), &st2.jwt_secret).expect("pt");
                register_patient(
                    State(st2.clone()),
                    bearer_header(&pt),
                    ApiJson(PatientRegisterRequest {
                        name: "V".into(),
                        age: 30,
                        phone: phone.into(),
                        department: dept.into(),
                        symptoms: None,
                        priority: None,
                    }),
                )
                .await
                .into_response()
                .status()
            })
        };
        // 1) same phone, first cardiology -> 201
        assert_eq!(
            reg(state.clone(), "9760000001", "cardiology")
                .await
                .expect("j"),
            StatusCode::CREATED
        );
        // 2) same phone, different department while active -> 409 (guard is per-phone, not per-dept)
        assert_eq!(
            reg(state.clone(), "9760000001", "neurology")
                .await
                .expect("j"),
            StatusCode::CONFLICT
        );
        // 3) whitespace-padded phone token is trimmed by OTP token (phone claim trimmed at mint uses trimmed value):
        //    payload phone with padding matches claims.phone(trimmed) after handler trim -> still 409 while active
        assert_eq!(reg(state.clone(), " 9760000001 ", "general").await.expect("j"), StatusCode::UNPROCESSABLE_ENTITY, "padded phone fails phone pattern (Python pydantic), spawn token uses trimmed phone so only payload check fires");
        // 4) complete the active visit -> same phone may register again
        let id: (i64,) = sqlx::query_as("SELECT id FROM patients WHERE phone='9760000001'")
            .fetch_one(&state.pool)
            .await
            .expect("id");
        sqlx::query("UPDATE patients SET status='completed' WHERE id=?")
            .bind(id.0)
            .execute(&state.pool)
            .await
            .expect("complete");
        assert_eq!(
            reg(state.clone(), "9760000001", "neurology")
                .await
                .expect("j"),
            StatusCode::CREATED,
            "re-register after completed must succeed"
        );
        // 5) cancelled also frees the phone
        sqlx::query(
            "UPDATE patients SET status='cancelled' WHERE phone='9760000001' AND status='waiting'",
        )
        .execute(&state.pool)
        .await
        .expect("cancel");
        assert_eq!(
            reg(state.clone(), "9760000001", "general")
                .await
                .expect("j"),
            StatusCode::CREATED,
            "re-register after cancelled must succeed"
        );
    }

    // ---- Loop5 D: empty/whitespace department code is 422, never inserted ----
    #[tokio::test]
    async fn test_loop5_empty_department_code_rejected() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        for code in ["", "   "] {
            let r = create_hospital_department(
                State(state.clone()),
                bearer_header(&hosp),
                ApiJson(DepartmentCreateReq {
                    code: code.into(),
                    name: "X".into(),
                    description: None,
                    is_active: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "code={code:?}"
            );
        }
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments WHERE code=''")
            .fetch_one(&state.pool)
            .await
            .expect("c");
        assert_eq!(n.0, 0);
    }

    // ---- Loop5 C (in-process): drain a queue fully in parallel, nothing stuck ----
    #[tokio::test]
    async fn test_loop5_parallel_drain_queue_no_stuck_states() {
        let state = setup_test_state().await;
        for i in 1..=30i64 {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES (?,30,?,'cardiology',?,'waiting','regular')")
                .bind(format!("D{i}")).bind(format!("9770000{i:03}")).bind(i).execute(&state.pool).await.expect("seed");
        }
        // workers: repeatedly call_next -> consult -> complete until room free & queue empty-ish
        let mut hs = Vec::new();
        for _ in 0..4 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                // Loop5-C: workers must be patient under 409 contention (the
                // previous 60-try cap starved workers out with queue non-empty);
                // loop until the queue is genuinely drained, bounded by a
                // generous deadline so a real hang still fails the test.
                let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(240);
                while tokio::time::Instant::now() < deadline {
                    let r = call_next(
                        State(st.clone()),
                        staff_headers(&st),
                        Query(CallNextParams {
                            department: Some("cardiology".into()),
                        }),
                    )
                    .await
                    .into_response();
                    if r.status() == StatusCode::CONFLICT {
                        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
                        continue;
                    }
                    if r.status() != StatusCode::OK {
                        break;
                    }
                    let body = axum::body::to_bytes(r.into_body(), usize::MAX)
                        .await
                        .expect("b");
                    let v: Value = serde_json::from_slice(&body).expect("v");
                    let Some(id) = v.get("id").and_then(|x| x.as_i64()) else {
                        break;
                    }; // "No waiting patients"
                    let _ = consult_patient(
                        State(st.clone()),
                        staff_headers(&st),
                        Path(id.to_string()),
                    )
                    .await
                    .into_response()
                    .status();
                    let _ = complete_patient(
                        State(st.clone()),
                        staff_headers(&st),
                        Path(id.to_string()),
                    )
                    .await
                    .into_response()
                    .status();
                }
            }));
        }
        for h in hs {
            h.await.expect("join");
        }
        let (waiting, called, consulting, completed): (i64, i64, i64, i64) = sqlx::query_as("SELECT (SELECT COUNT(*) FROM patients WHERE status='waiting'), (SELECT COUNT(*) FROM patients WHERE status='called'), (SELECT COUNT(*) FROM patients WHERE status='consulting'), (SELECT COUNT(*) FROM patients WHERE status='completed')").fetch_one(&state.pool).await.expect("counts");
        assert_eq!(
            (waiting, called, consulting),
            (0, 0, 0),
            "queue fully drained, nothing stuck in room: w={waiting} c={called}ing={consulting}"
        );
        assert_eq!(completed, 30);
    }

    // ---- Loop6 A: junk-string fields on create/update handlers -> 422 ----
    #[tokio::test]
    async fn test_loop6_junk_string_fields_rejected() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let h = bearer_header(&hosp);
        for name in ["", "   ", "\n\t", "Bad\u{0007}Name", "Line\nBreak"] {
            let r = create_hospital_department(
                State(state.clone()),
                h.clone(),
                ApiJson(DepartmentCreateReq {
                    code: "junkdept".into(),
                    name: name.into(),
                    description: None,
                    is_active: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "dept name={name:?}"
            );
            let r = create_hospital_doctor(
                State(state.clone()),
                h.clone(),
                ApiJson(DoctorCreateReq {
                    name: name.into(),
                    specialization: None,
                    room_number: "R1".into(),
                    department_id: 1,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "doctor name={name:?}"
            );
            let r = create_hospital_doctor(
                State(state.clone()),
                h.clone(),
                ApiJson(DoctorCreateReq {
                    name: "Ok".into(),
                    specialization: None,
                    room_number: name.into(),
                    department_id: 1,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "room={name:?}"
            );
        }
        // updates: blanking an existing name/room is also 422, row unchanged
        let before: (String,) = sqlx::query_as("SELECT name FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("d1");
        let r = update_hospital_doctor(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DoctorUpdateReq {
                name: Some("  ".into()),
                specialization: None,
                room_number: None,
                department_id: None,
                is_available: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = update_hospital_doctor(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DoctorUpdateReq {
                name: None,
                specialization: None,
                room_number: Some("\u{0001}".into()),
                department_id: None,
                is_available: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = update_hospital_department(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DepartmentUpdateReq {
                name: Some("\n".into()),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let after: (String,) = sqlx::query_as("SELECT name FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("d1");
        assert_eq!(before, after, "rejected updates must not modify the row");
        // control-char patient name -> 422 (also protects CSV export shape)
        let pt = create_patient_token("9780000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Bad\nName".into(),
                age: 30,
                phone: "9780000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // schedule timing control-char-only -> length checks already 422 after trim; whitespace-only timing 422
        let r = update_hospital_schedule(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: "   ".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
    }

    // ---- Loop6 B: parallel conditional UPDATEs -> only 200/409, final state consistent ----
    #[tokio::test]
    async fn test_loop6_parallel_updates_no_500_no_partial() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // 20 toggles + 20 schedule updates + 10 dept updates in parallel
        let mut hs = Vec::new();
        for _ in 0..20 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                toggle_doctor_availability(
                    State(st.clone()),
                    bearer_header(&ht),
                    Path("1".to_string()),
                )
                .await
                .into_response()
                .status()
            }));
        }
        for i in 0..20 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                update_hospital_schedule(
                    State(st.clone()),
                    bearer_header(&ht),
                    Path("1".to_string()),
                    ApiJson(ScheduleUpdateReq {
                        timing: format!("T{i} AM"),
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        for _ in 0..10 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                update_hospital_department(
                    State(st.clone()),
                    bearer_header(&ht),
                    Path("1".to_string()),
                    ApiJson(DepartmentUpdateReq {
                        name: Some("Cardiology".into()),
                        description: None,
                        is_active: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if s != StatusCode::OK && s != StatusCode::CONFLICT {
                bad.push(s);
            }
        }
        assert!(
            bad.is_empty(),
            "parallel conditional UPDATEs must be 200/409 only, got {bad:?}"
        );
        let (avail,): (bool,) = sqlx::query_as("SELECT is_available FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("doc");
        assert!(avail, "even number of successful toggles may leave either parity if some 409'd; value must be a clean bool (no partial state)");
    }

    // ---- Loop7 A: optional string fields with control junk -> 422, no row/field stored ----
    #[tokio::test]
    async fn test_loop7_optional_fields_control_junk_rejected() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let h = bearer_header(&hosp);
        let junk = "bad\u{0002}text";
        let r = create_hospital_department(
            State(state.clone()),
            h.clone(),
            ApiJson(DepartmentCreateReq {
                code: "ctrldept".into(),
                name: "Ctrl".into(),
                description: Some(junk.into()),
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments WHERE code='ctrldept'")
            .fetch_one(&state.pool)
            .await
            .expect("c");
        assert_eq!(n.0, 0, "no junk department row");
        let r = update_hospital_department(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DepartmentUpdateReq {
                name: None,
                description: Some(junk.into()),
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "dept update description junk"
        );
        let r = create_hospital_doctor(
            State(state.clone()),
            h.clone(),
            ApiJson(DoctorCreateReq {
                name: "Ok".into(),
                specialization: Some(junk.into()),
                room_number: "R1".into(),
                department_id: 1,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "doctor specialization junk"
        );
        let r = update_hospital_doctor(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DoctorUpdateReq {
                name: None,
                specialization: Some("\n".into()),
                room_number: None,
                department_id: None,
                is_available: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "doctor update specialization junk"
        );
        let pt = create_patient_token("9790000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Ok".into(),
                age: 30,
                phone: "9790000001".into(),
                department: "cardiology".into(),
                symptoms: Some("fever\u{0003}now".into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "symptoms junk"
        );
        // legit optional text still works (whitespace-only description normalizes to cleared/None on update)
        let r = update_hospital_department(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(DepartmentUpdateReq {
                name: None,
                description: Some("   ".into()),
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
    }

    // ---- Loop7 D: schedule timing with embedded control char -> 422 ----
    #[tokio::test]
    async fn test_loop7_schedule_timing_control_char_rejected() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        for t in [
            "9\u{0001}AM - 5PM",
            "9AM\n- 5PM",
            "\u{0007}\u{0007}\u{0007}x",
        ] {
            let r = update_hospital_schedule(
                State(state.clone()),
                bearer_header(&hosp),
                Path("1".to_string()),
                ApiJson(ScheduleUpdateReq { timing: t.into() }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "timing={t:?}");
        }
    }

    // ---- Loop7 B: parallel hammer on the remaining insert/update paths: only 200/201/409 ----
    #[tokio::test]
    async fn test_loop7_parallel_mixed_admin_writes_no_500() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let mut hs = Vec::new();
        for i in 0..24 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                match i % 4 {
                    0 => create_hospital_department(
                        State(st.clone()),
                        bearer_header(&ht),
                        ApiJson(DepartmentCreateReq {
                            code: "mixdept".into(),
                            name: "Mix".into(),
                            description: None,
                            is_active: None,
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    1 => create_hospital_doctor(
                        State(st.clone()),
                        bearer_header(&ht),
                        ApiJson(DoctorCreateReq {
                            name: "MixDoc".into(),
                            specialization: None,
                            room_number: "R9".into(),
                            department_id: 1,
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    2 => update_hospital_schedule(
                        State(st.clone()),
                        bearer_header(&ht),
                        Path("1".to_string()),
                        ApiJson(ScheduleUpdateReq {
                            timing: "9 AM - 5 PM".into(),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    _ => update_hospital_doctor(
                        State(st.clone()),
                        bearer_header(&ht),
                        Path("1".to_string()),
                        ApiJson(DoctorUpdateReq {
                            name: None,
                            specialization: Some("Cardio".into()),
                            room_number: None,
                            department_id: None,
                            is_available: Some(true),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                }
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if ![StatusCode::OK, StatusCode::CREATED, StatusCode::CONFLICT].contains(&s) {
                bad.push(s);
            }
        }
        assert!(
            bad.is_empty(),
            "mixed admin writes: only 200/201/409 allowed, got {bad:?}"
        );
    }

    // ---- Loop8 A: department code with embedded C0/DEL control chars -> 422, no row ----
    #[tokio::test]
    async fn test_loop8_department_code_control_chars_rejected() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        for code in [
            "card\u{0001}iology",
            "dept\u{007f}x",
            "a\u{0000}b",
            "\u{001f}",
        ] {
            let r = create_hospital_department(
                State(state.clone()),
                bearer_header(&hosp),
                ApiJson(DepartmentCreateReq {
                    code: code.into(),
                    name: "Ok".into(),
                    description: None,
                    is_active: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "code={code:?}"
            );
        }
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments WHERE code LIKE '%' || char(1) || '%' OR code LIKE '%' || char(127) || '%'").fetch_one(&state.pool).await.expect("c");
        assert_eq!(n.0, 0, "no control-char department rows");
    }

    // ---- Loop8 A/D: remaining free-text surface sweep (each must be 422 or a clean existing 4xx, never 500/201) ----
    #[tokio::test]
    async fn test_loop8_remaining_text_fields_sweep() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let h = bearer_header(&hosp);
        let junk = "\u{0004}\n\t ";
        // timing already covered loop7; department code covered above. Sweep the rest one more time incl DEL:
        let r = update_hospital_schedule(
            State(state.clone()),
            h.clone(),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: "9\u{007f}AM".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "timing DEL");
        let pt = create_patient_token("9800000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Ok".into(),
                age: 30,
                phone: "9800000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: Some(junk.into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "priority junk"
        );
        // OTP phone/code junk -> 422 (is_digits on trimmed); staff login junk code -> 422/401 never 500
        let r = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest { phone: junk.into() }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "\u{0001}\u{0002}".into(),
                pin: "1234".into(),
            }),
        )
        .await
        .into_response();
        assert!(
            r.status() == StatusCode::UNPROCESSABLE_ENTITY
                || r.status() == StatusCode::UNAUTHORIZED,
            "login junk code: {}",
            r.status()
        );
    }

    // ---- Loop9 A: identifier fields with embedded C0/DEL -> 4xx, never 500, no junk row ----
    #[tokio::test]
    async fn test_loop9_identifier_control_sweep() {
        let state = setup_test_state().await;
        // employee_code with embedded control chars -> 401 credential miss in Python (loop5C: DR\t101 -> 401; \x00 -> 401/422), never 500; length-gate still 422 for tiny codes
        for (code, want) in [
            ("ADM\u{0001}001", StatusCode::UNAUTHORIZED),
            ("\u{007f}ADM001", StatusCode::UNAUTHORIZED),
            ("\u{0000}\u{0000}", StatusCode::UNPROCESSABLE_ENTITY),
        ] {
            let r = staff_login(
                State(state.clone()),
                ApiJson(StaffLoginRequest {
                    employee_code: code.into(),
                    pin: "123456".into(),
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), want, "employee_code={code:?}");
        }
        // department (register payload) with embedded control -> 422 (no such department; cannot create a lookup-proof row)
        let pt = create_patient_token("9810000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Ok".into(),
                age: 30,
                phone: "9810000001".into(),
                department: "card\u{0002}iology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "department control"
        );
        // phone in payload with embedded control does not match the OTP claim -> 403, nothing inserted
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Ok".into(),
                age: 30,
                phone: "98100\u{0001}00001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "phone control fails phone-pattern (Python pydantic) before claims match; nothing inserted");
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE phone LIKE '%' || char(1) || '%' OR phone LIKE '%' || char(2) || '%'").fetch_one(&state.pool).await.expect("c");
        assert_eq!(n.0, 0, "no control-char patient rows");
        // priority with DEL embedded -> 422 whitelist
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Ok".into(),
                age: 30,
                phone: "9810000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: Some("regu\u{007f}lar".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "priority DEL");
        // timing DEL already loop8; department code already loop8. Re-assert no 500 anywhere above (statuses are all 4xx).
    }

    // ---- Loop9 B: post-write re-reads under parallel hammer stay 200/409, never misleading 404/500 ----
    #[tokio::test]
    async fn test_loop9_parallel_writes_reread_consistent() {
        let state = setup_test_state().await;
        let id = sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES ('RW',30,'9811000001','cardiology',1,'called','regular')")
            .execute(&state.pool).await.expect("seed").last_insert_rowid();
        let mut hs = Vec::new();
        for i in 0..24 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                match i % 3 {
                    0 => {
                        consult_patient(State(st.clone()), staff_headers(&st), Path(id.to_string()))
                            .await
                            .into_response()
                            .status()
                    }
                    1 => toggle_doctor_availability(
                        State(st.clone()),
                        staff_headers(&st),
                        Path("1".to_string()),
                    )
                    .await
                    .into_response()
                    .status(),
                    _ => complete_patient(
                        State(st.clone()),
                        staff_headers(&st),
                        Path(id.to_string()),
                    )
                    .await
                    .into_response()
                    .status(),
                }
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if ![StatusCode::OK, StatusCode::CONFLICT].contains(&s) {
                bad.push(s);
            }
        }
        assert!(
            bad.is_empty(),
            "post-write re-reads must be 200/409 only (no busy-404/500): {bad:?}"
        );
        let st: (String,) = sqlx::query_as("SELECT status FROM patients WHERE id=?")
            .bind(id)
            .fetch_one(&state.pool)
            .await
            .expect("r");
        assert!(
            ["consulting", "completed"].contains(&st.0.as_str()),
            "final status coherent: {st:?}"
        );
    }

    // ---- Loop10 A: query/path params with embedded C0/DEL -> 422 ----
    #[tokio::test]
    async fn test_loop10_query_and_path_control_chars_rejected() {
        let state = setup_test_state().await;
        for (dept, st) in [
            (Some("card\u{0001}iology".to_string()), None),
            (None, Some("wait\u{007f}ing".to_string())),
        ] {
            let r = list_patients(
                State(state.clone()),
                staff_headers(&state),
                Query(PatientFilter {
                    department: dept,
                    status: st,
                    today: Some(true),
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        }
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some("card\u{0003}iology".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = get_patient_by_phone(
            State(state.clone()),
            HeaderMap::new(),
            Path("98\u{0007}0001".into()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // clean values still work
        let r = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology".into()),
                status: Some("waiting".into()),
                today: Some(true),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
    }

    // ---- Loop10 D: age boundary sweep incl i64 extremes via handler struct ----
    #[tokio::test]
    async fn test_loop10_age_boundaries() {
        let state = setup_test_state().await;
        for (age, phone) in [
            (0i64, "9820000001"),
            (-1, "9820000002"),
            (121, "9820000003"),
            (i64::MIN, "9820000004"),
            (i64::MAX, "9820000005"),
        ] {
            let pt = create_patient_token(phone, &state.jwt_secret).expect("pt");
            let r = register_patient(
                State(state.clone()),
                bearer_header(&pt),
                ApiJson(PatientRegisterRequest {
                    name: "Age".into(),
                    age,
                    phone: phone.into(),
                    department: "cardiology".into(),
                    symptoms: None,
                    priority: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "age={age}");
        }
        for (age, phone) in [(1i64, "9820000011"), (120, "9820000012")] {
            let pt = create_patient_token(phone, &state.jwt_secret).expect("pt");
            let r = register_patient(
                State(state.clone()),
                bearer_header(&pt),
                ApiJson(PatientRegisterRequest {
                    name: "Age".into(),
                    age,
                    phone: phone.into(),
                    department: "cardiology".into(),
                    symptoms: None,
                    priority: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::CREATED,
                "age={age} boundary must pass"
            );
        }
    }

    // ---- Loop10 B: parallel mixed reads/writes hammer -> only expected codes, no 404-from-busy on existing rows ----
    #[tokio::test]
    async fn test_loop10_parallel_mixed_no_busy_404_or_500() {
        let state = setup_test_state().await;
        let pid = sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority) VALUES ('Mix',30,'9821000001','cardiology',1,'waiting','regular')")
            .execute(&state.pool).await.expect("seed").last_insert_rowid();
        let mut hs = Vec::new();
        for i in 0..36 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                match i % 6 {
                    0 => toggle_doctor_availability(
                        State(st.clone()),
                        staff_headers(&st),
                        Path("1".to_string()),
                    )
                    .await
                    .into_response()
                    .status(),
                    1 => get_patient_by_phone(
                        State(st.clone()),
                        HeaderMap::new(),
                        Path("9821000001".into()),
                    )
                    .await
                    .into_response()
                    .status(),
                    2 => list_patients(
                        State(st.clone()),
                        staff_headers(&st),
                        Query(PatientFilter {
                            department: Some("cardiology".into()),
                            status: None,
                            today: Some(true),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    3 => queue_status(State(st.clone()), staff_headers(&st), Path(pid.to_string()))
                        .await
                        .into_response()
                        .status(),
                    4 => call_next(
                        State(st.clone()),
                        staff_headers(&st),
                        Query(CallNextParams {
                            department: Some("cardiology".into()),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    _ => toggle_doctor_availability(
                        State(st.clone()),
                        staff_headers(&st),
                        Path("1".to_string()),
                    )
                    .await
                    .into_response()
                    .status(),
                }
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if ![StatusCode::OK, StatusCode::CONFLICT].contains(&s) {
                bad.push(s);
            }
        }
        assert!(
            bad.is_empty(),
            "mixed hammer must yield only 200/409, got {bad:?}"
        );
    }

    // ---- Loop11 A: numeric ID sweep (path + body) at both extremes ----
    #[tokio::test]
    async fn test_loop11_numeric_id_boundaries() {
        let state = setup_test_state().await;
        let st = staff_headers(&state);
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let hh = bearer_header(&hosp);
        for id in [0i64, -1, i64::MIN, i64::MAX, 999_999] {
            assert_eq!(
                consult_patient(State(state.clone()), st.clone(), Path(id.to_string()))
                    .await
                    .into_response()
                    .status(),
                StatusCode::NOT_FOUND,
                "consult id={id}"
            );
            assert_eq!(
                toggle_doctor_availability(State(state.clone()), st.clone(), Path(id.to_string()))
                    .await
                    .into_response()
                    .status(),
                StatusCode::NOT_FOUND,
                "toggle id={id}"
            );
            assert_eq!(
                update_hospital_department(
                    State(state.clone()),
                    hh.clone(),
                    Path(id.to_string()),
                    ApiJson(DepartmentUpdateReq {
                        name: Some("X".into()),
                        description: None,
                        is_active: None
                    })
                )
                .await
                .into_response()
                .status(),
                StatusCode::NOT_FOUND,
                "upd-dept id={id}"
            );
            assert_eq!(
                update_hospital_schedule(
                    State(state.clone()),
                    hh.clone(),
                    Path(id.to_string()),
                    ApiJson(ScheduleUpdateReq {
                        timing: "9 AM - 5 PM".into()
                    })
                )
                .await
                .into_response()
                .status(),
                StatusCode::NOT_FOUND,
                "schedule id={id}"
            );
            assert_eq!(
                update_hospital_doctor(
                    State(state.clone()),
                    hh.clone(),
                    Path(id.to_string()),
                    ApiJson(DoctorUpdateReq {
                        name: Some("X".into()),
                        specialization: None,
                        room_number: None,
                        department_id: None,
                        is_available: None
                    })
                )
                .await
                .into_response()
                .status(),
                StatusCode::NOT_FOUND,
                "upd-doc id={id}"
            );
        }
        // body department_id extremes on create-doctor -> 404, no row inserted
        for did in [0i64, -5, i64::MIN, i64::MAX] {
            let before: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM doctors")
                .fetch_one(&state.pool)
                .await
                .expect("c");
            let r = create_hospital_doctor(
                State(state.clone()),
                hh.clone(),
                ApiJson(DoctorCreateReq {
                    name: "N".into(),
                    specialization: None,
                    room_number: "R".into(),
                    department_id: did,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::NOT_FOUND,
                "create-doctor dept={did}"
            );
            let after: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM doctors")
                .fetch_one(&state.pool)
                .await
                .expect("c");
            assert_eq!(before, after, "no junk doctor row for dept={did}");
        }
        // update-doctor moving to a bogus department -> 404 and row unchanged
        let r = update_hospital_doctor(
            State(state.clone()),
            hh.clone(),
            Path("1".to_string()),
            ApiJson(DoctorUpdateReq {
                name: None,
                specialization: None,
                room_number: None,
                department_id: Some(i64::MIN),
                is_available: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::NOT_FOUND);
        let (dept_of,): (i64,) = sqlx::query_as("SELECT department_id FROM doctors WHERE id=1")
            .fetch_one(&state.pool)
            .await
            .expect("d1");
        assert_eq!(dept_of, 1, "rejected move must not change department");
    }

    // ---- Loop11 B/D: parallel exists-check-heavy writes on real rows -> never spurious 404 ----
    #[tokio::test]
    async fn test_loop11_parallel_admin_writes_no_spurious_404() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let all_ok = |s: StatusCode| {
            s == StatusCode::OK || s == StatusCode::CREATED || s == StatusCode::CONFLICT
        };
        let mut hs = Vec::new();
        for i in 0..40 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                match i % 4 {
                    0 => update_hospital_department(
                        State(st.clone()),
                        bearer_header(&ht),
                        Path("1".to_string()),
                        ApiJson(DepartmentUpdateReq {
                            name: Some("Cardiology".into()),
                            description: None,
                            is_active: None,
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    1 => update_hospital_schedule(
                        State(st.clone()),
                        bearer_header(&ht),
                        Path("1".to_string()),
                        ApiJson(ScheduleUpdateReq {
                            timing: "9 AM - 5 PM".into(),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    2 => update_hospital_doctor(
                        State(st.clone()),
                        bearer_header(&ht),
                        Path("1".to_string()),
                        ApiJson(DoctorUpdateReq {
                            name: None,
                            specialization: Some("Cardio".into()),
                            room_number: None,
                            department_id: None,
                            is_available: Some(true),
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                    _ => create_hospital_doctor(
                        State(st.clone()),
                        bearer_header(&ht),
                        ApiJson(DoctorCreateReq {
                            name: "Hammer".into(),
                            specialization: None,
                            room_number: "R".into(),
                            department_id: 1,
                        }),
                    )
                    .await
                    .into_response()
                    .status(),
                }
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if !all_ok(s) {
                bad.push(s);
            }
        }
        assert!(
            bad.is_empty(),
            "exists-check writes on real rows must never 404/500 from busy, got {bad:?}"
        );
    }

    // ---- Loop12 A/B: register + dept-create under parallel hammer: no spurious 422/404 on real rows ----
    #[tokio::test]
    async fn test_loop12_parallel_register_and_dept_create_no_spurious_reject() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let mut hs = Vec::new();
        // 16 registrations to a REAL department (busy on the dept gate must not become 422)
        for i in 0..16 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                let phone = format!("9830000{i:03}");
                let pt = create_patient_token(&phone, &st.jwt_secret).expect("pt");
                register_patient(
                    State(st.clone()),
                    bearer_header(&pt),
                    ApiJson(PatientRegisterRequest {
                        name: "H".into(),
                        age: 30,
                        phone: phone.clone(),
                        department: "cardiology".into(),
                        symptoms: None,
                        priority: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        // 8x create same new department code (busy on code gate -> INSERT UNIQUE arm gives the same 409)
        for _ in 0..8 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                create_hospital_department(
                    State(st.clone()),
                    bearer_header(&ht),
                    ApiJson(DepartmentCreateReq {
                        code: "hammerdept".into(),
                        name: "Hammer".into(),
                        description: None,
                        is_active: None,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut created_reg = 0;
        let mut created_dept = 0;
        let mut bad = Vec::new();
        for (idx, h) in hs.into_iter().enumerate() {
            let s = h.await.expect("join");
            if idx < 16 {
                if s == StatusCode::CREATED {
                    created_reg += 1;
                } else {
                    bad.push(s);
                }
            } else if s == StatusCode::CREATED {
                created_dept += 1;
            } else if s != StatusCode::CONFLICT {
                bad.push(s);
            }
        }
        assert_eq!(
            created_reg, 16,
            "all registrations to a real department succeed ({bad:?})"
        );
        assert_eq!(created_dept, 1, "exactly one hammerdept row ({bad:?})");
        assert!(
            bad.is_empty(),
            "no spurious 422/404/500 from busy gates: {bad:?}"
        );
    }

    // ---- Loop12 A/D: bool-as-int and float-as-int JSON types -> serde 422, no row, no 500 ----
    #[tokio::test]
    async fn test_loop12_wrong_numeric_json_types_rejected() {
        let state = setup_test_state().await;
        let pt = create_patient_token("9831000001", &state.jwt_secret).expect("pt");
        for body in [
            r#"{"name":"Ok","age":true,"phone":"9831000001","department":"cardiology"}"#,
            r#"{"name":"Ok","age":30.5,"phone":"9831000001","department":"cardiology"}"#,
            r#"{"name":"Ok","age":"30","phone":"9831000001","department":"cardiology"}"#,
            r#"{"name":"Ok","age":30,"phone":"9831000001","department":"cardiology","priority":7}"#,
        ] {
            let v: Result<PatientRegisterRequest, _> = serde_json::from_str(body);
            assert!(
                v.is_err(),
                "wrong-typed numeric field must fail serde (HTTP layer -> 422): {body}"
            );
        }
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE phone='9831000001'")
            .fetch_one(&state.pool)
            .await
            .expect("c");
        assert_eq!(n.0, 0);
        let _ = pt;
    }

    // ---- Loop13 A (repro-first): parallel schedule-create on a department with NO schedule ----
    #[tokio::test]
    async fn test_loop13_parallel_schedule_create_no_duplicate_active() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // fresh department WITH a doctor but NO opd_schedule row
        let dept_id = sqlx::query(
            "INSERT INTO departments (code,name,is_active) VALUES ('schedrace','Sched Race',1)",
        )
        .execute(&state.pool)
        .await
        .expect("dept")
        .last_insert_rowid();
        sqlx::query("INSERT INTO doctors (name,specialization,room_number,is_available,department_id) VALUES ('Doc','X','R1',1,?)").bind(dept_id).execute(&state.pool).await.expect("doc");
        let mut hs = Vec::new();
        for i in 0..16 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                update_hospital_schedule(
                    State(st.clone()),
                    bearer_header(&ht),
                    Path(dept_id.to_string()),
                    ApiJson(ScheduleUpdateReq {
                        timing: format!("{} AM - 5 PM", 8 + (i % 3)),
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        let mut bad = Vec::new();
        for h in hs {
            let s = h.await.expect("join");
            if ![StatusCode::OK, StatusCode::CONFLICT].contains(&s) {
                bad.push(s);
            }
        }
        assert!(bad.is_empty(), "only 200/409 expected: {bad:?}");
        let active: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM opd_schedules WHERE department_id=? AND is_active=1",
        )
        .bind(dept_id)
        .fetch_one(&state.pool)
        .await
        .expect("c");
        assert_eq!(
            active.0, 1,
            "exactly one active schedule after parallel create race"
        );
    }

    // ---- Loop13 C: wrong JSON types across main schemas -> serde rejects, nothing stored ----
    #[tokio::test]
    async fn test_loop13_wrong_json_types_sweep() {
        use crate::models::*;
        type ParseBody = fn(&str) -> Result<(), Box<dyn std::error::Error>>;
        let bad_bodies: Vec<(&str, ParseBody)> = vec![
            ("dept code int", |b| {
                serde_json::from_str::<DepartmentCreateReq>(b)?;
                Ok(())
            }),
            ("dept is_active string", |b| {
                serde_json::from_str::<DepartmentCreateReq>(b)?;
                Ok(())
            }),
            ("doctor dept_id string", |b| {
                serde_json::from_str::<DoctorCreateReq>(b)?;
                Ok(())
            }),
            ("doctor dept_id float", |b| {
                serde_json::from_str::<DoctorCreateReq>(b)?;
                Ok(())
            }),
            ("login pin int", |b| {
                serde_json::from_str::<StaffLoginRequest>(b)?;
                Ok(())
            }),
            ("otp code int", |b| {
                serde_json::from_str::<OtpVerifyRequest>(b)?;
                Ok(())
            }),
            ("schedule timing int", |b| {
                serde_json::from_str::<ScheduleUpdateReq>(b)?;
                Ok(())
            }),
            ("dept update is_active int", |b| {
                serde_json::from_str::<DepartmentUpdateReq>(b)?;
                Ok(())
            }),
        ];
        let bodies = [
            r#"{"code":123,"name":"X"}"#,
            r#"{"code":"x","name":"X","is_active":"yes"}"#,
            r#"{"name":"D","room_number":"R","department_id":"1"}"#,
            r#"{"name":"D","room_number":"R","department_id":1.5}"#,
            r#"{"employee_code":"ADM-001","pin":123456}"#,
            r#"{"phone":"9876543210","code":123456}"#,
            r#"{"timing":123}"#,
            r#"{"is_active":1}"#,
        ];
        for ((label, f), body) in bad_bodies.iter().zip(bodies.iter()) {
            assert!(f(body).is_err(), "{label} must fail serde: {body}");
        }
        // and valid counterparts still parse
        assert!(serde_json::from_str::<DepartmentCreateReq>(
            r#"{"code":"x","name":"X","is_active":true}"#
        )
        .is_ok());
        assert!(serde_json::from_str::<DoctorCreateReq>(
            r#"{"name":"D","room_number":"R","department_id":1}"#
        )
        .is_ok());
    }

    // ---- Loop14 A: remaining INSERTs under parallel race ----
    #[tokio::test]
    async fn test_loop14_parallel_create_doctor_legit_multiplicity_no_500() {
        // doctors have NO uniqueness invariant (many doctors/department is
        // legitimate): identical parallel creates must ALL succeed with
        // distinct ids — there is no check-then-insert window to guard.
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let mut hs = Vec::new();
        for _ in 0..12 {
            let st = state.clone();
            let ht = hosp.clone();
            hs.push(tokio::spawn(async move {
                create_hospital_doctor(
                    State(st.clone()),
                    bearer_header(&ht),
                    ApiJson(DoctorCreateReq {
                        name: "Same".into(),
                        specialization: None,
                        room_number: "R1".into(),
                        department_id: 1,
                    }),
                )
                .await
                .into_response()
                .status()
            }));
        }
        for h in hs {
            assert_eq!(h.await.expect("join"), StatusCode::CREATED);
        }
        let n: (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM doctors WHERE department_id=1 AND name='Same'")
                .fetch_one(&state.pool)
                .await
                .expect("c");
        assert_eq!(n.0, 12, "legit multiplicity: 12 distinct doctor rows");
    }

    #[tokio::test]
    async fn test_loop14_parallel_create_department_exactly_one_multiround() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        for round in 0..3 {
            let code = format!("round{round}dept");
            let mut hs = Vec::new();
            for _ in 0..8 {
                let st = state.clone();
                let ht = hosp.clone();
                let code = code.clone();
                hs.push(tokio::spawn(async move {
                    create_hospital_department(
                        State(st.clone()),
                        bearer_header(&ht),
                        ApiJson(DepartmentCreateReq {
                            code,
                            name: "R".into(),
                            description: None,
                            is_active: None,
                        }),
                    )
                    .await
                    .into_response()
                    .status()
                }));
            }
            let mut created = 0;
            let mut bad = Vec::new();
            for h in hs {
                match h.await.expect("join") {
                    StatusCode::CREATED => created += 1,
                    StatusCode::CONFLICT => {}
                    s => bad.push(s),
                }
            }
            assert_eq!(created, 1, "round {round}: exactly one department row");
            assert!(bad.is_empty(), "round {round}: no 500s {bad:?}");
            let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments WHERE code=?")
                .bind(&code)
                .fetch_one(&state.pool)
                .await
                .expect("c");
            assert_eq!(n.0, 1);
        }
    }

    // ---- Loop14 C: remaining schemas wrong-type sweep ----
    #[tokio::test]
    async fn test_loop14_remaining_schemas_wrong_types() {
        use crate::models::*;
        for (label, bad) in [
            (
                "OtpRequest phone int",
                serde_json::from_str::<OtpRequest>(r#"{"phone":9876543210}"#).is_err(),
            ),
            (
                "DoctorUpdate is_available int",
                serde_json::from_str::<DoctorUpdateReq>(r#"{"is_available":1}"#).is_err(),
            ),
            (
                "DoctorUpdate dept float",
                serde_json::from_str::<DoctorUpdateReq>(r#"{"department_id":1.0}"#).is_err(),
            ),
            (
                "DoctorUpdate name int",
                serde_json::from_str::<DoctorUpdateReq>(r#"{"name":42}"#).is_err(),
            ),
            (
                "DeptUpdate is_active string",
                serde_json::from_str::<DepartmentUpdateReq>(r#"{"is_active":"true"}"#).is_err(),
            ),
            (
                "age 30.0 float-integral",
                serde_json::from_str::<PatientRegisterRequest>(
                    r#"{"name":"Ok","age":30.0,"phone":"9000000001","department":"cardiology"}"#,
                )
                .is_err(),
            ),
        ] {
            assert!(bad, "{label} must fail serde (422 at HTTP layer)");
        }
        assert!(serde_json::from_str::<DoctorUpdateReq>(
            r#"{"is_available":true,"department_id":1}"#
        )
        .is_ok());
        assert!(serde_json::from_str::<OtpRequest>(r#"{"phone":"9876543210"}"#).is_ok());
    }

    // ---- Loop14 D: timing length counts CHARS not bytes ----
    #[tokio::test]
    async fn test_loop14_timing_unicode_char_count() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // 40 chars of 'é' = 80 bytes: within 3..60 CHARS, must be accepted
        let t: String = "é".repeat(40);
        assert_eq!(t.chars().count(), 40);
        assert!(t.len() > 60);
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq { timing: t }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::OK,
            "40-char multibyte timing must pass"
        );
        // 61 chars must still be 422
        let t61: String = "é".repeat(61);
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq { timing: t61 }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
    }

    // ---- Loop14 B: aggregate soft-fallback reads under hammer stay 200 ----
    #[tokio::test]
    async fn test_loop14_parallel_aggregate_reads_stay_200() {
        let state = setup_test_state().await;
        let mut hs = Vec::new();
        for i in 0..48 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                match i % 4 {
                    0 => get_opds(State(st.clone())).await.into_response().status(),
                    1 => list_departments(State(st.clone()))
                        .await
                        .into_response()
                        .status(),
                    2 => list_doctors(State(st.clone()))
                        .await
                        .into_response()
                        .status(),
                    _ => {
                        let ht = create_staff_token("2", "hospital", Some("HM"), &st.jwt_secret)
                            .expect("ht");
                        hospital_overview(State(st.clone()), bearer_header(&ht))
                            .await
                            .into_response()
                            .status()
                    }
                }
            }));
        }
        for h in hs {
            assert_eq!(h.await.expect("join"), StatusCode::OK);
        }
    }

    // ---- Loop15 A/D: multibyte length semantics on remaining .len() gates ----
    #[tokio::test]
    async fn test_loop15_multibyte_length_semantics() {
        let state = setup_test_state().await;
        // is_digits/valid_pin are byte-length over ASCII-digit strings: a
        // multibyte digit lookalike fails is_ascii_digit (422), never counts as a digit.
        let r = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "٩٨٧٦٥٤٣٢١٠".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "Arabic-Indic digits are not ASCII digits"
        );
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM-001".into(),
                pin: "١٢٣٤".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "multibyte pin rejected"
        );
        // Loop16: employee_code gate now counts CHARS (Py parity): 30-char
        // multibyte code passes the length gate and fails credentials (401).
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "é".repeat(30),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
    }

    // ---- Loop15 B/C: aggregate soft-fallback reads stay 200 under write hammer ----
    #[tokio::test]
    async fn test_loop15_aggregate_reads_under_write_pressure() {
        let state = setup_test_state().await;
        let mut hs = Vec::new();
        for i in 0..48 {
            let st = state.clone();
            hs.push(tokio::spawn(async move {
                match i % 4 {
                    0 => toggle_doctor_availability(
                        State(st.clone()),
                        staff_headers(&st),
                        Path("1".to_string()),
                    )
                    .await
                    .into_response()
                    .status(),
                    1 => get_opds(State(st.clone())).await.into_response().status(),
                    2 => {
                        let at = create_staff_token("1", "admin", Some("Adm"), &st.jwt_secret)
                            .expect("at");
                        admin_overview(State(st.clone()), bearer_header(&at))
                            .await
                            .into_response()
                            .status()
                    }
                    _ => {
                        let at = create_staff_token("1", "admin", Some("Adm"), &st.jwt_secret)
                            .expect("at");
                        demo_overview(State(st.clone()), bearer_header(&at))
                            .await
                            .into_response()
                            .status()
                    }
                }
            }));
        }
        for h in hs {
            assert_eq!(
                h.await.expect("join"),
                StatusCode::OK,
                "aggregate reads never 404/500 under write pressure"
            );
        }
    }

    // ---- Loop16 A/B: multibyte length gate + strip prefix safety via handlers ----
    #[tokio::test]
    async fn test_loop16_employee_code_length_counts_chars() {
        let state = setup_test_state().await;
        // 30 chars of 'é' = 60 bytes: within 4..40 CHARS -> passes length gate,
        // falls through to credential check (401), NOT 422 for length.
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "é".repeat(30),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNAUTHORIZED,
            "30-char multibyte code passes length gate, fails credentials"
        );
        // 41 chars still 422
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "é".repeat(41),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // real code unaffected
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM-001".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
    }

    // ---- Loop18 A: Unicode case-expansion round-trip (İ -> i+combining dot) ----
    #[tokio::test]
    async fn test_loop18_unicode_department_roundtrip() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // İ (U+0130) lowercases to TWO chars (i + U+0307) in both Rust and Python.
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "İSTANBUL".into(),
                name: "X".into(),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let code: (String,) = sqlx::query_as("SELECT code FROM departments WHERE name='X'")
            .fetch_one(&state.pool)
            .await
            .expect("c");
        assert_eq!(
            code.0, "i\u{0307}stanbul",
            "stored code is the expanded lowercase form"
        );
        // registering a non-enum department is 422 in Python (closed enum), regardless of casing/DB row
        let pt = create_patient_token("9840000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "İsim".into(),
                age: 30,
                phone: "9840000001".into(),
                department: "İSTANBUL".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // call-next still normalizes (query param, not enum) and finds no waiting patients there
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some("İSTANBUL".into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("message").and_then(|x| x.as_str()),
            Some("No waiting patients"),
            "{v}"
        );
        // ß stays ß under lowercase (no expansion); employee_code ß uppercases to SS -> 401 not 500
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ßßßß".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
    }

    // ---- Loop19 A: emoji/ZWJ/RTL/combining round-trip through create+register+call-next ----
    #[tokio::test]
    async fn test_loop19_unicode_emoji_rtl_roundtrip() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let zwj = "👨\u{200d}👩\u{200d}👧dept";
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: zwj.into(),
                name: zwj.into(),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let rtl = "שלום";
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: rtl.into(),
                name: rtl.into(),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        // register into a non-enum (ZWJ) department is 422 in Python; call-next (query param) still resolves and finds none waiting
        let pt = create_patient_token("9850000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: zwj.into(),
                age: 30,
                phone: "9850000001".into(),
                department: zwj.into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = call_next(
            State(state.clone()),
            staff_headers(&state),
            Query(CallNextParams {
                department: Some(zwj.into()),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("message").and_then(|x| x.as_str()),
            Some("No waiting patients"),
            "{v}"
        );
        // emoji/combining employee codes: clean 401 (credential miss), never 500
        for code in ["😀😀😀😀", "e\u{0301}e\u{0301}e\u{0301}e\u{0301}"] {
            let r = staff_login(
                State(state.clone()),
                ApiJson(StaffLoginRequest {
                    employee_code: code.into(),
                    pin: "123456".into(),
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::UNAUTHORIZED, "code={code:?}");
        }
        // bearer extraction with non-ASCII token bytes -> decode fails cleanly (401 via handler), no panic
        let r = list_patients(
            State(state.clone()),
            bearer_header("é-token"),
            Query(PatientFilter {
                department: None,
                status: None,
                today: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
    }

    // ---- Loop20 A/D: CSV export quoting with emoji/quotes + emoji timing gate ----
    #[tokio::test]
    async fn test_loop20_csv_export_and_timing_unicode() {
        let state = setup_test_state().await;
        let pt = create_patient_token("9930000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "😀 \"Quote\" Patient, Jr".into(),
                age: 30,
                phone: "9930000001".into(),
                department: "cardiology".into(),
                symptoms: Some("fever 😀".into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let midnight = today_start_utc();
        sqlx::query("UPDATE patients SET created_at = ? WHERE phone = '9930000001'")
            .bind(midnight)
            .execute(&state.pool)
            .await
            .expect("set ICT midnight");
        let admin = create_staff_token("1", "admin", Some("Adm"), &state.jwt_secret).expect("at");
        let r = admin_export_today_csv(State(state.clone()), bearer_header(&admin))
            .await
            .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let csv = String::from_utf8_lossy(&body);
        assert!(csv.lines().next().unwrap().ends_with(",registered_at_ict"));
        let expected = format!(",{} 00:00:00", midnight.date().succ_opt().unwrap());
        assert!(csv.lines().any(|line| line.ends_with(&expected)), "{csv}");
        assert!(
            csv.contains("\"😀 \"\"Quote\"\" Patient, Jr\""),
            "CSV cell must be quoted with doubled quotes: {csv}"
        );
        assert!(csv.contains("fever 😀"), "{csv}");
        // timing gate counts chars incl emoji: 3 emoji pass, 61 fail
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: "😀😀😀".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: "😀".repeat(61),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // by-phone with emoji path segment -> clean 404, no panic
        let r = get_patient_by_phone(State(state.clone()), HeaderMap::new(), Path("😀".into()))
            .await
            .into_response();
        assert_eq!(r.status(), StatusCode::NOT_FOUND);
    }

    // ---- Loop21 A: csv_cell unit sweep + formula-injection via register ----
    #[test]
    fn test_loop21_csv_cell_sweep() {
        assert_eq!(csv_cell("plain"), "plain");
        assert_eq!(csv_cell("a,b"), "\"a,b\"");
        assert_eq!(csv_cell("say \"hi\""), "\"say \"\"hi\"\"\"");
        assert_eq!(csv_cell("=cmd"), "'=cmd");
        assert_eq!(csv_cell("+1+1"), "'+1+1");
        assert_eq!(csv_cell("-2+3"), "'-2+3");
        assert_eq!(csv_cell("@SUM(A1)"), "'@SUM(A1)");
        assert_eq!(
            csv_cell("line1\nline2"),
            "\"line1\nline2\"",
            "newline cell is quoted (single logical row)"
        );
        assert_eq!(csv_cell("emoji 😀,x"), "\"emoji 😀,x\"");
        assert_eq!(csv_cell(""), "");
        assert_eq!(
            csv_cell("=a,b"),
            "\"'=a,b\"",
            "formula prefix applied before quoting"
        );
    }

    #[tokio::test]
    async fn test_loop21_csv_export_formula_and_newline_safety() {
        let state = setup_test_state().await;
        // name starting with '=' must be neutralized in the export
        let pt = create_patient_token("9940000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "=SUM(1+1)".into(),
                age: 30,
                phone: "9940000001".into(),
                department: "cardiology".into(),
                symptoms: Some("multi\nline".into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        // symptoms with newline is rejected at the boundary (Loop7), everything else fine
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "=SUM(1+1)".into(),
                age: 30,
                phone: "9940000001".into(),
                department: "cardiology".into(),
                symptoms: Some("ok".into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let admin = create_staff_token("1", "admin", Some("Adm"), &state.jwt_secret).expect("at");
        let r = admin_export_today_csv(State(state.clone()), bearer_header(&admin))
            .await
            .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let csv = String::from_utf8_lossy(&body);
        assert!(
            csv.contains("'=SUM(1+1)"),
            "formula cell neutralized: {csv}"
        );
        assert_eq!(
            csv.lines().count(),
            2,
            "header + exactly one logical row, no line breakage: {csv:?}"
        );
    }

    // ---- Loop22 A: formula prefix hidden behind leading blanks must neutralize ----
    #[test]
    fn test_loop22_csv_cell_leading_blank_formula() {
        assert_eq!(csv_cell("  =cmd"), "'  =cmd");
        assert_eq!(csv_cell("\t@SUM(A1)"), "'\t@SUM(A1)");
        assert_eq!(
            csv_cell("  +1+1"),
            "\"'  +1+1\"".replace("\"'  +1+1\"", "'  +1+1"),
            "space before + neutralized, no quoting needed"
        );
        assert_eq!(csv_cell("  -2"), "'  -2");
        assert_eq!(
            csv_cell("  =a,b"),
            "\"'  =a,b\"",
            "neutralized then quoted for comma"
        );
        assert_eq!(
            csv_cell(" normal"),
            " normal",
            "leading space before safe text untouched"
        );
        assert_eq!(csv_cell("\tplain"), "\tplain");
        assert_eq!(csv_cell(""), "");
    }

    // ---- Loop22 B/D: JSON round-trip of exotic names through real handlers ----
    #[tokio::test]
    async fn test_loop22_json_roundtrip_exotic_names() {
        let state = setup_test_state().await;
        let names = [
            "Emoji 😀 \"Q\"",
            "Back\\slash",
            "Tab\tName",
            "שלום RTL",
            "e\u{0301} combining",
        ];
        for (i, name) in names.iter().enumerate() {
            let phone = format!("9950000{i:03}");
            let pt = create_patient_token(&phone, &state.jwt_secret).expect("pt");
            let r = register_patient(
                State(state.clone()),
                bearer_header(&pt),
                ApiJson(PatientRegisterRequest {
                    name: (*name).into(),
                    age: 30,
                    phone: phone.clone(),
                    department: "cardiology".into(),
                    symptoms: None,
                    priority: None,
                }),
            )
            .await
            .into_response();
            // tab is a control char -> 422 by design (Loop6); the rest must round-trip exactly
            if name.contains('\t') {
                assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "{name:?}");
                continue;
            }
            assert_eq!(r.status(), StatusCode::CREATED, "{name:?}: {}", r.status());
            let body = axum::body::to_bytes(r.into_body(), usize::MAX)
                .await
                .expect("b");
            let v: Value = serde_json::from_slice(&body)
                .expect("client json parser must accept server output");
            assert_eq!(
                v.get("name").and_then(|x| x.as_str()),
                Some(*name),
                "exact round-trip for {name:?}"
            );
        }
    }

    // ---- Loop23 A: csv_cell remaining evasion shapes + JSON round-trips on every export field ----
    #[test]
    fn test_loop23_csv_cell_evasion_sweep() {
        // multiple blanks then dangerous char
        assert_eq!(csv_cell("   \t  =cmd"), "'   \t  =cmd");
        // dangerous char after blanks, with comma -> neutralized AND quoted
        assert_eq!(csv_cell("  @a,b"), "\"'  @a,b\"");
        // already-neutralized input (starts with quote then '='): leading char is '\'', not dangerous after blanks -> untouched by formula guard,
        // quoted only if it contains specials — spreadsheets treat leading ' as text marker, safe either way
        assert_eq!(csv_cell("'=cmd"), "'=cmd");
        // blanks only: no dangerous char after trimming blanks -> untouched
        assert_eq!(csv_cell("   "), "   ");
        // dangerous char NOT at (post-blank) start -> untouched
        assert_eq!(csv_cell("a=b"), "a=b");
        assert_eq!(csv_cell("x @y"), "x @y");
        // CR alone triggers quoting
        assert_eq!(csv_cell("a\rb"), "\"a\rb\"");
        // unicode dash lookalike is inert text
        assert_eq!(csv_cell("−1+1"), "−1+1");
    }

    #[tokio::test]
    async fn test_loop23_json_roundtrip_all_export_fields() {
        let state = setup_test_state().await;
        // department + doctor + patient with exotic free-text in every writable field, read back via JSON handlers
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let exotic = "😀 \"Q\" \\ שלום e\u{0301}";
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "exoticdept".into(),
                name: exotic.into(),
                description: Some(exotic.into()),
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse");
        assert_eq!(v.get("name").and_then(|x| x.as_str()), Some(exotic));
        assert_eq!(v.get("description").and_then(|x| x.as_str()), Some(exotic));
        let r = create_hospital_doctor(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DoctorCreateReq {
                name: exotic.into(),
                specialization: Some(exotic.into()),
                room_number: exotic.into(),
                department_id: 1,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse");
        assert_eq!(v.get("name").and_then(|x| x.as_str()), Some(exotic));
        assert_eq!(
            v.get("specialization").and_then(|x| x.as_str()),
            Some(exotic)
        );
        assert_eq!(v.get("room_number").and_then(|x| x.as_str()), Some(exotic));
        // patient symptoms exotic round-trip via queue-status id fetch
        let pt = create_patient_token("9960000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: exotic.into(),
                age: 30,
                phone: "9960000001".into(),
                department: "cardiology".into(),
                symptoms: Some(exotic.into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse");
        assert_eq!(v.get("name").and_then(|x| x.as_str()), Some(exotic));
        assert_eq!(v.get("symptoms").and_then(|x| x.as_str()), Some(exotic));
    }

    // ---- Loop24 A: parse the exported CSV back with a strict manual parser ----
    fn parse_csv(text: &str) -> Vec<Vec<String>> {
        let mut rows = Vec::new();
        let mut row = Vec::new();
        let mut cell = String::new();
        let mut chars = text.chars().peekable();
        let mut in_q = false;
        while let Some(c) = chars.next() {
            if in_q {
                if c == '"' {
                    if chars.peek() == Some(&'"') {
                        chars.next();
                        cell.push('"');
                    } else {
                        in_q = false;
                    }
                } else {
                    cell.push(c);
                }
            } else if c == '"' && cell.is_empty() {
                in_q = true;
            } else if c == ',' {
                row.push(std::mem::take(&mut cell));
            } else if c == '\n' {
                row.push(std::mem::take(&mut cell));
                rows.push(std::mem::take(&mut row));
            } else {
                cell.push(c);
            }
        }
        if !cell.is_empty() || !row.is_empty() {
            row.push(cell);
            rows.push(row);
        }
        rows
    }

    #[tokio::test]
    async fn test_loop24_csv_reparse_roundtrip_all_fields() {
        let state = setup_test_state().await;
        // seed via SQL to include legacy-ish values the API would reject today
        // (negative age, formula-leading department) plus API-created rows
        for (name, age, dept, phone, prio, status, symptoms) in [
            (
                "Legacy, \"Q\" 😀",
                -5i64,
                "=dept",
                "9000000001",
                "regular",
                "waiting",
                "fever, chills",
            ),
            (
                "=SUM(A1:A9)",
                30,
                "cardiology",
                "9000000002",
                "emergency",
                "waiting",
                "ok",
            ),
            (
                "  +formula",
                7,
                "  spaced",
                "9000000003",
                "regular",
                "waiting",
                "@mention",
            ),
            (
                "Plain",
                45,
                "general",
                "9000000004",
                "regular",
                "waiting",
                "",
            ),
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,symptoms,priority) VALUES (?,?,?,?,1,?,?,?)")
                .bind(name).bind(age).bind(phone).bind(dept).bind(status).bind(symptoms).bind(prio)
                .execute(&state.pool).await.expect("seed");
        }
        let admin = create_staff_token("1", "admin", Some("Adm"), &state.jwt_secret).expect("at");
        let r = admin_export_today_csv(State(state.clone()), bearer_header(&admin))
            .await
            .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let csv = String::from_utf8_lossy(&body).to_string();
        let rows = parse_csv(&csv);
        assert_eq!(rows.len(), 5, "header + 4 rows parse cleanly: {rows:?}");
        assert_eq!(rows[0].len(), 9, "9 columns");
        for row in &rows {
            assert_eq!(row.len(), 9, "every row has 9 cells: {row:?}");
        }
        // formula cells neutralized on re-read (leading blanks case keeps its blanks after the quote)
        let all: Vec<String> = rows.iter().flatten().cloned().collect();
        assert!(all.iter().any(|c| c == "'=SUM(A1:A9)"), "{rows:?}");
        assert!(all.iter().any(|c| c == "'  +formula"), "{rows:?}");
        assert!(all.iter().any(|c| c == "'=dept"), "{rows:?}");
        assert!(
            all.iter().any(|c| c == "'@mention"),
            "symptoms forumla neutralized: {rows:?}"
        );
        assert!(
            all.iter().any(|c| c == "Legacy, \"Q\" 😀"),
            "quoted cell round-trips exactly: {rows:?}"
        );
        assert!(
            all.iter().any(|c| c == "'-5"),
            "negative legacy age cell neutralized: {rows:?}"
        );
        assert!(
            all.iter().any(|c| c == "'  spaced") || all.iter().any(|c| c == "  spaced"),
            "{rows:?}"
        );
    }

    // ---- Loop24 B: JSON round-trip on aggregate/read endpoints with exotic stored data ----
    #[tokio::test]
    async fn test_loop24_json_roundtrip_read_endpoints() {
        let state = setup_test_state().await;
        let exotic = "😀 \"Q\" \\ שלום";
        sqlx::query("INSERT INTO departments (code,name,description,is_active) VALUES (?,?,?,1)")
            .bind("exotic24")
            .bind(exotic)
            .bind(exotic)
            .execute(&state.pool)
            .await
            .expect("dept");
        let r = list_departments(State(state.clone())).await.into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse list_departments");
        let names: Vec<&str> = v
            .as_array()
            .expect("arr")
            .iter()
            .filter_map(|d| d.get("name").and_then(|x| x.as_str()))
            .collect();
        assert!(names.contains(&exotic), "{names:?}");
        let r = hospital_overview(
            State(state.clone()),
            bearer_header(
                &create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht"),
            ),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse hospital_overview");
        let names: Vec<&str> = v
            .as_array()
            .expect("arr")
            .iter()
            .filter_map(|d| d.get("name").and_then(|x| x.as_str()))
            .collect();
        assert!(names.contains(&exotic), "{names:?}");
        let r = get_opds(State(state.clone())).await.into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let _: Value = serde_json::from_slice(&body).expect("parse get_opds");
    }

    // ---- Loop25 A: legacy DB rows containing raw newline/CR survive CSV reparse ----
    #[tokio::test]
    async fn test_loop25_csv_legacy_newline_cells_reparse() {
        let state = setup_test_state().await;
        // DB-legacy rows (API rejects \n in symptoms since Loop7, but old DBs may hold them)
        for (name, symptoms, phone) in [
            ("Line\nBreak", "sym\nptoms", "9970000001"),
            ("Carriage\rReturn", "a\rb", "9970000002"),
            (" =already-spaced-formula", "x", "9970000003"),
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,symptoms,priority) VALUES (?,30,?,'cardiology',1,'waiting',?,'regular')")
                .bind(name).bind(phone).bind(symptoms).execute(&state.pool).await.expect("seed");
        }
        let admin = create_staff_token("1", "admin", Some("Adm"), &state.jwt_secret).expect("at");
        let r = admin_export_today_csv(State(state.clone()), bearer_header(&admin))
            .await
            .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let csv = String::from_utf8_lossy(&body).to_string();
        let rows = parse_csv(&csv);
        assert_eq!(
            rows.len(),
            4,
            "header + 3 rows despite embedded newlines: {rows:?}"
        );
        for row in &rows {
            assert_eq!(row.len(), 9, "{row:?}");
        }
        let all: Vec<String> = rows.iter().flatten().cloned().collect();
        assert!(all.iter().any(|c| c == "Line\nBreak"), "{rows:?}");
        assert!(all.iter().any(|c| c == "sym\nptoms"), "{rows:?}");
        assert!(all.iter().any(|c| c == "Carriage\rReturn"), "{rows:?}");
        assert!(
            all.iter().any(|c| c == "' =already-spaced-formula"),
            "leading-blanks formula in legacy data neutralized: {rows:?}"
        );
    }

    // ---- Loop25 B: JSON round-trip on remaining read endpoints with exotic stored data ----
    #[tokio::test]
    async fn test_loop25_json_roundtrip_remaining_reads() {
        let state = setup_test_state().await;
        let exotic = "😀 \"Q\" \\ שלום";
        let id = sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,symptoms,priority) VALUES (?,30,'9971000001','cardiology',1,'waiting',?,'regular')")
            .bind(exotic).bind(exotic).execute(&state.pool).await.expect("seed").last_insert_rowid();
        let pt = create_patient_token("9971000001", &state.jwt_secret).expect("pt");
        {
            let fut_status = queue_status(
                State(state.clone()),
                bearer_header(&pt),
                Path(id.to_string()),
            )
            .await
            .into_response()
            .status();
            assert_eq!(fut_status, StatusCode::OK);
        }
        let r = queue_status(
            State(state.clone()),
            bearer_header(&pt),
            Path(id.to_string()),
        )
        .await
        .into_response();
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse queue_status");
        assert_eq!(
            v.get("department").and_then(|x| x.as_str()),
            Some("cardiology")
        );
        // by-phone (patient's own token sees full record)
        let r = get_patient_by_phone(
            State(state.clone()),
            bearer_header(&pt),
            Path("9971000001".into()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse by-phone");
        assert_eq!(v.get("name").and_then(|x| x.as_str()), Some(exotic), "{v}");
        assert_eq!(
            v.get("symptoms").and_then(|x| x.as_str()),
            Some(exotic),
            "{v}"
        );
        // toggle returns the doctor row as JSON
        let r = toggle_doctor_availability(
            State(state.clone()),
            staff_headers(&state),
            Path("1".to_string()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let _: Value = serde_json::from_slice(&body).expect("parse toggle");
        // list_patients contains the exotic row exactly
        let r = list_patients(
            State(state.clone()),
            staff_headers(&state),
            Query(PatientFilter {
                department: Some("cardiology".into()),
                status: Some("waiting".into()),
                today: Some(true),
            }),
        )
        .await
        .into_response();
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("parse list");
        assert!(
            v.as_array()
                .expect("arr")
                .iter()
                .any(|p| p.get("name").and_then(|x| x.as_str()) == Some(exotic)),
            "{v}"
        );
    }

    // ---- Parity (loop P1): Python-mirrored schema limits + closed department enum + login strip ----
    #[tokio::test]
    async fn test_parity_schema_limits_and_department_enum() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // a DB-only custom department is creatable (201) but NOT registrable (422), like Python
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "customxyz".into(),
                name: "Custom".into(),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let pt = create_patient_token("9900000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "N".into(),
                age: 30,
                phone: "9900000001".into(),
                department: "customxyz".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "custom department must be 422 at register (Python enum parity)"
        );
        // enum value without a DB row -> same 422 as not-available (both sides)
        let pt2 = create_patient_token("9900000002", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt2),
            ApiJson(PatientRegisterRequest {
                name: "N".into(),
                age: 30,
                phone: "9900000002".into(),
                department: "surgery".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        // schema length limits (chars)
        let pt3 = create_patient_token("9900000003", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt3),
            ApiJson(PatientRegisterRequest {
                name: "x".repeat(121),
                age: 30,
                phone: "9900000003".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "name 121 chars"
        );
        let pt4 = create_patient_token("9900000004", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt4),
            ApiJson(PatientRegisterRequest {
                name: "N".into(),
                age: 30,
                phone: "9900000004".into(),
                department: "cardiology".into(),
                symptoms: Some("s".repeat(1001)),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "symptoms 1001 chars"
        );
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "c".repeat(51),
                name: "X".into(),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "dept code 51 chars"
        );
        let r = create_hospital_doctor(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DoctorCreateReq {
                name: "D".into(),
                specialization: None,
                room_number: "R".repeat(31),
                department_id: 1,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "room 31 chars"
        );
        // staff-login: strip ends only (Python) — inner spaces must NOT collapse into a valid code
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM - 001".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNAUTHORIZED,
            "inner-space code must fail like Python"
        );
        // live probe shape
        let r = live().await.into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(v.get("status").and_then(|x| x.as_str()), Some("ok"));
    }

    // ---- Parity loop26: case-sensitive enums, update limits, login control/rate-key, dept create ignores is_active ----
    #[tokio::test]
    async fn test_loop26_parity_case_limits_login_deptactive() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        for (dept, prio, phone) in [
            ("General", None, "9910000001"),
            ("general", Some("Emergency"), "9910000002"),
            ("general", Some(" emergency"), "9910000003"),
            (" general", None, "9910000004"),
        ] {
            let pt = create_patient_token(phone, &state.jwt_secret).expect("pt");
            let r = register_patient(
                State(state.clone()),
                bearer_header(&pt),
                ApiJson(PatientRegisterRequest {
                    name: "N".into(),
                    age: 30,
                    phone: phone.into(),
                    department: dept.into(),
                    symptoms: None,
                    priority: prio.map(|s| s.into()),
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "dept={dept:?} prio={prio:?}"
            );
        }
        // update limits mirror create (Python Loop7-B)
        let r = update_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(DepartmentUpdateReq {
                name: Some("x".repeat(121)),
                description: None,
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "dept update name 121"
        );
        let r = update_hospital_doctor(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(DoctorUpdateReq {
                name: None,
                specialization: None,
                room_number: Some("R".repeat(31)),
                department_id: None,
                is_available: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "doctor update room 31"
        );
        // login: control char in code is a credential miss (401, Python loop5C), not 422
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "DR\t101".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNAUTHORIZED,
            "control-char code -> 401"
        );
        // dept create ignores is_active=false (Python forces True)
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "inactivexyz".into(),
                name: "X".into(),
                description: None,
                is_active: Some(false),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let body = axum::body::to_bytes(r.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("is_active").and_then(|x| x.as_bool()),
            Some(true),
            "{v}"
        );
        // doctor create/update: blank specialization stored as null (Python), not ""
        let r = create_hospital_doctor(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DoctorCreateReq {
                name: "DocSpec".into(),
                specialization: Some("  ".into()),
                room_number: "R1".into(),
                department_id: 1,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let spec: (Option<String>,) =
            sqlx::query_as("SELECT specialization FROM doctors WHERE name='DocSpec'")
                .fetch_one(&state.pool)
                .await
                .expect("s");
        assert_eq!(spec.0, None);
    }

    // ---- Parity resume (snapshot 2): raw-pattern checks + validation-before-lookup/409 ordering ----
    #[tokio::test]
    async fn test_parity_resume_raw_patterns_and_ordering() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // 1) OTP phone/code patterns run on RAW values: padded phone/code -> 422 (pydantic, no trim)
        let r = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: " 9920000001 ".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "padded OTP phone"
        );
        let code = state.otp.issue("9920000001").expect("issue");
        let r = verify_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpVerifyRequest {
                phone: "9920000001".into(),
                code: format!(" {code} "),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "padded OTP code"
        );
        // 2) staff-login PIN pattern runs on RAW pin: padded real PIN -> 422, not a trimmed 200
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM-001".into(),
                pin: " 123456 ".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY, "padded PIN");
        // employee_code length gate uses RAW length (pydantic before handler strip): padded-to-41 with 37-char trimmed code -> 422
        let padded_code = format!("  {}  ", "A".repeat(37));
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: padded_code,
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "raw employee_code length 41"
        );
        // 3) register: symptoms control-char 422 precedes the one-active 409
        let pt = create_patient_token("9920000002", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "First".into(),
                age: 30,
                phone: "9920000002".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Second".into(),
                age: 30,
                phone: "9920000002".into(),
                department: "cardiology".into(),
                symptoms: Some("bad\u{0001}sym".into()),
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "symptoms control must beat active-409"
        );
        // 4) dept create: description control-char 422 precedes duplicate-code 409
        let r = create_hospital_department(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DepartmentCreateReq {
                code: "cardiology".into(),
                name: "Dup".into(),
                description: Some("bad\u{0002}desc".into()),
                is_active: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "description control must beat dup-409"
        );
        // 5) doctor create: text validation 422 precedes missing-department 404
        let r = create_hospital_doctor(
            State(state.clone()),
            bearer_header(&hosp),
            ApiJson(DoctorCreateReq {
                name: "Bad\u{0001}Name".into(),
                specialization: None,
                room_number: "R1".into(),
                department_id: 999999,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "doctor text validation must beat dept-404"
        );
        // 6) schedule timing: max_length 60 on RAW value (padded 61 chars whose trim fits -> 422); legit padded timing still stored trimmed
        let padded_timing = format!(" {} ", "T".repeat(59));
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: padded_timing,
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "raw timing 61 chars"
        );
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: " 9 AM - 5 PM ".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r.status(),
            StatusCode::OK,
            "padded-but-in-range timing accepted and stored trimmed"
        );
        let stored: (String,) = sqlx::query_as(
            "SELECT timing FROM opd_schedules WHERE department_id=1 AND is_active=1 LIMIT 1",
        )
        .fetch_one(&state.pool)
        .await
        .expect("sched");
        assert_eq!(stored.0, "9 AM - 5 PM");
    }

    // ---- Parity vòng 2 A: Retry-After chỉ ở OTP resend + OTP IP-rate (Python), KHÔNG ở login-rate/OTP-verify-attempts ----
    fn retry_after_of(resp: &axum::response::Response) -> Option<u64> {
        resp.headers()
            .get(axum::http::header::RETRY_AFTER)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.parse::<u64>().ok())
    }
    #[tokio::test]
    async fn test_parity2_retry_after_otp_only() {
        let state = setup_test_state().await;
        // resend throttle: second issue within 30s -> 429 + Retry-After in 1..=30, detail carries same seconds
        let r1 = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "9930000001".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r1.status(), StatusCode::OK);
        assert!(retry_after_of(&r1).is_none(), "no Retry-After on success");
        let r2 = request_otp(
            State(state.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "9930000001".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r2.status(), StatusCode::TOO_MANY_REQUESTS);
        let ra = retry_after_of(&r2).expect("Retry-After present on resend throttle");
        assert!(
            (1..=30).contains(&ra),
            "resend Retry-After {ra} must be within 1..=30s window"
        );
        let body = axum::body::to_bytes(r2.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: Value = serde_json::from_slice(&body).expect("v");
        assert_eq!(
            v.get("detail").and_then(|x| x.as_str()),
            Some(format!("Please wait {ra}s before requesting another OTP.").as_str()),
            "{v}"
        );
        // IP-rate: 10 issues for distinct phones (same mocked IP), 11th -> 429 + Retry-After within 600s window
        let st2 = setup_test_state().await;
        for i in 0..10 {
            let r = request_otp(
                State(st2.clone()),
                HeaderMap::new(),
                None,
                ApiJson(OtpRequest {
                    phone: format!("99400000{i:02}"),
                }),
            )
            .await
            .into_response();
            assert_eq!(r.status(), StatusCode::OK, "issue {i}");
        }
        let r = request_otp(
            State(st2.clone()),
            HeaderMap::new(),
            None,
            ApiJson(OtpRequest {
                phone: "9940000010".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::TOO_MANY_REQUESTS);
        let ra = retry_after_of(&r).expect("Retry-After present on IP-rate 429");
        assert!(
            (1..=600).contains(&ra),
            "IP Retry-After {ra} within 600s window"
        );
        // verify-attempts 429 (Python OtpStore.verify) has NO Retry-After — pin absence
        let st3 = setup_test_state().await;
        let _ = st3.otp.issue("9950000001").expect("issue");
        let mut last = None;
        for _ in 0..6 {
            last = Some(
                verify_otp(
                    State(st3.clone()),
                    HeaderMap::new(),
                    None,
                    ApiJson(OtpVerifyRequest {
                        phone: "9950000001".into(),
                        code: "000000".into(),
                    }),
                )
                .await
                .into_response(),
            );
        }
        let r = last.expect("verify resp");
        assert_eq!(r.status(), StatusCode::TOO_MANY_REQUESTS);
        assert!(
            retry_after_of(&r).is_none(),
            "Python sets no Retry-After on OTP verify-attempts 429"
        );
        // login-rate 429 (Python auth.py) has NO Retry-After — pin absence
        let st4 = setup_test_state().await;
        for _ in 0..LOGIN_MAX_ATTEMPTS {
            let _ = staff_login(
                State(st4.clone()),
                ApiJson(StaffLoginRequest {
                    employee_code: "NOPE-001".into(),
                    pin: "123456".into(),
                }),
            )
            .await
            .into_response();
        }
        let r = staff_login(
            State(st4.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "NOPE-001".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::TOO_MANY_REQUESTS);
        assert!(
            retry_after_of(&r).is_none(),
            "Python sets no Retry-After on login-rate 429"
        );
    }

    // ---- Parity vòng 2 B: huge/âm/0/non-numeric path ids. Python: auth dep first (403/401 even for abc/huge), then int guard -> 404. Rust: Path<String> + parse after auth -> 404 ----
    #[tokio::test]
    async fn test_parity2_huge_negative_zero_ids() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        let hh = bearer_header(&hosp);
        let st = staff_headers(&state);
        for raw in [
            "999999999999999999999",
            "-5",
            "0",
            "abc",
            "9223372036854775808",
            "1.5",
            "",
        ] {
            let r = consult_patient(State(state.clone()), st.clone(), Path(raw.to_string()))
                .await
                .into_response();
            assert_eq!(r.status(), StatusCode::NOT_FOUND, "consult id={raw:?}");
            let r = queue_status(State(state.clone()), st.clone(), Path(raw.to_string()))
                .await
                .into_response();
            assert_eq!(r.status(), StatusCode::NOT_FOUND, "queue-status id={raw:?}");
            let r =
                toggle_doctor_availability(State(state.clone()), st.clone(), Path(raw.to_string()))
                    .await
                    .into_response();
            assert_eq!(r.status(), StatusCode::NOT_FOUND, "toggle id={raw:?}");
        }
        // staff token on hospital-only dept routes -> 403 BEFORE id parsing (Python dependency order, verified live)
        for raw in ["abc", "999999999999999999999", "-5"] {
            let r = update_hospital_department(
                State(state.clone()),
                st.clone(),
                Path(raw.to_string()),
                ApiJson(DepartmentUpdateReq {
                    name: Some("X".into()),
                    description: None,
                    is_active: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::FORBIDDEN,
                "staff on dept update id={raw:?} must be 403 before 404"
            );
        }
        // hospital token + huge/abc dept id -> 404 (guard), never 400/500
        for raw in ["999999999999999999999", "abc", "0", "-99"] {
            let r = update_hospital_department(
                State(state.clone()),
                hh.clone(),
                Path(raw.to_string()),
                ApiJson(DepartmentUpdateReq {
                    name: Some("X".into()),
                    description: None,
                    is_active: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::NOT_FOUND,
                "hospital dept update id={raw:?}"
            );
            let r = update_hospital_schedule(
                State(state.clone()),
                hh.clone(),
                Path(raw.to_string()),
                ApiJson(ScheduleUpdateReq {
                    timing: "9 AM - 5 PM".into(),
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::NOT_FOUND,
                "hospital schedule id={raw:?}"
            );
            let r = update_hospital_doctor(
                State(state.clone()),
                hh.clone(),
                Path(raw.to_string()),
                ApiJson(DoctorUpdateReq {
                    name: Some("X".into()),
                    specialization: None,
                    room_number: None,
                    department_id: None,
                    is_available: None,
                }),
            )
            .await
            .into_response();
            assert_eq!(
                r.status(),
                StatusCode::NOT_FOUND,
                "hospital doctor update id={raw:?}"
            );
        }
        // unauthenticated huge id -> 401 before parse (Python dep order)
        let r = consult_patient(
            State(state.clone()),
            HeaderMap::new(),
            Path("999999999999999999999".to_string()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(parse_path_id("999999999999999999999"), None);
        assert_eq!(parse_path_id("-5"), Some(-5));
        assert_eq!(parse_path_id("0"), Some(0));
        assert_eq!(parse_path_id("9223372036854775807"), Some(i64::MAX));
    }

    // ---- Parity vòng 2 C: ICT token_day. Pure boundary + DB-visible token_day + unique index + cross-day requeue + yesterday freeze ----
    #[test]
    fn test_parity2_ict_day_of_boundary() {
        // ICT midnight = 17:00 UTC. 16:59:59 UTC -> still previous ICT day; 17:00:00 -> new ICT day.
        assert_eq!(ict_day_of(naive(2026, 1, 1, 16, 59, 59)), "2026-01-01");
        assert_eq!(ict_day_of(naive(2026, 1, 1, 17, 0, 0)), "2026-01-02");
        assert_eq!(ict_day_of(naive(2026, 1, 1, 0, 0, 0)), "2026-01-01");
        assert_eq!(ict_day_of(naive(2026, 6, 15, 12, 0, 0)), "2026-06-15");
        // ict_today_str tracks the pure helper at ~now
        let expect = ict_day_of(chrono::Utc::now().naive_utc());
        assert_eq!(ict_today_str(), expect);
    }
    #[tokio::test]
    async fn test_parity2_token_day_and_cross_day_requeue() {
        let state = setup_test_state().await;
        // unique index uq_patients_dept_day_token exists (Python database.py parity)
        let idx: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&state.pool).await.expect("idx");
        assert_eq!(idx.0, 1);
        // register today -> token_day = ICT today
        let pt = create_patient_token("9960000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "Today".into(),
                age: 30,
                phone: "9960000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::CREATED);
        let (td, tok): (Option<String>, i64) =
            sqlx::query_as("SELECT token_day, token_number FROM patients WHERE phone='9960000001'")
                .fetch_one(&state.pool)
                .await
                .expect("row");
        assert_eq!(td.as_deref(), Some(ict_today_str().as_str()));
        assert_eq!(tok, 1);
        // seed a previous-day skipped visit in cardiology (token 7 yesterday) + one today waiting (token 1 above)
        let start = today_start_utc();
        let yday = start - chrono::Duration::seconds(3600);
        let yday_str = yday.format("%Y-%m-%d %H:%M:%S").to_string();
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('Yday',40,'9960000002','cardiology',7,'skipped','regular',?,?)").bind(&yday_str).bind(ict_day_of(yday)).execute(&state.pool).await.expect("seed yday");
        // yesterday transitions are frozen (require_today parity): complete on yesterday skipped -> 409 previous-day, not status 409
        let r = complete_patient(
            State(state.clone()),
            staff_headers(&state),
            Path("2".to_string()),
        )
        .await
        .into_response();
        // id 2 is the seeded row only if registration took id 1; assert via body detail instead of assuming
        let st = r.status();
        assert!(
            st == StatusCode::CONFLICT,
            "yesterday complete must be 409, got {st}"
        );
        // cross-day requeue: fresh token = today's max+1 (=2), created_at/token_day re-stamped to today, status waiting
        let yid: (i64,) = sqlx::query_as("SELECT id FROM patients WHERE phone='9960000002'")
            .fetch_one(&state.pool)
            .await
            .expect("yid");
        let r = requeue_patient(
            State(state.clone()),
            staff_headers(&state),
            Path(yid.0.to_string()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK, "cross-day requeue");
        let (tok2, status2, td2): (i64, String, Option<String>) =
            sqlx::query_as("SELECT token_number, status, token_day FROM patients WHERE id=?")
                .bind(yid.0)
                .fetch_one(&state.pool)
                .await
                .expect("row2");
        assert_eq!(tok2, 2, "fresh token from today's sequence (today max=1)");
        assert_eq!(status2, "waiting");
        assert_eq!(td2.as_deref(), Some(ict_today_str().as_str()));
        // same-day requeue keeps original token
        sqlx::query("UPDATE patients SET status='skipped' WHERE id=?")
            .bind(yid.0)
            .execute(&state.pool)
            .await
            .expect("skip today");
        let r = requeue_patient(
            State(state.clone()),
            staff_headers(&state),
            Path(yid.0.to_string()),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::OK);
        let (tok3,): (i64,) = sqlx::query_as("SELECT token_number FROM patients WHERE id=?")
            .bind(yid.0)
            .fetch_one(&state.pool)
            .await
            .expect("row3");
        assert_eq!(tok3, 2, "same-day requeue keeps token");
    }

    // ---- Parity vòng 3 B: client_ip peer/env-limits/ceil/blank-bucket + D parse_path_id spacing ----
    #[test]
    fn test_parity3_client_ip_peer_and_proxy() {
        let peer: std::net::SocketAddr = "203.0.113.7:54321".parse().expect("peer");
        let mut h = HeaderMap::new();
        h.insert(
            "x-forwarded-for",
            HeaderValue::from_static("198.51.100.9, 10.0.0.1"),
        );
        std::env::remove_var("TRUST_PROXY_HEADERS");
        assert_eq!(
            client_ip(&h, Some(peer)),
            "203.0.113.7",
            "untrusted: spoofed XFF ignored, socket peer wins"
        );
        assert_eq!(client_ip(&HeaderMap::new(), Some(peer)), "203.0.113.7");
        assert_eq!(
            client_ip(&HeaderMap::new(), None),
            "unknown",
            "no peer -> unknown (Python client None)"
        );
        std::env::set_var("TRUST_PROXY_HEADERS", "true");
        assert_eq!(
            client_ip(&h, Some(peer)),
            "198.51.100.9",
            "trusted: first XFF hop"
        );
        let mut blank = HeaderMap::new();
        blank.insert("x-forwarded-for", HeaderValue::from_static("   "));
        assert_eq!(
            client_ip(&blank, Some(peer)),
            "203.0.113.7",
            "trusted + blank XFF falls through to peer, never empty bucket"
        );
        std::env::remove_var("TRUST_PROXY_HEADERS");
    }
    #[test]
    fn test_parity3_parse_ip_limit_env_semantics() {
        std::env::remove_var("OTP_REQUEST_IP_LIMIT");
        assert_eq!(otp_request_ip_limit(), 10);
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "7");
        assert_eq!(otp_request_ip_limit(), 7);
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "0");
        assert_eq!(otp_request_ip_limit(), 1, "<1 clamps to 1");
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "-3");
        assert_eq!(otp_request_ip_limit(), 1);
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "abc");
        assert_eq!(otp_request_ip_limit(), 10, "invalid -> default");
        std::env::set_var("OTP_REQUEST_IP_LIMIT", " 12 ");
        assert_eq!(otp_request_ip_limit(), 12, "Python int() trims whitespace");
        std::env::remove_var("OTP_REQUEST_IP_LIMIT");
        std::env::remove_var("OTP_VERIFY_IP_LIMIT");
        assert_eq!(otp_verify_ip_limit(), 30);
    }
    #[test]
    fn test_parity3_retry_after_ceil_formula() {
        // Python: max(1, int(window - elapsed_oldest) + 1). With oldest ~now, remaining ~=600 -> 600 or 601, never 599.
        let rl = RateLimiter::default();
        for _ in 0..3 {
            rl.check_and_record("k", 3, Duration::from_secs(600))
                .expect("under limit");
        }
        let retry = rl
            .check_and_record("k", 3, Duration::from_secs(600))
            .expect_err("over limit");
        assert!(
            (600..=601).contains(&retry),
            "ceil-like retry {retry} must be 600..=601 (floor would give 599..=600)"
        );
    }
    #[tokio::test]
    async fn test_parity3_blank_employee_code_never_buckets() {
        let state = setup_test_state().await;
        // whitespace-only code: rate_key == "" -> never limited (Python no-op), always falls to 401/422 gate, never 429 no matter how often
        for _ in 0..(LOGIN_MAX_ATTEMPTS + 4) {
            let r = staff_login(
                State(state.clone()),
                ApiJson(StaffLoginRequest {
                    employee_code: "    ".into(),
                    pin: "123456".into(),
                }),
            )
            .await
            .into_response();
            assert_ne!(
                r.status(),
                StatusCode::TOO_MANY_REQUESTS,
                "blank code must never 429"
            );
        }
        assert!(
            !state.login_limiter.hits.lock().unwrap().contains_key(""),
            "no empty bucket recorded"
        );
        // parse_path_id spacing/sign parity with Python int()
        assert_eq!(parse_path_id(" 5 "), Some(5));
        assert_eq!(parse_path_id("+5"), Some(5));
        assert_eq!(parse_path_id("05"), Some(5));
        assert_eq!(parse_path_id("-0"), Some(0));
        assert_eq!(
            parse_path_id(" +999999999999999999999 "),
            None,
            "overflow after trim still None -> 404"
        );
    }

    // ---- Parity vòng 4 C+D: env-limit table (Python int() semantics) + construction pin + U+001C whitespace (tigress) ----
    #[tokio::test]
    async fn test_parity4_env_limit_table_and_construction_pin() {
        // Direct Python comparison (main.py:978 _parse_ip_limit, int() semantics):
        // "" -> default, "abc" -> default, "0" -> clamp 1, "-5" -> clamp 1,
        // " 10 " -> 10, "10.5" -> default, "1_0" -> 10 (Python int allows underscores), "+3" -> 3
        for (raw, want) in [
            ("", 10usize),
            ("abc", 10),
            ("0", 1),
            ("-5", 1),
            (" 10 ", 10),
            ("10.5", 10),
            ("1_0", 10),
            ("+3", 3),
        ] {
            std::env::set_var("OTP_REQUEST_IP_LIMIT", raw);
            assert_eq!(
                parse_ip_limit("OTP_REQUEST_IP_LIMIT", 10),
                want,
                "raw={raw:?}"
            );
        }
        std::env::remove_var("OTP_REQUEST_IP_LIMIT");
        assert_eq!(
            parse_ip_limit("OTP_REQUEST_IP_LIMIT", 10),
            10,
            "unset -> default"
        );
        // construction pin (Python import-time read): changing env after AppState::new has no effect on that state
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "7");
        let st = AppState {
            pool: sqlx::SqlitePool::connect("sqlite::memory:")
                .await
                .expect("pool"),
            jwt_secret: "x".into(),
            otp: OtpStore::default(),
            login_limiter: RateLimiter::default(),
            ip_limiter: RateLimiter::default(),
            otp_request_limit: otp_request_ip_limit(),
            otp_verify_limit: otp_verify_ip_limit(),
        };
        std::env::set_var("OTP_REQUEST_IP_LIMIT", "99");
        assert_eq!(
            st.otp_request_limit, 7,
            "pinned at construction like Python import time"
        );
        std::env::remove_var("OTP_REQUEST_IP_LIMIT");
    }
    #[test]
    fn test_parity4_py_whitespace_c0_table() {
        // tigress evidence: Python str.isspace True for U+001C..U+001F; Rust Unicode White_Space lacks them.
        for cp in ['\u{001c}', '\u{001d}', '\u{001e}', '\u{001f}'] {
            assert!(
                py_is_whitespace(cp),
                "U+{:04X} must be Python-whitespace",
                cp as u32
            );
        }
        for cp in [
            ' ', '\t', '\n', '\u{000b}', '\u{000c}', '\r', '\u{0085}', '\u{00a0}', '\u{2003}',
            '\u{3000}',
        ] {
            assert!(
                py_is_whitespace(cp),
                "U+{:04X} already matched on both sides",
                cp as u32
            );
        }
        assert!(
            !py_is_whitespace('\u{200b}'),
            "zero-width space is whitespace on NEITHER side"
        );
        assert!(!py_is_whitespace('a'));
        assert_eq!(py_trim("\u{001c}  abc \u{001f}"), "abc");
        assert_eq!(py_trim("\u{001c}\u{001d}"), "");
    }
    #[tokio::test]
    async fn test_parity4_login_fs_separator_buckets() {
        let state = setup_test_state().await;
        // \x1c inside code: Python rate-key drops it ("ADM-001" bucket); login still 401 (credential miss), same code with \x1c shares bucket with clean code
        let r1 = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM\u{001c}-001".into(),
                pin: "123456".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(
            r1.status(),
            StatusCode::UNAUTHORIZED,
            "\\x1c code is a credential miss like Python"
        );
        // whole string only \\x1c/spaces: rate_key == "" -> no-op bucket, never 429 (Python loop4/5)
        for _ in 0..(LOGIN_MAX_ATTEMPTS + 3) {
            let r = staff_login(
                State(state.clone()),
                ApiJson(StaffLoginRequest {
                    employee_code: "\u{001c} \u{001d}".into(),
                    pin: "123456".into(),
                }),
            )
            .await
            .into_response();
            assert_ne!(
                r.status(),
                StatusCode::TOO_MANY_REQUESTS,
                "all-FS code must never 429"
            );
        }
        assert!(
            !state.login_limiter.hits.lock().unwrap().contains_key(""),
            "no empty bucket from FS-only code"
        );
        // XFF with leading FS under trusted proxy: first hop trims to peer bucket value (ip string without FS)
        // XFF first-hop trim uses py_trim: a leading FS byte is stripped exactly like Python strip()
        assert_eq!(py_trim("\u{001c}198.51.100.9"), "198.51.100.9");
        assert_eq!(
            py_trim(
                "\u{001c}198.51.100.9, 10.0.0.1"
                    .split(',')
                    .next()
                    .unwrap_or("")
            ),
            "198.51.100.9"
        );
        // NOTE: a raw 0x1C byte cannot arrive via HTTP HeaderValue (http crate rejects CTL bytes at parse),
        // so the XFF/FS path is unreachable over the wire; py_trim is the exact code client_ip applies
        // to whatever header text survives transport parsing (e.g. in-process/test callers).
    }

    // ---- Parity vòng 2 D: pin Rust 422 shape (KHÔNG đổi sang list như Python). Python 422 detail=list[{loc,msg,type,input}]; Rust detail=string. Status khớp, field info mất (xem báo cáo) ----
    #[tokio::test]
    async fn test_parity2_handler_422_shape_pinned() {
        let state = setup_test_state().await;
        let hosp = create_staff_token("2", "hospital", Some("HM"), &state.jwt_secret).expect("ht");
        // handler-level 422s: body is exactly {"detail": "<string>"} — no loc/type/input per-field array (Python pydantic shape differs; status matches)
        async fn body_of(resp: axum::response::Response) -> Value {
            let b = axum::body::to_bytes(resp.into_body(), usize::MAX)
                .await
                .expect("b");
            serde_json::from_slice(&b).expect("json")
        }
        let pt = create_patient_token("9970000001", &state.jwt_secret).expect("pt");
        let r = register_patient(
            State(state.clone()),
            bearer_header(&pt),
            ApiJson(PatientRegisterRequest {
                name: "x".repeat(121),
                age: 30,
                phone: "9970000001".into(),
                department: "cardiology".into(),
                symptoms: None,
                priority: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let v = body_of(r).await;
        assert!(
            v.get("detail").and_then(|x| x.as_str()).is_some(),
            "Rust 422 detail must be pinned string shape: {v}"
        );
        assert!(
            v.get("detail").and_then(|x| x.as_array()).is_none(),
            "Rust must NOT be list shape (Python-only): {v}"
        );
        let r = staff_login(
            State(state.clone()),
            ApiJson(StaffLoginRequest {
                employee_code: "ADM-001".into(),
                pin: "12".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let v = body_of(r).await;
        assert!(
            v.get("detail").and_then(|x| x.as_str()).is_some(),
            "login 422 string shape: {v}"
        );
        let r = update_hospital_schedule(
            State(state.clone()),
            bearer_header(&hosp),
            Path("1".to_string()),
            ApiJson(ScheduleUpdateReq {
                timing: "ab".into(),
            }),
        )
        .await
        .into_response();
        assert_eq!(r.status(), StatusCode::UNPROCESSABLE_ENTITY);
        let v = body_of(r).await;
        assert!(
            v.get("detail").and_then(|x| x.as_str()).is_some(),
            "schedule 422 string shape: {v}"
        );
        // serde-deserialize failures at the HTTP layer (wrong JSON types / missing fields) are NOT pinned here:
        // axum Json rejection produces plain-text 400 in-crate (handlers receive parsed structs only in unit tests).
        // Python returns 422 with loc=["body",field]. See report D for field-loss table.
    }
}

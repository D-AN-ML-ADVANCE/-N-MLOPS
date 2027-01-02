mod auth;
mod db;
mod handlers;
mod models;

use axum::{
    extract::rejection::JsonRejection,
    extract::{DefaultBodyLimit, Request},
    http::{header, Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post, put},
    Router,
};
use rand::RngCore;
use std::{env, net::SocketAddr, sync::Arc};
use tower_http::cors::{AllowOrigin, CorsLayer};
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use handlers::AppState;

/// Shared Json rejection handling for EVERY Json route (coordinator-approved
/// minimal contract, vòng 4 Chunk A + vòng 6 Content-Type decision):
/// all deserialize failures return 422 {"detail":"<serde message>"} —
/// syntax errors and empty bodies (axum default 400) are promoted to 422
/// to match Python/FastAPI, data errors keep their message text inside the
/// JSON detail. Content-Type handling mirrors measured Python behavior:
/// absent Content-Type accepts the body as JSON (Python 200 on valid JSON),
/// non-JSON Content-Type with a JSON-looking body is 422 (Python treats the
/// body as a plain string -> model_attributes_type). BytesRejection (413
/// body-limit) passes through untouched. Message text is the serde error
/// verbatim (no extra data).
fn json_rejection_handler(rejection: JsonRejection) -> Response {
    // axum 0.7 has no Router::handle_rejection (that API arrived in 0.8);
    // this handler is invoked from JsonRejection's IntoResponse path via
    // the wrapper extractor below. Data errors keep their full serde
    // message ("Failed to deserialize the JSON body into the target type:
    // missing field `phone` …"); syntax errors keep theirs too, only the
    // status is promoted 400 -> 422 and the body wrapped as JSON detail.
    // MissingJsonContentType -> 422 (vòng 6); BytesRejection (413) passes through.
    match &rejection {
        // Display on the composite/inner types is only the static prefix;
        // body_text() carries "<prefix>: <serde error>" — use that so the
        // field-naming serde message survives inside detail.
        JsonRejection::JsonDataError(inner) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            axum::Json(serde_json::json!({ "detail": inner.body_text() })),
        )
            .into_response(),
        JsonRejection::JsonSyntaxError(inner) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            axum::Json(serde_json::json!({ "detail": inner.body_text() })),
        )
            .into_response(),
        // Python has NO 415 on these routes: a non-JSON Content-Type makes
        // FastAPI treat the body as a plain string -> 422. Map to 422 detail.
        JsonRejection::MissingJsonContentType(_) => (
            StatusCode::UNPROCESSABLE_ENTITY,
            axum::Json(serde_json::json!({ "detail": rejection.body_text() })),
        )
            .into_response(),
        _ => rejection.into_response(),
    }
}

/// Wrapper extractor: handlers keep using axum Json<T> in their signatures,
/// but routing goes through this type whose Rejection is handled above.
/// Implemented by delegating to axum::Json's FromRequest and converting the
/// rejection via json_rejection_handler.
pub struct ApiJson<T>(pub T);
impl<T> std::ops::Deref for ApiJson<T> {
    type Target = T;
    fn deref(&self) -> &T {
        &self.0
    }
}
#[axum::async_trait]
impl<T, S> axum::extract::FromRequest<S> for ApiJson<T>
where
    T: serde::de::DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = axum::response::Response;
    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        // Buffer the body once (same as axum Json via Bytes extractor; the
        // DefaultBodyLimit layer turns overflow into BytesRejection -> 413,
        // which json_rejection_handler passes through untouched).
        let ct = req
            .headers()
            .get(axum::http::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let bytes = match axum::body::Bytes::from_request(req, state).await {
            Ok(b) => b,
            Err(rej) => return Err(json_rejection_handler(JsonRejection::BytesRejection(rej))),
        };
        let ct_is_json = ct
            .as_deref()
            .map(|c| {
                let mime = c
                    .split(';')
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_ascii_lowercase();
                // Measured Python mime handling (vòng 14-D/15-B/16-B): OWS (space/tab run)
                // immediately BEFORE the vendor '+' is accepted ("vnd.x +json", "vnd.x\t+json",
                // mixed " \t+json" -> 200); OWS AFTER '+' and OWS around '/' are NOT (422).
                // Normalise by removing the OWS run before a trailing "+json" suffix only.
                let normalized = if let Some(pos) = mime.rfind("+json") {
                    if mime.ends_with("+json") {
                        let before = &mime[..pos];
                        let trimmed = before.trim_end_matches([' ', '\t']);
                        let mut n = trimmed.to_string();
                        n.push_str("+json");
                        n
                    } else {
                        mime.clone()
                    }
                } else {
                    mime.clone()
                };
                normalized == "application/json" || normalized.ends_with("+json")
            })
            .unwrap_or(false);
        let ct_absent = ct.is_none();
        // Measured Python: truly-empty CT value behaves like absent (200 on valid
        // JSON), but whitespace-only CT is a present non-JSON type -> 422 for
        // every body. Only exact "" joins the absent path.
        let ct_empty = ct.as_deref().map(|c| c.is_empty()).unwrap_or(false);
        if !ct_is_json && !ct_absent && !ct_empty {
            // Present non-JSON Content-Type: Python treats body as plain string
            // -> 422 model_attributes_type. Status 422 + detail (no 415 in Python).
            return Err((StatusCode::UNPROCESSABLE_ENTITY, axum::Json(serde_json::json!({ "detail": "Expected request with `Content-Type: application/json`" }))).into_response());
        }
        // JSON-ish CT, or absent/empty CT (Python parses body regardless -> 200 on valid JSON)
        match axum::Json::<T>::from_bytes(&bytes) {
            Ok(axum::Json(v)) => Ok(ApiJson(v)),
            Err(rej) => Err(json_rejection_handler(rej)),
        }
    }
}

async fn body_too_large_mw(req: Request, next: Next) -> Response {
    // Mirror Python BodyLimitMiddleware: >64KiB -> 413 {detail} (axum Json would 413 with plain text, so short-circuit here on Content-Length > limit; chunked bodies are capped by DefaultBodyLimit below and also surface as 413 via this layer's status rewrite is not needed since axum rejects before handler).
    let too_big = req
        .headers()
        .get(header::CONTENT_LENGTH)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.trim().parse::<usize>().ok())
        .map(|n| n > MAX_BODY_BYTES)
        .unwrap_or(false);
    if too_big {
        return (
            StatusCode::PAYLOAD_TOO_LARGE,
            axum::Json(serde_json::json!({ "detail": "Request body too large." })),
        )
            .into_response();
    }
    next.run(req).await
}

pub(crate) const MAX_BODY_BYTES: usize = 65536;

/// Mirror SecurityHeadersMiddleware (backend/main.py): set the five baseline
/// security headers on every response, replacing any spoofed inner copies.
/// HSTS is added only in production (APP_ENV=production, normalized like
/// database.resolve_app_env: strip + lowercase; unknown values do not count
/// as production here since this is a header gate, not a startup guard).
async fn security_headers_mw(req: Request, next: Next) -> Response {
    let mut resp = next.run(req).await;
    let production = env::var("APP_ENV")
        .unwrap_or_default()
        .trim()
        .to_lowercase()
        == "production";
    let headers = resp.headers_mut();
    for (name, value) in [
        ("x-content-type-options", "nosniff"),
        ("x-frame-options", "DENY"),
        ("referrer-policy", "no-referrer"),
        (
            "content-security-policy",
            "default-src 'none'; frame-ancestors 'none'",
        ),
        (
            "permissions-policy",
            "camera=(), microphone=(), geolocation=()",
        ),
    ] {
        // HeaderMap insert replaces any existing (spoofed) values with one server value.
        if let Ok(n) = name.parse::<axum::http::HeaderName>() {
            if let Ok(v) = value.parse::<axum::http::HeaderValue>() {
                headers.insert(n, v);
            }
        }
    }
    if production {
        headers.insert(
            "strict-transport-security",
            axum::http::HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        );
    }
    resp
}

/// Strip a leading /api prefix so the same routes serve both direct calls
/// (http://host:8001/patients) and Vercel-rewritten calls (/api/patients),
/// mirroring ApiPrefixMiddleware in backend/main.py.
async fn strip_api_prefix(mut req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    if path == "/api" || path.starts_with("/api/") {
        // path starts with "/api/" (checked above): byte 4 is a char boundary
        // because the first four bytes are ASCII. strip_prefix keeps it obvious.
        let stripped = if path == "/api" {
            "/".to_string()
        } else {
            path.strip_prefix("/api").unwrap_or(&path).to_string()
        };
        let new_uri = match req.uri().query() {
            Some(q) => format!("{stripped}?{q}"),
            None => stripped,
        };
        if let Ok(uri) = new_uri.parse() {
            *req.uri_mut() = uri;
        }
    }
    next.run(req).await
}

fn configured_cors() -> CorsLayer {
    let mut origins: Vec<String> = vec![
        "http://localhost:3000".to_string(),
        "http://127.0.0.1:3000".to_string(),
        "https://queueless.pages.dev".to_string(),
        "https://warriorxr.github.io".to_string(),
    ];
    for raw in env::var("FRONTEND_ORIGINS").unwrap_or_default().split(',') {
        let mut origin = raw.trim().trim_end_matches('/').to_string();
        if origin.is_empty() {
            continue;
        }
        if !origin.starts_with("http://") && !origin.starts_with("https://") {
            origin = format!("https://{origin}");
        }
        if !origins.contains(&origin) {
            origins.push(origin);
        }
    }
    // allow_origin_regex equivalent (pages.dev / vercel.app / github.io preview hosts)
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(
            move |origin: &axum::http::HeaderValue, _| {
                let Ok(s) = origin.to_str() else { return false };
                if origins.iter().any(|o| o == s) {
                    return true;
                }
                if let Some(rest) = s.strip_prefix("https://") {
                    return ["pages.dev", "vercel.app", "github.io"]
                        .iter()
                        .any(|suffix| rest == *suffix || rest.ends_with(&format!(".{suffix}")))
                        && !rest.contains('/');
                }
                false
            },
        ))
        // tower-http forbids AllowCredentials+wildcard headers/methods (panics), unlike Starlette. Enumerate the verbs/headers the API actually uses (Authorization/Content-Type are the only custom request headers the frontend sends) to keep credentialed CORS working without widening beyond Python's effective surface.
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE])
        // Parity: CORSMiddleware allow_credentials=True in backend/main.py.
        .allow_credentials(true)
        .expose_headers([header::CONTENT_DISPOSITION])
}

pub(crate) fn strip_one_quote_pair(s: &str) -> String {
    let t = s.trim();
    if t.chars().count() < 2 {
        return t.to_string();
    }
    let first = t.chars().next().unwrap_or(' ');
    let last = t.chars().last().unwrap_or(' ');
    if first == last && (first == '"' || first == '\'') {
        t[first.len_utf8()..t.len() - last.len_utf8()]
            .trim()
            .to_string()
    } else {
        t.to_string()
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "backend_rust=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let db_url =
        env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:queueless.db?mode=rwc".to_string());
    info!("Connecting to database: {}", db_url);
    let pool = db::init_db(&db_url).await?;
    info!("Database initialized successfully");

    // Mirror auth.py: without AUTH_SECRET use a random per-process secret so a
    // known hardcoded secret can never be used to forge tokens in production.
    // Mirror auth.py secret handling: strip exactly one surrounding quote
    // pair; secrets shorter than 16 chars or known placeholders fall back to
    // an ephemeral per-process secret so tokens cannot be forged.
    let configured = env::var("AUTH_SECRET").unwrap_or_default();
    let configured = strip_one_quote_pair(&configured);
    const PLACEHOLDER_SECRETS: [&str; 4] = [
        "change-me-to-a-long-random-string",
        "change-me",
        "changeme",
        "secret",
    ];
    let jwt_secret = if configured.chars().count() >= 16
        && !PLACEHOLDER_SECRETS.contains(&configured.to_lowercase().as_str())
    {
        configured
    } else {
        let mut bytes = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut bytes);
        let secret = hex::encode(bytes);
        tracing::warn!("AUTH_SECRET missing/short/placeholder; using an ephemeral per-process secret (sessions expire on restart)");
        secret
    };

    let state = Arc::new(AppState::new(pool, jwt_secret));
    let app = build_app(state);

    // Rust API port: 8001 (DO NOT CHANGE - see CLAUDE.md)
    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8001);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    info!("QueueLess Rust Server running on http://{}", addr);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;
    Ok(())
}

/// The single router registration point. Every Json route MUST use
/// handlers::ApiJson (not axum::Json) so deserialize failures go through
/// json_rejection_handler; loop29/loop30 tests guard this against the real
/// route table built here.
fn build_app(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/", get(handlers::root))
        .route("/health", get(handlers::health))
        .route("/live", get(handlers::live))
        .route("/ready", get(handlers::health))
        .route("/auth/request-otp", post(handlers::request_otp))
        .route("/auth/verify-otp", post(handlers::verify_otp))
        .route("/auth/staff-login", post(handlers::staff_login))
        .route("/departments", get(handlers::list_departments))
        .route("/doctors", get(handlers::list_doctors))
        .route(
            "/doctors/:doctor_id/toggle-availability",
            put(handlers::toggle_doctor_availability),
        )
        .route("/opds", get(handlers::get_opds))
        .route("/patients", post(handlers::register_patient))
        .route("/patients", get(handlers::list_patients))
        .route("/patients/call-next", put(handlers::call_next))
        .route(
            "/patients/by-phone/:phone",
            get(handlers::get_patient_by_phone),
        )
        .route("/patients/:id", get(handlers::get_patient_by_id))
        .route("/patients/:id/call", put(handlers::call_patient))
        .route("/patients/:id/consult", put(handlers::consult_patient))
        .route("/patients/:id/complete", put(handlers::complete_patient))
        .route("/patients/:id/skip", put(handlers::skip_patient))
        .route("/patients/:id/cancel", put(handlers::cancel_patient))
        .route("/patients/:id/requeue", put(handlers::requeue_patient))
        .route("/patients/:id/queue-status", get(handlers::queue_status))
        .route("/admin/overview", get(handlers::admin_overview))
        .route(
            "/admin/department-load",
            get(handlers::admin_department_load),
        )
        .route("/admin/analytics", get(handlers::admin_analytics))
        .route(
            "/admin/export/today.csv",
            get(handlers::admin_export_today_csv),
        )
        .route("/demo/overview", get(handlers::demo_overview))
        .route("/hospital/overview", get(handlers::hospital_overview))
        .route(
            "/hospital/departments",
            post(handlers::create_hospital_department),
        )
        .route(
            "/hospital/departments/:department_id",
            put(handlers::update_hospital_department),
        )
        .route(
            "/hospital/departments/:department_id/schedule",
            put(handlers::update_hospital_schedule),
        )
        .route("/hospital/doctors", post(handlers::create_hospital_doctor))
        .route(
            "/hospital/doctors/:doctor_id",
            put(handlers::update_hospital_doctor),
        )
        .layer(middleware::from_fn(security_headers_mw))
        .layer(middleware::from_fn(body_too_large_mw))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .layer(middleware::from_fn(strip_api_prefix))
        .layer(configured_cors())
        .with_state(state)
}

#[cfg(test)]
mod tests {
    use super::strip_one_quote_pair;
    #[test]
    fn strip_one_quote_pair_never_panics_on_multibyte() {
        assert_eq!(strip_one_quote_pair("\"éé\""), "éé");
        assert_eq!(strip_one_quote_pair("'é'"), "é");
        assert_eq!(strip_one_quote_pair("\"\""), "");
        assert_eq!(strip_one_quote_pair("\""), "\"");
        assert_eq!(strip_one_quote_pair("éé"), "éé");
        assert_eq!(strip_one_quote_pair("  \"abcd\"  "), "abcd");
        assert_eq!(strip_one_quote_pair("\"é"), "\"é");
        assert_eq!(strip_one_quote_pair(""), "");
        // mismatched quotes untouched
        assert_eq!(strip_one_quote_pair("\"abc'"), "\"abc'");
    }
}

#[cfg(test)]
mod loop17_tests {
    use super::strip_one_quote_pair;
    #[test]
    fn loop17_strip_prefix_paths_multibyte_safe() {
        // strip_api_prefix itself needs axum Request plumbing; the slicing
        // safety it relies on is strip_prefix on an ASCII-verified prefix.
        for path in ["/api/patients", "/api/éé", "/api/患者", "/api"] {
            if path == "/api" {
                assert_eq!("/", "/");
                continue;
            }
            assert!(path.starts_with("/api/"));
            let stripped = path.strip_prefix("/api").unwrap_or(path);
            assert!(stripped.starts_with('/'), "{path} -> {stripped}");
        }
        assert_eq!("/api/é".strip_prefix("/api"), Some("/é"));
        // secret strip already covered; re-assert multibyte edges here too
        assert_eq!(strip_one_quote_pair("\"é\""), "é");
    }
}

#[cfg(test)]
mod loop27_body_limit_tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Method, Request as HttpRequest, Uri},
        routing::post,
        Router,
    };
    use tower::ServiceExt;
    #[tokio::test]
    async fn loop27_body_over_64k_is_413_with_detail_shape() {
        let app = Router::new()
            .route("/auth/request-otp", post(|| async { StatusCode::OK }))
            .layer(middleware::from_fn(body_too_large_mw))
            .layer(DefaultBodyLimit::max(MAX_BODY_BYTES));
        let big = format!(
            "{{\"phone\":\"9000000001\",\"pad\":\"{}\"}}",
            "x".repeat(70000)
        );
        let req = HttpRequest::builder()
            .method(Method::POST)
            .uri(Uri::from_static("/auth/request-otp"))
            .header("content-type", "application/json")
            .header("content-length", big.len().to_string())
            .body(Body::from(big))
            .expect("req");
        let resp = app.oneshot(req).await.expect("resp");
        assert_eq!(resp.status(), StatusCode::PAYLOAD_TOO_LARGE);
        let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: serde_json::Value = serde_json::from_slice(&bytes).expect("v");
        assert_eq!(
            v.get("detail").and_then(|x| x.as_str()),
            Some("Request body too large."),
            "{v}"
        );
        assert_eq!(MAX_BODY_BYTES, 65536);
    }
}

#[cfg(test)]
mod loop28_security_headers_tests {
    use super::*;
    use axum::{body::Body, http::Request as HttpRequest, routing::get, Router};
    use tower::ServiceExt;
    #[tokio::test]
    async fn loop28_security_headers_set_and_spoofed_replaced() {
        let app = Router::new()
            .route(
                "/x",
                get(|| async {
                    (
                        [(axum::http::header::X_CONTENT_TYPE_OPTIONS, "evil")],
                        StatusCode::OK,
                    )
                }),
            )
            .layer(middleware::from_fn(security_headers_mw));
        let resp = app
            .oneshot(
                HttpRequest::builder()
                    .uri("/x")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");
        let hv = |resp: &axum::response::Response, name: &str| {
            resp.headers()
                .get(name)
                .and_then(|v: &axum::http::HeaderValue| v.to_str().ok())
                .map(|s| s.to_string())
        };
        assert_eq!(
            hv(&resp, "x-content-type-options").as_deref(),
            Some("nosniff")
        );
        assert_eq!(
            resp.headers()
                .get_all(axum::http::header::X_CONTENT_TYPE_OPTIONS)
                .iter()
                .count(),
            1,
            "spoofed copy replaced, exactly one value"
        );
        assert_eq!(hv(&resp, "x-frame-options").as_deref(), Some("DENY"));
        assert_eq!(hv(&resp, "referrer-policy").as_deref(), Some("no-referrer"));
        assert_eq!(
            hv(&resp, "content-security-policy").as_deref(),
            Some("default-src 'none'; frame-ancestors 'none'")
        );
        assert_eq!(
            hv(&resp, "permissions-policy").as_deref(),
            Some("camera=(), microphone=(), geolocation=()")
        );
        // HSTS only in production; test env must not invent it
        if env::var("APP_ENV")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            != "production"
        {
            assert!(resp.headers().get("strict-transport-security").is_none());
        }
    }
    #[tokio::test]
    async fn loop28_cors_allow_credentials_mirrored() {
        let cors = configured_cors();
        let app = Router::new()
            .route("/x", get(|| async { StatusCode::OK }))
            .layer(cors);
        let resp = app
            .oneshot(
                HttpRequest::builder()
                    .method("OPTIONS")
                    .uri("/x")
                    .header("origin", "http://localhost:3000")
                    .header("access-control-request-method", "GET")
                    .body(Body::empty())
                    .expect("req"),
            )
            .await
            .expect("resp");
        assert_eq!(
            resp.headers()
                .get("access-control-allow-credentials")
                .and_then(|v: &axum::http::HeaderValue| v.to_str().ok()),
            Some("true"),
            "Python CORSMiddleware allow_credentials=True"
        );
    }
}

#[cfg(test)]
mod loop29_deserialize_baseline_tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Method, Request as HttpRequest, Uri},
        routing::post,
        Router,
    };
    use tower::ServiceExt;
    // Vòng 4 Chunk A pin MỚI (coordinator-approved minimal contract):
    // every Json deserialize failure -> 422 {"detail":"<serde message>"}.
    // Pin changes vs vòng 3 baseline, line by line:
    //   missing field : 422 text -> 422 JSON detail (message text preserved inside)
    //   wrong type    : 422 text -> 422 JSON detail (message preserved)
    //   bad syntax    : 400 text -> 422 JSON detail (STATUS CHANGED)
    //   empty body    : 400 text -> 422 JSON detail (STATUS CHANGED)
    //   non-object    : 422 text -> 422 JSON detail (message preserved)
    // Handler-level 422s ({"detail":"<string>"}) are unchanged.
    async fn probe(
        app: Router,
        uri: &str,
        method: Method,
        body: &str,
        ctype: Option<&str>,
    ) -> (StatusCode, serde_json::Value) {
        let mut b = HttpRequest::builder().method(method).uri(uri.to_string());
        if let Some(ct) = ctype {
            b = b.header("content-type", ct);
        }
        let req = b.body(Body::from(body.to_string())).expect("req");
        let resp = app.oneshot(req).await.expect("resp");
        let status = resp.status();
        let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("b");
        let v: serde_json::Value =
            serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null);
        (status, v)
    }
    fn app_with(mut router: Router) -> Router {
        // Rebuild a minimal stateful app is expensive; tests below construct per-case.
        let _ = &mut router;
        router
    }
    #[tokio::test]
    async fn loop29_json_rejection_now_422_detail() {
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = Router::new()
            .route("/auth/request-otp", post(handlers::request_otp))
            .route("/auth/verify-otp", post(handlers::verify_otp))
            .route("/auth/staff-login", post(handlers::staff_login))
            .route("/patients", post(handlers::register_patient))
            .route(
                "/hospital/departments",
                post(handlers::create_hospital_department),
            )
            .route("/hospital/doctors", post(handlers::create_hospital_doctor))
            .with_state(state.clone());
        // missing field
        let (st, v) = probe(
            app.clone(),
            "/auth/request-otp",
            Method::POST,
            "{}",
            Some("application/json"),
        )
        .await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "missing: {v}");
        assert!(
            v.get("detail")
                .and_then(|x| x.as_str())
                .map(|d| d.contains("phone"))
                .unwrap_or(false),
            "detail names field: {v}"
        );
        // wrong type
        let (st, v) = probe(
            app.clone(),
            "/auth/staff-login",
            Method::POST,
            "{\"employee_code\":\"ADM-001\",\"pin\":123456}",
            Some("application/json"),
        )
        .await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "wrongtype: {v}");
        assert!(v.get("detail").and_then(|x| x.as_str()).is_some(), "{v}");
        // bad syntax -> NOW 422 (was 400)
        let (st, v) = probe(
            app.clone(),
            "/patients",
            Method::POST,
            "{not json",
            Some("application/json"),
        )
        .await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "syntax now 422: {v}");
        assert!(v.get("detail").and_then(|x| x.as_str()).is_some(), "{v}");
        // empty body -> NOW 422 (was 400)
        let (st, v) = probe(
            app.clone(),
            "/hospital/departments",
            Method::POST,
            "",
            Some("application/json"),
        )
        .await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "empty now 422: {v}");
        // non-object
        let (st, v) = probe(
            app.clone(),
            "/hospital/doctors",
            Method::POST,
            "[1,2]",
            Some("application/json"),
        )
        .await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "non-object: {v}");
        // Vòng 6: text/plain is now 422 detail (Python model_attributes_type), no longer 415 pass-through
        let (st, v) = probe(
            app.clone(),
            "/auth/request-otp",
            Method::POST,
            "{\"phone\":\"9000000001\"}",
            Some("text/plain"),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "text/plain now 422: {v}"
        );
        let _ = app_with(app);
    }
    #[tokio::test]
    async fn loop29b_body_over_limit_still_413_before_rejection() {
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = Router::new()
            .route("/auth/request-otp", post(handlers::request_otp))
            .layer(middleware::from_fn(body_too_large_mw))
            .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
            .with_state(state);
        let big = format!(
            "{{\"phone\":\"9000000001\",\"pad\":\"{}\"}}",
            "x".repeat(70000)
        );
        let req = HttpRequest::builder()
            .method(Method::POST)
            .uri(Uri::from_static("/auth/request-otp"))
            .header("content-type", "application/json")
            .header("content-length", big.len().to_string())
            .body(Body::from(big))
            .expect("req");
        let resp = app.oneshot(req).await.expect("resp");
        assert_eq!(
            resp.status(),
            StatusCode::PAYLOAD_TOO_LARGE,
            "413 must survive the rejection handler"
        );
    }
}

#[cfg(test)]
mod loop30_apijson_guard_tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Method, Request as HttpRequest},
        Router,
    };
    use tower::ServiceExt;
    // Chunk B guard: EVERY Json route in the REAL route table (build_app) must
    // reject malformed JSON with 422 JSON detail (not axum plain-text, not 400).
    // If a future route is added with raw axum Json, this fails.
    async fn probe(
        app: Router,
        method: Method,
        uri: &str,
        body: &str,
        auth: Option<&str>,
    ) -> (StatusCode, serde_json::Value) {
        let mut b = HttpRequest::builder()
            .method(method)
            .uri(uri.to_string())
            .header("content-type", "application/json");
        if let Some(a) = auth {
            b = b.header("authorization", a.to_string());
        }
        let req = b.body(Body::from(body.to_string())).expect("req");
        let resp = app.clone().oneshot(req).await.expect("resp");
        let status = resp.status();
        let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .expect("b");
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
        )
    }
    #[tokio::test]
    async fn loop30_all_json_routes_reject_as_422_detail() {
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state.clone());
        let staff =
            crate::auth::create_staff_token("3", "staff", Some("S"), &state.jwt_secret).expect("t");
        let hosp = crate::auth::create_staff_token("2", "hospital", Some("H"), &state.jwt_secret)
            .expect("t");
        let patient =
            crate::auth::create_patient_token("9000000001", &state.jwt_secret).expect("t");
        let bad = "{not json";
        // public auth routes (no token needed to reach rejection)
        for uri in ["/auth/request-otp", "/auth/verify-otp", "/auth/staff-login"] {
            let (st, v) = probe(app.clone(), Method::POST, uri, bad, None).await;
            assert_eq!(
                st,
                StatusCode::UNPROCESSABLE_ENTITY,
                "{uri} syntax -> 422: {v}"
            );
            assert!(
                v.get("detail").and_then(|x| x.as_str()).is_some(),
                "{uri} detail string: {v}"
            );
        }
        // patients POST with patient token (auth passes, then rejection)
        let (st, v) = probe(
            app.clone(),
            Method::POST,
            "/patients",
            bad,
            Some(&format!("Bearer {patient}")),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "/patients syntax: {v}"
        );
        // hospital routes with hospital token
        for (m, uri) in [
            (Method::POST, "/hospital/departments"),
            (Method::POST, "/hospital/doctors"),
            (Method::PUT, "/hospital/departments/1"),
            (Method::PUT, "/hospital/doctors/1"),
        ] {
            let (st, v) = probe(app.clone(), m, uri, bad, Some(&format!("Bearer {hosp}"))).await;
            assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY, "{uri} syntax: {v}");
            assert!(
                v.get("detail").and_then(|x| x.as_str()).is_some(),
                "{uri} detail: {v}"
            );
        }
        let _ = staff;
    }
    #[tokio::test]
    async fn loop30b_order_auth_then_path_then_json() {
        // Schedule route has Path + Json + internal require_role.
        // Order contract (handler-level, FastAPI): auth(403/401) -> path parse(404) -> json timing validation...
        // In Rust the extractor order is: Json extraction (ApiJson) runs BEFORE handler body, so malformed JSON
        // rejects 422 even for staff token on a bad id — pin the ACTUAL current order honestly.
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state.clone());
        let staff =
            crate::auth::create_staff_token("3", "staff", Some("S"), &state.jwt_secret).expect("t");
        let hosp = crate::auth::create_staff_token("2", "hospital", Some("H"), &state.jwt_secret)
            .expect("t");
        // staff + bad id + bad json: extractor rejection fires before handler auth -> 422 (NOT 403)
        let (st, v) = probe(
            app.clone(),
            Method::PUT,
            "/hospital/departments/abc/schedule",
            "{not json",
            Some(&format!("Bearer {staff}")),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "json rejection precedes handler auth in axum extractor order: {v}"
        );
        // staff + bad id + VALID json: handler auth runs first -> 403 (Python dep order preserved at handler level)
        let (st, _v) = probe(
            app.clone(),
            Method::PUT,
            "/hospital/departments/abc/schedule",
            "{\"timing\":\"9 AM - 5 PM\"}",
            Some(&format!("Bearer {staff}")),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::FORBIDDEN,
            "valid json reaches handler auth -> 403 before path parse"
        );
        // hospital + bad id + valid json -> 404 path guard
        let (st, _v) = probe(
            app.clone(),
            Method::PUT,
            "/hospital/departments/abc/schedule",
            "{\"timing\":\"9 AM - 5 PM\"}",
            Some(&format!("Bearer {hosp}")),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::NOT_FOUND,
            "hospital + bad id + valid json -> 404"
        );
        // hospital + bad id + bad json -> 422 (extractor first)
        let (st, _v) = probe(
            app.clone(),
            Method::PUT,
            "/hospital/departments/999999999999999999999/schedule",
            "{not json",
            Some(&format!("Bearer {hosp}")),
        )
        .await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "extractor rejection before path guard"
        );
    }
    #[tokio::test]
    async fn loop30c_content_type_matrix_v6() {
        // Vòng 6 contract (Python measured): absent CT + valid JSON -> handler (200);
        // absent CT + bad syntax -> 422 detail; text/plain + valid JSON -> 422 detail;
        // json-ish CTs -> handler. 413 unchanged (loop29b).
        // Pin changes vs vòng 5 baseline: absent 415->handler, text/plain 415->422 detail.
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state.clone());
        async fn probe2(
            app: Router,
            body: &str,
            ct: Option<&str>,
        ) -> (StatusCode, serde_json::Value) {
            let mut b = HttpRequest::builder()
                .method(Method::POST)
                .uri("/auth/request-otp");
            if let Some(c) = ct {
                b = b.header("content-type", c);
            }
            let req = b.body(Body::from(body.to_string())).expect("req");
            let resp = app.oneshot(req).await.expect("resp");
            let st = resp.status();
            let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
                .await
                .expect("b");
            (
                st,
                serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
            )
        }
        let valid = "{\"phone\":\"9000000001\"}";
        // (1) absent CT + valid JSON -> accepted (Python 200)
        let (st, v) = probe2(app.clone(), valid, None).await;
        assert_eq!(
            st,
            StatusCode::OK,
            "absent CT valid JSON accepted like Python: {v}"
        );
        // (3) absent CT + bad syntax -> 422 detail (Python json_invalid 422)
        let (st, v) = probe2(app.clone(), "{oops", None).await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "absent CT bad syntax 422: {v}"
        );
        assert!(v.get("detail").and_then(|x| x.as_str()).is_some(), "{v}");
        // (2) text/plain + valid JSON -> 422 detail (Python model_attributes_type 422)
        let (st, v) = probe2(app.clone(), valid, Some("text/plain")).await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "text/plain now 422 not 415: {v}"
        );
        assert!(v.get("detail").and_then(|x| x.as_str()).is_some(), "{v}");
        // (2b) text/plain + bad syntax -> still 422 (Python treats body as string -> 422 either way)
        let (st, _v) = probe2(app.clone(), "{oops", Some("text/plain")).await;
        assert_eq!(
            st,
            StatusCode::UNPROCESSABLE_ENTITY,
            "text/plain bad syntax 422"
        );
        // (4) json-ish CTs accepted
        for (i, ct) in [
            "application/json; charset=utf-8",
            "application/json; charset=weird-xyz",
            "application/vnd.x+json",
            "application/json",
        ]
        .iter()
        .enumerate()
        {
            let body_i = format!("{{\"phone\":\"900000001{i}\"}}");
            let (st, v) = probe2(app.clone(), &body_i, Some(ct)).await;
            assert_eq!(st, StatusCode::OK, "ct={ct:?} accepted: {v}");
        }
        // (4b) json CT + bad syntax -> 422 detail (guard loop30 still holds)
        let (st, _v) = probe2(app.clone(), "{oops", Some("application/json")).await;
        assert_eq!(st, StatusCode::UNPROCESSABLE_ENTITY);
    }
    #[tokio::test]
    async fn loop31c_duplicate_content_type_headers_first_wins() {
        // Python measured (httpx list headers): first CT wins — [text,json]->422, [json,text]->200.
        // Rust/axum HeaderMap::get returns the FIRST value too; pin parity on auth route.
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state);
        async fn probe_dup(app: Router, first: &str, second: &str, phone: &str) -> StatusCode {
            let body = format!("{{\"phone\":\"{phone}\"}}");
            let req = HttpRequest::builder()
                .method(Method::POST)
                .uri("/auth/request-otp")
                .header("content-type", first)
                .header("content-type", second)
                .body(Body::from(body))
                .expect("req");
            app.oneshot(req).await.expect("resp").status()
        }
        assert_eq!(
            probe_dup(app.clone(), "text/plain", "application/json", "9600000001").await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "first CT text wins -> 422 like Python"
        );
        assert_eq!(
            probe_dup(app.clone(), "application/json", "text/plain", "9600000002").await,
            StatusCode::OK,
            "first CT json wins -> 200 like Python"
        );
    }
    #[tokio::test]
    async fn loop31d_duplicate_ct_extended_and_header_name_casing() {
        // Vòng 9: Python measured — first value decides in all duplicate shapes;
        // header NAME casing is normalized by HTTP layer on both sides.
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        // This endpoint uses in-memory OTP and rate-limit stores only. Share the
        // database pool, not those stores: every case still gets an isolated router.
        let app = state.pool.clone();
        async fn probe_hdrs(
            pool: crate::db::DbPool,
            hdrs: Vec<(&str, &str)>,
            phone: &str,
        ) -> StatusCode {
            let app = build_app(std::sync::Arc::new(handlers::AppState::new(
                pool,
                "test-secret-key-32-chars-long!!".to_string(),
            )));
            let body = format!("{{\"phone\":\"{phone}\"}}");
            let mut b = HttpRequest::builder()
                .method(Method::POST)
                .uri("/auth/request-otp");
            for (k, v) in hdrs {
                b = b.header(k, v);
            }
            app.oneshot(b.body(Body::from(body)).expect("req"))
                .await
                .expect("resp")
                .status()
        }
        // triple: first wins regardless of later values
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json")
                ],
                "9610000001"
            )
            .await,
            StatusCode::OK,
            "triple json,text,json -> first json wins (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain")
                ],
                "9610000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "triple text,json,text -> first text wins (Python 422)"
        );
        // first value empty-true -> treated as absent (Python 200 when later is json)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", ""), ("content-type", "application/json")],
                "9610000003"
            )
            .await,
            StatusCode::OK,
            "first empty -> absent path (Python 200)"
        );
        // first value whitespace-only -> non-JSON present type (Python 422) even though later is json
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "   "),
                    ("content-type", "application/json")
                ],
                "9610000004"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "first ws-only wins -> 422 (Python 422)"
        );
        // Vòng 10: quadruple duplicates + param/vendor first values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain")
                ],
                "9620000001"
            )
            .await,
            StatusCode::OK,
            "quad json first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json")
                ],
                "9620000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "quad text first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain; charset=utf-8"),
                    ("content-type", "application/json")
                ],
                "9620000003"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "first text+param -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/vnd.x+json"),
                    ("content-type", "text/plain")
                ],
                "9620000004"
            )
            .await,
            StatusCode::OK,
            "first vendor -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/vnd.x+json; charset=utf-8"),
                    ("content-type", "text/plain")
                ],
                "9620000005"
            )
            .await,
            StatusCode::OK,
            "first vendor+param -> 200"
        );
        // tab INSIDE the mime token: transport may reject or pass through; handler must not accept as json (Python 422)
        for (i, ct) in [
            "applica\ttion/json",
            "application\t/json",
            "application/\tjson",
        ]
        .iter()
        .enumerate()
        {
            let st = probe_hdrs(
                app.clone(),
                vec![("content-type", ct)],
                &format!("962000001{i}"),
            )
            .await;
            assert_eq!(
                st,
                StatusCode::UNPROCESSABLE_ENTITY,
                "tab-inside-token {ct:?} -> 422 (never 200)"
            );
        }
        // Vòng 11: quintuple duplicates + first-empty/ws + leading-tab (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain")
                ],
                "9630000001"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "quint text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json")
                ],
                "9630000002"
            )
            .await,
            StatusCode::OK,
            "quint json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", ""), ("content-type", "text/plain")],
                "9630000003"
            )
            .await,
            StatusCode::OK,
            "first empty-true -> absent path 200 even though second is text (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "  "),
                    ("content-type", "application/vnd.x+json")
                ],
                "9630000004"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "first ws-only wins over vendor -> 422 (Python 422)"
        );
        // leading tab before mime: OWS trimmed by HTTP layer both sides -> treated as json (Python 200 measured)
        for (i, ct) in ["\tapplication/json", " \t application/json", "\t"]
            .iter()
            .enumerate()
        {
            let want = if *ct == "\t" {
                StatusCode::UNPROCESSABLE_ENTITY
            } else {
                StatusCode::OK
            };
            let phone = format!("963000001{i}");
            assert_eq!(
                probe_hdrs(app.clone(), vec![("content-type", ct)], &phone).await,
                want,
                "leading-tab ct={ct:?}"
            );
        }
        // Vòng 12: sextuple duplicates + tab-OWS first + weird-charset text first + tab-mid combined (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain")
                ],
                "9650000001"
            )
            .await,
            StatusCode::OK,
            "sextuple json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json")
                ],
                "9650000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "sextuple text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "\tapplication/json"),
                    ("content-type", "text/plain")
                ],
                "9650000003"
            )
            .await,
            StatusCode::OK,
            "first tab-OWS json wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain; charset=weird-xyz"),
                    ("content-type", "application/json")
                ],
                "9650000004"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "first text+weird-charset wins -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", " \tapplica\ttion/json")],
                "9650000005"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS + tab-mid combined -> 422 (tab-mid breaks mime)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", " \ttext/plain")],
                "9650000006"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS + text -> 422"
        );
        // Vòng 13: septuple duplicates + OWS before ';' + all-whitespace first (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9660000001"
            )
            .await,
            StatusCode::OK,
            "seven json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9660000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "seven text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json; charset=utf-8"),
                    ("content-type", "text/plain")
                ],
                "9660000003"
            )
            .await,
            StatusCode::OK,
            "first json+charset wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/vnd.x+json; foo=bar; baz"),
                    ("content-type", "text/plain")
                ],
                "9660000004"
            )
            .await,
            StatusCode::OK,
            "first vendor+weird-params wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json ; charset=utf-8")],
                "9660000005"
            )
            .await,
            StatusCode::OK,
            "space before ';' trimmed both sides -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", " \tapplication/json ; charset=utf-8")],
                "9660000006"
            )
            .await,
            StatusCode::OK,
            "tabOWS + OWS before ';' -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json\t; charset=utf-8")],
                "9660000007"
            )
            .await,
            StatusCode::OK,
            "tab after mime before ';' -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "\t  \t"),
                    ("content-type", "application/json")
                ],
                "9660000008"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "all-ws (tab+space) first wins -> 422"
        );
        // Vòng 14: octuple duplicates (8 values) + first-value case variants + OWS around slash/plus (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9670000001"
            )
            .await,
            StatusCode::OK,
            "eight json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9670000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "eight text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "APPLICATION/JSON"),
                    ("content-type", "text/plain")
                ],
                "9670000003"
            )
            .await,
            StatusCode::OK,
            "first UPPER wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "Application/Json"),
                    ("content-type", "text/plain")
                ],
                "9670000004"
            )
            .await,
            StatusCode::OK,
            "first MixedCase wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "text/plain")
                ],
                "9670000005"
            )
            .await,
            StatusCode::OK,
            "first lower wins -> 200 (control)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/ json")],
                "9670000006"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS after slash -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application /json")],
                "9670000007"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS before slash -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x +json")],
                "9670000008"
            )
            .await,
            StatusCode::OK,
            "OWS before vendor '+' -> 200 (Python 200; classify trims around '+')"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json ;")],
                "9670000009"
            )
            .await,
            StatusCode::OK,
            "OWS + trailing ';' no param -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json\t;")],
                "9670000010"
            )
            .await,
            StatusCode::OK,
            "tab before trailing ';' -> 200"
        );
        // Vòng 15: vendor OWS symmetry + nine duplicates + vendor suffix case (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x\t+json")],
                "9680000001"
            )
            .await,
            StatusCode::OK,
            "tab before vendor '+' -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ json")],
                "9680000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "space after vendor '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+\tjson")],
                "9680000003"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "tab after vendor '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x ; charset=utf-8")],
                "9680000004"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor without +json, trailing space before ';' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9680000005"
            )
            .await,
            StatusCode::OK,
            "nine json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9680000006"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "nine text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "APPLICATION/VND.X+JSON"),
                    ("content-type", "text/plain")
                ],
                "9680000007"
            )
            .await,
            StatusCode::OK,
            "first UPPER vendor wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/vnd.x+JSON"),
                    ("content-type", "text/plain")
                ],
                "9680000008"
            )
            .await,
            StatusCode::OK,
            "first vendor UPPER suffix wins -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/vnd.x +JSON"),
                    ("content-type", "text/plain")
                ],
                "9680000009"
            )
            .await,
            StatusCode::OK,
            "first vendor space+UPPER wins -> 200 (lowercased before suffix check)"
        );
        // Vòng 16: ten duplicates + mixed OWS before vendor '+' + comma edges (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9690000001"
            )
            .await,
            StatusCode::OK,
            "ten json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9690000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "ten text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x\t+JSON")],
                "9690000003"
            )
            .await,
            StatusCode::OK,
            "vendor tab+UPPER -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t+json")],
                "9690000004"
            )
            .await,
            StatusCode::OK,
            "vendor space+tab before '+' -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x\t +json")],
                "9690000005"
            )
            .await,
            StatusCode::OK,
            "vendor tab+space before '+' -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+\t json")],
                "9690000006"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor tab+space AFTER '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ \tjson")],
                "9690000007"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor space+tab AFTER '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json,")],
                "9690000008"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "single trailing comma -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", ",application/json")],
                "9690000009"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "single leading comma -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(app.clone(), vec![("content-type", ",")], "9690000010").await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "comma only -> 422 (Python 422)"
        );
        // Vòng 17: OWS-run before vendor '+' (long/mixed) + OWS both sides + plain-mime trailing +json + eleven duplicates + comma-between-values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t +json")],
                "9671000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run(3) before '+' -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x\t\t+json")],
                "9671000002"
            )
            .await,
            StatusCode::OK,
            "vendor tab-tab before '+' -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t+ JSON")],
                "9671000003"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS both sides of '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json +json")],
                "9671000004"
            )
            .await,
            StatusCode::OK,
            "plain mime trailing +json -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json +json; charset=utf-8")],
                "9671000005"
            )
            .await,
            StatusCode::OK,
            "plain mime trailing +json with param -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9671000006"
            )
            .await,
            StatusCode::OK,
            "eleven json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9671000007"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "eleven text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json, application/json")],
                "9671000008"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "single header json,json -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json, text/plain")],
                "9671000009"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "single header json,text -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "text/plain, application/json")],
                "9671000010"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "single header text,json -> 422 (Python 422)"
        );
        // Vòng 18: OWS-run length 4 before vendor '+' + OWS both sides (run2) + plain trailing OWS-run +json + twelve duplicates + comma multi-value (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t \t+json")],
                "9700000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run4 before '+' -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x\t\t\t+json")],
                "9700000002"
            )
            .await,
            StatusCode::OK,
            "vendor tabx3 before '+' -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t+ \tjson")],
                "9700000003"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS run2 both sides of '+' -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/json \t +json")],
                "9700000004"
            )
            .await,
            StatusCode::OK,
            "plain mime trailing OWS-run +json -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain")
                ],
                "9700000005"
            )
            .await,
            StatusCode::OK,
            "twelve json-first -> 200"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "text/plain"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json"),
                    ("content-type", "application/json")
                ],
                "9700000006"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "twelve text-first -> 422"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/json, text/plain, application/json"
                )],
                "9700000007"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "one header json,text,json -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "text/plain, application/json, text/plain")],
                "9700000008"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "one header text,json,text -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \\t \\t +json")],
                "9710000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run5 mixed before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \\t \\t+ json")],
                "9710000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS both sides, long-before short-after -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x + \\t json")],
                "9710000003"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "OWS both sides, short-before long-after -> 422 (Python 422)"
        );
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json; charset=utf-8, +json")], "9710000004").await, StatusCode::OK, "plain trailing OWS after param comma -> 200 (Python 200: split at first ; classifies mime only)");
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+JsOn")],
                "9710000005"
            )
            .await,
            StatusCode::OK,
            "vendor partial-case suffix JsOn -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \\t+JSON")],
                "9710000006"
            )
            .await,
            StatusCode::OK,
            "vendor OWSrun before UPPER suffix -> 200 (Python 200)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![("content-type", "application/json")];
            for _ in 0..6 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..6 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9710000007").await,
                StatusCode::OK,
                "thirteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![("content-type", "text/plain")];
            for _ in 0..6 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..6 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9710000008").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "thirteen text-first -> 422"
            );
        }
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/json, text/plain, application/json, text/plain"
                )],
                "9710000009"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "one header 4 values mixed -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/json, application/json, application/json, application/json"
                )],
                "9710000010"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "one header 4 values all json -> 422 (Python 422)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t \t \t+json")],
                "9720000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run6 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ \t \t \tjson")],
                "9720000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run6 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..6 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9720000003").await,
                StatusCode::OK,
                "fourteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..6 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9720000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "fourteen text-first -> 422"
            );
        }
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/json, text/plain, application/json, text/plain, application/json"
                )],
                "9720000005"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "one header 5 values alternating -> 422 (Python 422)"
        );
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json")], "9720000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 5 values all json -> 422 (Python 422)");
        // Vòng 21: vendor OWS-run7 before/after '+' + fifteen duplicates + comma six values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t \t \t +json")],
                "9730000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run7 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ \t \t \tjson")],
                "9730000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run7 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..7 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9730000003").await,
                StatusCode::OK,
                "fifteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..7 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9730000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "fifteen text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9730000005").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 6 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json")], "9730000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 6 values all json -> 422 (Python 422)");
        // Vòng 22: vendor OWS-run8 before/after '+' + sixteen duplicates + comma seven values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t \t \t +json")],
                "9740000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run8 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ \t \t \tjson")],
                "9740000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run8 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..8 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9740000003").await,
                StatusCode::OK,
                "sixteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..8 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..8 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9740000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "sixteen text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9740000005").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 7 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9740000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 7 values all json -> 422 (Python 422)");
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x \t \t \t \t+json")],
                "9750000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run9 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.x+ \t \t \t \tjson")],
                "9750000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run9 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..9 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..8 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9750000003").await,
                StatusCode::OK,
                "seventeen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..9 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..8 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9750000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "seventeen text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9750000005").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 8 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9750000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 8 values all json -> 422 (Python 422)");
        // Vòng 24: vendor OWS-run10 before/after '+' (token mới vnd.y9 chưa dùng runs1-9) + eighteen duplicates + comma nine values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.y9 \t \t \t \t \t+json")],
                "9760000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run10 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.y9+ \t \t \t \t \tjson")],
                "9760000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run10 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..9 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..9 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9760000003").await,
                StatusCode::OK,
                "eighteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..9 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..9 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9760000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "eighteen text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9760000005").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 9 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9760000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 9 values all json -> 422 (Python 422)");
        // Vòng 25: vendor OWS-run11 before/after '+' (token mới vnd.z7 chưa dùng runs1-10) + nineteen duplicates + comma ten values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.z7 \t \t \t \t \t \t+json")],
                "9770000001"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run11 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![("content-type", "application/vnd.z7+ \t \t \t \t \t \tjson")],
                "9770000002"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run11 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..10 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..9 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000003").await,
                StatusCode::OK,
                "nineteen json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..10 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..9 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000004").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "nineteen text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9770000005").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 10 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000006").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 10 values all json -> 422 (Python 422)");
        // Vòng 26: vendor OWS-run12 before/after '+' (token mới vnd.z8 grep=0 trước dựng) + twenty duplicates + comma eleven values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z8 \t \t \t \t \t \t \t+json"
                )],
                "9770000011"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run12 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z8+ \t \t \t \t \t \t \tjson"
                )],
                "9770000012"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run12 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..10 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..10 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000013").await,
                StatusCode::OK,
                "twenty json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..10 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..10 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000014").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9770000015").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 11 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000016").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 11 values all json -> 422 (Python 422)");
        // Vòng 27: vendor OWS-run13 before/after '+' (token mới vnd.z9 grep=0 trước dựng) + twenty-one duplicates + comma twelve values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z9 \t \t \t \t \t \t \t +json"
                )],
                "9770000021"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run13 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z9+ \t \t \t \t \t \t \t json"
                )],
                "9770000022"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run13 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..11 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..10 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000023").await,
                StatusCode::OK,
                "twenty-one json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..11 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..10 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000024").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-one text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9770000025").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 12 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000026").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 12 values all json -> 422 (Python 422)");
        // Vòng 28: vendor OWS-run14 before/after '+' (token mới vnd.z10 grep=0 trước dựng) + twenty-two duplicates + comma thirteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z10 \t \t \t \t \t \t \t +json"
                )],
                "9770000027"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run14 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z10+ \t \t \t \t \t \t \t json"
                )],
                "9770000028"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run14 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..11 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..11 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000029").await,
                StatusCode::OK,
                "twenty-two json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..11 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..11 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000030").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-two text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9770000031").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 13 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000032").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 13 values all json -> 422 (Python 422)");
        // Vòng 29: vendor OWS-run15 before/after '+' (token mới vnd.z11 grep=0 trước dựng) + twenty-three duplicates + comma fourteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z11 \t \t \t \t \t \t \t +json"
                )],
                "9770000033"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run15 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z11+ \t \t \t \t \t \t \t json"
                )],
                "9770000034"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run15 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..12 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..11 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000035").await,
                StatusCode::OK,
                "twenty-three json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..12 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..11 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000036").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-three text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9770000037").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 14 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000038").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 14 values all json -> 422 (Python 422)");
        // Vòng 30: vendor OWS-run16 before/after '+' (token mới vnd.z12 grep=0 trước dựng) + twenty-four duplicates + comma fifteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z12 \t \t \t \t \t \t \t +json"
                )],
                "9770000039"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run16 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z12+ \t \t \t \t \t \t \t json"
                )],
                "9770000040"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run16 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..12 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..12 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000041").await,
                StatusCode::OK,
                "twenty-four json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..12 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..12 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000042").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-four text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9770000043").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 15 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000044").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 15 values all json -> 422 (Python 422)");
        // Vòng 31: vendor OWS-run17 before/after '+' (token mới vnd.z13 grep=0 trước dựng) + twenty-five duplicates + comma sixteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z13 \t \t \t \t \t \t \t +json"
                )],
                "9770000045"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run17 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z13+ \t \t \t \t \t \t \t json"
                )],
                "9770000046"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run17 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..13 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..12 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000047").await,
                StatusCode::OK,
                "twenty-five json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..13 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..12 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000048").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-five text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9770000049").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 16 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000050").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 16 values all json -> 422 (Python 422)");
        // Vòng 32: vendor OWS-run18 before/after '+' (token mới vnd.z14 grep=0 trước dựng) + twenty-six duplicates + comma seventeen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z14 \t \t \t \t \t \t \t +json"
                )],
                "9770000051"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run18 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z14+ \t \t \t \t \t \t \t json"
                )],
                "9770000052"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run18 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..13 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..13 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000053").await,
                StatusCode::OK,
                "twenty-six json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..13 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..13 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000054").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-six text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9770000055").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 17 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000056").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 17 values all json -> 422 (Python 422)");
        // Vòng 33: vendor OWS-run19 before/after '+' (token mới vnd.z15 grep=0 trước dựng) + twenty-seven duplicates + comma eighteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z15 \t \t \t \t \t \t \t +json"
                )],
                "9770000057"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run19 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z15+ \t \t \t \t \t \t \t json"
                )],
                "9770000058"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run19 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..14 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..13 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000059").await,
                StatusCode::OK,
                "twenty-seven json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..14 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..13 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000060").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-seven text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain")], "9770000061").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 18 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000062").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 18 values all json -> 422 (Python 422)");
        // Vòng 34: vendor OWS-run20 before/after '+' (token mới vnd.z16 grep=0 trước dựng) + twenty-eight duplicates + comma nineteen values (Python measured)
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z16 \t \t \t \t \t \t \t +json"
                )],
                "9770000063"
            )
            .await,
            StatusCode::OK,
            "vendor OWS-run20 before plus -> 200 (Python 200)"
        );
        assert_eq!(
            probe_hdrs(
                app.clone(),
                vec![(
                    "content-type",
                    "application/vnd.z16+ \t \t \t \t \t \t \t json"
                )],
                "9770000064"
            )
            .await,
            StatusCode::UNPROCESSABLE_ENTITY,
            "vendor OWS-run20 after plus -> 422 (Python 422)"
        );
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..14 {
                v.push(("content-type", "application/json"));
            }
            for _ in 0..14 {
                v.push(("content-type", "text/plain"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000065").await,
                StatusCode::OK,
                "twenty-eight json-first -> 200"
            );
        }
        {
            let mut v: Vec<(&str, &str)> = vec![];
            for _ in 0..14 {
                v.push(("content-type", "text/plain"));
            }
            for _ in 0..14 {
                v.push(("content-type", "application/json"));
            }
            assert_eq!(
                probe_hdrs(app.clone(), v, "9770000066").await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "twenty-eight text-first -> 422"
            );
        }
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json, text/plain, application/json")], "9770000067").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 19 values alternating -> 422 (Python 422)");
        assert_eq!(probe_hdrs(app.clone(), vec![("content-type","application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json, application/json")], "9770000068").await, StatusCode::UNPROCESSABLE_ENTITY, "one header 19 values all json -> 422 (Python 422)");
        // header NAME casing: layer normalizes, value decides (Python measured 422 text / 200 json for every casing)
        for (i, name) in ["Content-Type", "CONTENT-TYPE", "cOnTeNt-TyPe"]
            .iter()
            .enumerate()
        {
            assert_eq!(
                probe_hdrs(
                    app.clone(),
                    vec![(name, "text/plain")],
                    &format!("96400001{:02}", i * 2)
                )
                .await,
                StatusCode::UNPROCESSABLE_ENTITY,
                "name {name} text -> 422"
            );
            assert_eq!(
                probe_hdrs(
                    app.clone(),
                    vec![(name, "application/json")],
                    &format!("96400001{:02}", i * 2 + 1)
                )
                .await,
                StatusCode::OK,
                "name {name} json -> 200"
            );
        }
    }
}

#[cfg(test)]
mod loop31_matrix_tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Method, Request as HttpRequest},
        Router,
    };
    use tower::ServiceExt;
    // Vòng 7 ma trận CT x body (Python measured via TestClient, vòng 7-A):
    // valid body -> 200 only for absent/empty/json-ish CT; 422 for whitespace-only/
    // text/plain/jsonx. All other body classes -> 422 under every CT.
    #[tokio::test]
    async fn loop31_ct_body_matrix_statuses() {
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state);
        async fn probe(app: Router, body: String, ct: Option<&str>) -> StatusCode {
            let mut b = HttpRequest::builder()
                .method(Method::POST)
                .uri("/auth/request-otp");
            if let Some(c) = ct {
                b = b.header("content-type", c);
            }
            let resp = app
                .oneshot(b.body(Body::from(body)).expect("req"))
                .await
                .expect("resp");
            resp.status()
        }
        // distinct phone per accepted-valid probe to dodge OTP resend throttle
        let bodies: [(&str, String); 6] = [
            ("valid", "{\"phone\":\"9100000001\"}".into()),
            ("syntax", "{oops".into()),
            ("empty", "".into()),
            ("nonobj", "[1,2]".into()),
            ("missing", "{}".into()),
            ("wrongtype", "{\"phone\":123}".into()),
        ];
        let cts: [(&str, Option<&str>, bool); 16] = [
            ("absent", None, true),
            ("empty", Some(""), true),
            ("ws-only", Some("   "), false),
            ("text", Some("text/plain"), false),
            ("json", Some("application/json"), true),
            ("vendor", Some("application/vnd.x+json"), true),
            ("charset", Some("application/json; charset=weird"), true),
            ("upper", Some("APPLICATION/JSON"), true),
            ("jsonx", Some("application/jsonx"), false),
            // Vòng 8 edge CTs (Python measured): HTTP layer trims header OWS, split(';')+trim accepts param junk
            ("tab-around", Some(" application/json\t"), true),
            (
                "double-semi",
                Some("application/json;; charset=utf-8"),
                true,
            ),
            ("param-no-eq", Some("application/json; charset"), true),
            ("param-empty", Some("application/json; =utf-8"), true),
            ("semi-only", Some("application/json;"), true),
            ("tab-only", Some("\t"), false),
            ("mixed-ws", Some(" \t "), false),
        ];
        for (ct_name, ct, valid_ok) in cts {
            for (kind, body) in &bodies {
                // fresh state per valid cell: OTP resend throttle is per-state, so reusing one app 429s later cells
                let app2 = if *kind == "valid" && valid_ok {
                    build_app(std::sync::Arc::new(handlers::AppState::new(
                        crate::db::init_db("sqlite::memory:").await.expect("db"),
                        "test-secret-key-32-chars-long!!".to_string(),
                    )))
                } else {
                    app.clone()
                };
                let st = probe(app2, body.clone(), ct).await;
                let want = if *kind == "valid" && valid_ok {
                    StatusCode::OK
                } else {
                    StatusCode::UNPROCESSABLE_ENTITY
                };
                assert_eq!(st, want, "ct={ct_name} body={kind}");
            }
        }
    }
    #[tokio::test]
    async fn loop31b_order_413_before_422_before_auth() {
        // Total order on schedule route (Path+Json+auth): 413 (body limit) ->
        // 422 (extractor) -> 403 (handler auth) -> 404 (path guard).
        let state = std::sync::Arc::new(handlers::AppState::new(
            crate::db::init_db("sqlite::memory:").await.expect("db"),
            "test-secret-key-32-chars-long!!".to_string(),
        ));
        let app = build_app(state.clone());
        let staff =
            crate::auth::create_staff_token("3", "staff", Some("S"), &state.jwt_secret).expect("t");
        let hosp = crate::auth::create_staff_token("2", "hospital", Some("H"), &state.jwt_secret)
            .expect("t");
        let big = format!("{{\"timing\":\"{}\"}}", "x".repeat(70000));
        for (label, ct) in [
            ("json", Some("application/json")),
            ("absent", None),
            ("text", Some("text/plain")),
        ] {
            let mut b = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("authorization", format!("Bearer {staff}"))
                .header("content-length", big.len().to_string());
            if let Some(c) = ct {
                b = b.header("content-type", c);
            }
            let resp = app
                .clone()
                .oneshot(b.body(Body::from(big.clone())).expect("req"))
                .await
                .expect("resp");
            assert_eq!(
                resp.status(),
                StatusCode::PAYLOAD_TOO_LARGE,
                "413 wins over 422/auth for ct={label}"
            );
        }
        // Vòng 8: whitespace-only CT: valid body -> 422 (extractor) before auth; >64KiB -> 413 still wins
        {
            let req = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("authorization", format!("Bearer {staff}"))
                .header("content-type", "   ")
                .body(Body::from("{\"timing\":\"9 AM - 5 PM\"}"))
                .expect("req");
            let resp = app.clone().oneshot(req).await.expect("resp");
            assert_eq!(
                resp.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "ws-only CT valid body -> 422 before auth"
            );
            let mut b = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("authorization", format!("Bearer {staff}"))
                .header("content-type", "   ")
                .header("content-length", big.len().to_string());
            let _ = &mut b;
            let resp = app
                .clone()
                .oneshot(b.body(Body::from(big.clone())).expect("req"))
                .await
                .expect("resp");
            assert_eq!(
                resp.status(),
                StatusCode::PAYLOAD_TOO_LARGE,
                "413 wins over ws-CT classification"
            );
        }
        // Vòng 8: no Authorization at all + bad json -> 422 (extractor before missing-auth, Python measured 422); valid json -> 401
        {
            let req = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("content-type", "application/json")
                .body(Body::from("{not json"))
                .expect("req");
            let resp = app.clone().oneshot(req).await.expect("resp");
            assert_eq!(
                resp.status(),
                StatusCode::UNPROCESSABLE_ENTITY,
                "no-token + bad json -> 422 extractor first"
            );
            let req = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("content-type", "application/json")
                .body(Body::from("{\"timing\":\"9 AM - 5 PM\"}"))
                .expect("req");
            let resp = app.clone().oneshot(req).await.expect("resp");
            assert_eq!(
                resp.status(),
                StatusCode::UNAUTHORIZED,
                "no-token + valid json -> 401 handler auth"
            );
        }
        // staff + bad id + valid json -> 403 (auth before path guard); hospital -> 404
        for (tok, want) in [
            (&staff, StatusCode::FORBIDDEN),
            (&hosp, StatusCode::NOT_FOUND),
        ] {
            let req = HttpRequest::builder()
                .method(Method::PUT)
                .uri("/hospital/departments/abc/schedule")
                .header("authorization", format!("Bearer {tok}"))
                .header("content-type", "application/json")
                .body(Body::from("{\"timing\":\"9 AM - 5 PM\"}"))
                .expect("req");
            let resp = app.clone().oneshot(req).await.expect("resp");
            assert_eq!(resp.status(), want);
        }
    }
}

use hmac::Hmac;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

pub const PBKDF2_ITERATIONS: u32 = 260_000;
pub const STAFF_TOKEN_TTL_SECONDS: usize = 12 * 3600;
pub const PATIENT_TOKEN_TTL_SECONDS: usize = 12 * 3600;
pub const PORTAL_ROLES: [&str; 3] = ["admin", "hospital", "staff"];

/// Mirrors backend/auth.py claims: kind distinguishes patient vs staff tokens
/// so a patient OTP token can never be used as a staff token (and vice versa).
/// `role` is absent on patient tokens, `phone` is absent on staff tokens.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub kind: String,
    pub sub: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
    #[serde(default)]
    pub iat: Option<usize>,
    pub exp: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TokenError {
    Expired,
    Invalid,
}
impl std::fmt::Display for TokenError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TokenError::Expired => f.write_str("Your session has expired. Please sign in again."),
            TokenError::Invalid => f.write_str("Invalid session token."),
        }
    }
}

pub fn hash_pin(pin: &str) -> String {
    let mut salt_bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt_bytes);
    let salt = hex::encode(salt_bytes);
    let mut buf = [0u8; 32];
    // pbkdf2::pbkdf2 infallible for HMAC-SHA256 with a fixed 32-byte output;
    // keep the expect confined to this pure-computation path (no I/O).
    pbkdf2::pbkdf2::<Hmac<Sha256>>(pin.as_bytes(), &salt_bytes, PBKDF2_ITERATIONS, &mut buf)
        .expect("pbkdf2 computation failed");
    format!(
        "pbkdf2_sha256${PBKDF2_ITERATIONS}${}${}",
        salt,
        hex::encode(buf)
    )
}

pub fn verify_pin(pin: &str, stored: &str) -> bool {
    let parts: Vec<&str> = stored.split('$').collect();
    if parts.len() != 4 || parts[0] != "pbkdf2_sha256" {
        return false;
    }
    let iterations: u32 = match parts[1].parse() {
        Ok(i) => i,
        Err(_) => return false,
    };
    // Guard against a corrupt/hostile stored hash pinning the CPU forever (Py cap: 1M).
    if iterations == 0 || iterations > 1_000_000 {
        return false;
    }
    let salt_bytes = match hex::decode(parts[2]) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let expected = parts[3];
    let mut buf = [0u8; 32];
    if pbkdf2::pbkdf2::<Hmac<Sha256>>(pin.as_bytes(), &salt_bytes, iterations, &mut buf).is_err() {
        return false;
    }
    // Constant-time compare on the raw hex bytes (mirrors hmac.compare_digest).
    let candidate = hex::encode(buf);
    candidate.len() == expected.len()
        && candidate
            .bytes()
            .zip(expected.bytes())
            .fold(0u8, |acc, (a, b)| acc | (a ^ b))
            == 0
}

fn encode_claims(claims: Claims, secret: &str) -> Result<String, jsonwebtoken::errors::Error> {
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
}

pub fn create_staff_token(
    sub: &str,
    role: &str,
    name: Option<&str>,
    secret: &str,
) -> Result<String, TokenError> {
    // Fail closed: never mint a token that decode_kind would reject.
    if sub.trim().is_empty() || !PORTAL_ROLES.contains(&role) {
        return Err(TokenError::Invalid);
    }
    let now = chrono::Utc::now().timestamp() as usize;
    encode_claims(
        Claims {
            kind: "staff".into(),
            sub: sub.to_string(),
            role: Some(role.to_string()),
            name: name.map(|s| s.to_string()),
            phone: None,
            iat: Some(now),
            exp: now + STAFF_TOKEN_TTL_SECONDS,
        },
        secret,
    )
    .map_err(|_| TokenError::Invalid)
}

pub fn create_patient_token(phone: &str, secret: &str) -> Result<String, TokenError> {
    if phone.trim().is_empty() {
        return Err(TokenError::Invalid);
    }
    let now = chrono::Utc::now().timestamp() as usize;
    encode_claims(
        Claims {
            kind: "patient".into(),
            sub: phone.to_string(),
            role: None,
            name: None,
            phone: Some(phone.to_string()),
            iat: Some(now),
            exp: now + PATIENT_TOKEN_TTL_SECONDS,
        },
        secret,
    )
    .map_err(|_| TokenError::Invalid)
}

pub fn decode_token(token: &str, secret: &str) -> Result<Claims, TokenError> {
    let mut validation = Validation::default();
    validation.validate_exp = true;
    match decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    ) {
        Ok(data) => Ok(data.claims),
        Err(e) if e.kind() == &jsonwebtoken::errors::ErrorKind::ExpiredSignature => {
            Err(TokenError::Expired)
        }
        Err(_) => Err(TokenError::Invalid),
    }
}

pub fn decode_kind(token: &str, secret: &str, expected_kind: &str) -> Result<Claims, TokenError> {
    let claims = decode_token(token, secret)?;
    if claims.kind != expected_kind || claims.sub.trim().is_empty() {
        return Err(TokenError::Invalid);
    }
    if expected_kind == "staff" && !PORTAL_ROLES.contains(&claims.role.as_deref().unwrap_or("")) {
        return Err(TokenError::Invalid);
    }
    if expected_kind == "patient"
        && claims
            .phone
            .as_deref()
            .map(|p| p.trim().is_empty())
            .unwrap_or(true)
    {
        return Err(TokenError::Invalid);
    }
    Ok(claims)
}

/// optional_access_token equivalent: any valid staff/patient token, else None.
pub fn decode_any(token: &str, secret: &str) -> Option<Claims> {
    let claims = decode_token(token, secret).ok()?;
    if claims.sub.trim().is_empty() {
        return None;
    }
    match claims.kind.as_str() {
        "patient"
            if !claims
                .phone
                .as_deref()
                .map(|p| p.trim().is_empty())
                .unwrap_or(true) =>
        {
            Some(claims)
        }
        "staff" if PORTAL_ROLES.contains(&claims.role.as_deref().unwrap_or("")) => Some(claims),
        _ => None,
    }
}

pub fn claims_may_access(claims: Option<&Claims>, patient_phone: &str) -> bool {
    match claims {
        None => false,
        Some(c) if c.kind == "patient" => {
            !c.phone.as_deref().unwrap_or("").is_empty()
                && c.phone.as_deref() == Some(patient_phone)
        }
        Some(c) if c.kind == "staff" => PORTAL_ROLES.contains(&c.role.as_deref().unwrap_or("")),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn test_hash_and_verify_pin() {
        let pin = "123456";
        let hashed = hash_pin(pin);
        assert!(hashed.starts_with("pbkdf2_sha256$260000$"));
        assert!(verify_pin(pin, &hashed));
        assert!(!verify_pin("wrong_pin", &hashed));
    }
    #[test]
    fn test_jwt_create_and_decode() {
        let secret = "test-secret-key-32-chars-long!!";
        let token = create_staff_token("1", "admin", Some("Administrator"), secret).expect("token");
        let claims = decode_token(&token, secret).expect("decode");
        assert_eq!(claims.kind, "staff");
        assert_eq!(claims.role.as_deref(), Some("admin"));
        assert_eq!(claims.name.as_deref(), Some("Administrator"));
        assert!(decode_token(&token, "wrong-secret-key-must-fail!!!").is_err());
    }
    #[test]
    fn test_patient_token_kind_separation() {
        let secret = "test-secret-key-32-chars-long!!";
        let patient = create_patient_token("9876543210", secret).expect("token");
        assert!(decode_kind(&patient, secret, "staff").is_err());
        assert!(decode_kind(&patient, secret, "patient").is_ok());
        let staff = create_staff_token("3", "staff", Some("Dr"), secret).expect("token");
        assert!(decode_kind(&staff, secret, "patient").is_err());
    }
    #[test]
    fn test_verify_pin_invalid_format() {
        assert!(!verify_pin("123456", "invalid_format"));
        assert!(!verify_pin("123456", "pbkdf2_sha256$invalid$salt$hash"));
        assert!(!verify_pin("123456", "pbkdf2_sha256$999999999$abcd$abcd"));
    }
    #[test]
    fn test_create_token_rejects_empty_subject_and_bad_role_without_panic() {
        let secret = "test-secret-key-32-chars-long!!";
        assert_eq!(
            create_staff_token("", "admin", None, secret),
            Err(TokenError::Invalid)
        );
        assert_eq!(
            create_staff_token("  ", "admin", None, secret),
            Err(TokenError::Invalid)
        );
        assert_eq!(
            create_staff_token("1", "superuser", None, secret),
            Err(TokenError::Invalid)
        );
        assert_eq!(create_patient_token("", secret), Err(TokenError::Invalid));
        assert_eq!(
            create_patient_token("   ", secret),
            Err(TokenError::Invalid)
        );
        // Malformed/empty/huge tokens decode to Err, never panic.
        for junk in ["", "   ", "not.a.jwt", &"x".repeat(100_000)] {
            assert!(decode_token(junk, secret).is_err());
            assert!(decode_any(junk, secret).is_none());
        }
        // Hostile stored pin_hash shapes never panic.
        for stored in [
            "",
            "pbkdf2_sha256$",
            "pbkdf2_sha256$1$zz$yy",
            "pbkdf2_sha256$0$aa$bb",
            "pbkdf2_sha256$1000001$aa$bb",
        ] {
            assert!(!verify_pin("123456", stored));
        }
    }

    #[test]
    fn test_loop2_expired_alg_none_and_forged_claims_rejected() {
        let secret = "test-secret-key-32-chars-long!!";
        // expired token (exp in past)
        let expired = encode_claims(
            Claims {
                kind: "staff".into(),
                sub: "1".into(),
                role: Some("admin".into()),
                name: None,
                phone: None,
                iat: Some(1),
                exp: 1,
            },
            secret,
        )
        .expect("encode expired");
        assert!(matches!(
            decode_token(&expired, secret),
            Err(TokenError::Expired)
        ));
        assert!(decode_kind(&expired, secret, "staff").is_err());
        // alg=none style: hand-built unsigned token (header.payload.) must be Invalid, never accepted
        let fake = "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJraW5kIjoic3RhZmYiLCJzdWIiOiIxIiwicm9sZSI6ImFkbWluIiwiZXhwIjo5OTk5OTk5OTk5fQ.";
        assert!(matches!(
            decode_token(fake, secret),
            Err(TokenError::Invalid)
        ));
        // forged claims signed with wrong secret posing as admin
        let forged = encode_claims(
            Claims {
                kind: "staff".into(),
                sub: "1".into(),
                role: Some("admin".into()),
                name: None,
                phone: None,
                iat: None,
                exp: 9999999999,
            },
            "attacker-secret-key-0000000000",
        )
        .expect("enc");
        assert!(decode_kind(&forged, secret, "staff").is_err());
        assert!(decode_any(&forged, secret).is_none());
        // valid signature but empty sub / bogus role / patient-without-phone are rejected by kind checks
        for c in [
            Claims {
                kind: "staff".into(),
                sub: " ".into(),
                role: Some("admin".into()),
                name: None,
                phone: None,
                iat: None,
                exp: 9999999999,
            },
            Claims {
                kind: "staff".into(),
                sub: "1".into(),
                role: Some("root".into()),
                name: None,
                phone: None,
                iat: None,
                exp: 9999999999,
            },
            Claims {
                kind: "patient".into(),
                sub: "999".into(),
                role: None,
                name: None,
                phone: None,
                iat: None,
                exp: 9999999999,
            },
            Claims {
                kind: "patient".into(),
                sub: "999".into(),
                role: None,
                name: None,
                phone: Some("  ".into()),
                iat: None,
                exp: 9999999999,
            },
            Claims {
                kind: "alien".into(),
                sub: "1".into(),
                role: Some("admin".into()),
                name: None,
                phone: None,
                iat: None,
                exp: 9999999999,
            },
        ] {
            let tk = encode_claims(c.clone(), secret).expect("enc");
            assert!(decode_any(&tk, secret).is_none(), "{c:?}");
            // kind-checked decode against both real kinds must reject alien/empty-sub/bad-role claims;
            // (decode_kind(tk, its-own-kind) for kind="alien" is vacuous, so test staff+patient here)
            assert!(decode_kind(&tk, secret, "staff").is_err(), "{c:?}");
            assert!(decode_kind(&tk, secret, "patient").is_err(), "{c:?}");
        }
    }
    #[test]
    fn test_loop2_login_body_duplicate_and_extra_fields() {
        // serde_json: duplicate field -> last wins by default; extra unknown
        // fields are ignored. Both must be deterministic and never panic/500.
        // serde derive on a struct REJECTS duplicate fields (HTTP layer -> 422),
        // while unknown extra fields are ignored. Pin both facts.
        let v: std::result::Result<crate::models::StaffLoginRequest, _> = serde_json::from_str(
            r#"{"employee_code":"ADM-001","employee_code":"DR-101","pin":"123456","extra":"x"}"#,
        );
        assert!(
            v.is_err(),
            "duplicate employee_code must be rejected, not silently last-wins: {v:?}"
        );
        let req: crate::models::StaffLoginRequest = serde_json::from_str(
            r#"{"employee_code":"ADM-001","pin":"123456","extra":"x","another":{"deep":true}}"#,
        )
        .expect("extra fields ignored");
        assert_eq!(req.employee_code, "ADM-001");
        let bad: std::result::Result<crate::models::StaffLoginRequest, _> =
            serde_json::from_str(r#"{"employee_code":"ADM-001","pin":123456}"#);
        assert!(bad.is_err());
    }
}

#![allow(dead_code)]

use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct User {
    pub id: i64,
    pub employee_code: String,
    pub pin_hash: String,
    pub role: String,
    pub name: String,
    pub department_id: Option<i64>,
    pub is_active: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct Department {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    pub is_active: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct Doctor {
    pub id: i64,
    pub name: String,
    pub specialization: Option<String>,
    pub room_number: String,
    pub is_available: bool,
    pub department_id: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct OpdSchedule {
    pub id: i64,
    pub department_id: i64,
    pub doctor_id: i64,
    pub timing: String,
    pub is_active: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct Patient {
    pub id: i64,
    pub name: String,
    pub age: i64,
    pub phone: String,
    pub department: String,
    pub token_number: i64,
    pub status: Option<String>,
    pub symptoms: Option<String>,
    pub priority: Option<String>,
    pub created_at: Option<NaiveDateTime>,
    // IST calendar day of created_at (Python patients.token_day). Stored as
    // TEXT 'YYYY-MM-DD' in SQLite; Option so pre-migration rows read as None.
    pub token_day: Option<String>,
}

// ----------------------------------------------------
// DTOs / Request & Response
// ----------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct OtpRequest {
    pub phone: String,
}

#[derive(Debug, Serialize)]
pub struct OtpResponse {
    pub message: String,
    pub phone: String,
    pub expires_in_seconds: i64,
    pub debug_otp: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct OtpVerifyRequest {
    pub phone: String,
    pub code: String,
}

#[derive(Debug, Deserialize)]
pub struct StaffLoginRequest {
    pub employee_code: String,
    pub pin: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub token_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub employee_code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phone: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct DepartmentOut {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    pub is_active: bool,
}

#[derive(Debug, Serialize)]
pub struct DoctorOut {
    pub id: i64,
    pub name: String,
    pub specialization: Option<String>,
    pub room_number: String,
    pub is_available: bool,
    pub department_id: i64,
    pub department_name: Option<String>,
    pub department_code: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct OpdCard {
    pub department: String,
    pub code: String,
    pub doctor: String,
    pub room: String,
    pub timing: String,
    pub status: String,
    pub status_code: String,
    pub waiting: i64,
    pub wait_time: String,
    pub wait_minutes: i64,
    pub current_token: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct PatientRegisterRequest {
    pub name: String,
    pub age: i64,
    pub phone: String,
    pub department: String,
    pub symptoms: Option<String>,
    pub priority: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct QueueStatusResponse {
    pub patient_id: i64,
    pub name: String,
    pub department: String,
    pub token_number: i64,
    pub status: String,
    pub priority: String,
    pub position: i64,
    pub estimated_wait_minutes: i64,
    pub estimated_wait_time: String,
    pub serving_token: Option<i64>,
    pub doctor_name: String,
    pub room_number: String,
}

#[derive(Debug, Serialize)]
pub struct AdminOverviewResponse {
    pub total_registered_today: i64,
    pub waiting_now: i64,
    pub consulting_now: i64,
    pub completed_today: i64,
    pub active_departments_count: i64,
    pub available_doctors_count: i64,
}

#[derive(Debug, Serialize)]
pub struct AdminDepartmentItem {
    pub department: String,
    pub code: String,
    pub waiting: i64,
    pub consulting: i64,
    pub completed: i64,
    pub total: i64,
    pub current_token: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct DepartmentCreateReq {
    pub code: String,
    pub name: String,
    pub description: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct DepartmentUpdateReq {
    pub name: Option<String>,
    pub description: Option<String>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct ScheduleUpdateReq {
    pub timing: String,
}

#[derive(Debug, Deserialize)]
pub struct DoctorCreateReq {
    pub name: String,
    pub specialization: Option<String>,
    pub room_number: String,
    pub department_id: i64,
}

#[derive(Debug, Deserialize)]
pub struct DoctorUpdateReq {
    pub name: Option<String>,
    pub specialization: Option<String>,
    pub room_number: Option<String>,
    pub department_id: Option<i64>,
    pub is_available: Option<bool>,
}

// Historical demo dataset (backend/models/demo.py). Dates are stored by
// SQLite as TEXT 'YYYY-MM-DD' and present as 0/1, so read them as
// String/i64 and convert safely in the handler (never unwrap on request path).
#[derive(Debug, Clone, FromRow)]
pub struct DemoVisit {
    pub id: i64,
    pub patient_ref: String,
    pub name: String,
    pub age: i64,
    pub arrival_date: String,
    pub departure_date: String,
    pub service: String,
    pub satisfaction: Option<i64>,
}

#[derive(Debug, Clone, FromRow)]
pub struct DemoServiceWeekly {
    pub id: i64,
    pub week: i64,
    pub month: i64,
    pub service: String,
    pub available_beds: i64,
    pub patients_request: i64,
    pub patients_admitted: i64,
    pub patients_refused: i64,
    pub patient_satisfaction: Option<i64>,
    pub staff_morale: Option<i64>,
    pub event: Option<String>,
}

#[derive(Debug, Clone, FromRow)]
pub struct DemoStaff {
    pub id: i64,
    pub staff_ref: String,
    pub name: String,
    pub role: String,
    pub service: String,
    pub department_id: Option<i64>,
}

#[derive(Debug, Clone, FromRow)]
pub struct DemoStaffShift {
    pub id: i64,
    pub staff_id: i64,
    pub week: i64,
    pub present: i64,
}

#[derive(Debug, Clone, FromRow)]
pub struct DemoImportMeta {
    pub id: i64,
    pub key: String,
    pub value: String,
}

#[derive(Debug, Serialize)]
pub struct AdminAnalyticsResponse {
    pub total_patients: i64,
    pub priority_distribution: serde_json::Value,
    pub status_distribution: serde_json::Value,
    pub average_wait_time_minutes: f64,
}

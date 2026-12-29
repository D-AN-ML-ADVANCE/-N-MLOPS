"use client";

import { useSyncExternalStore } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";

export type PortalRole = "admin" | "hospital" | "staff";

export type PortalSession = {
  role: PortalRole;
  name: string;
  token: string;
};

export type PatientSession = {
  phone: string;
  token: string;
};

const PORTAL_KEY = "queueless.portal";
const PATIENT_KEY = "queueless.patient";
const PORTAL_EVENT = "queueless:portal-changed";
const PATIENT_EVENT = "queueless:patient-changed";

/** Route each portal role lands on after signing in. */
export const ROLE_ROUTES: Record<PortalRole, string> = {
  admin: "/admin",
  hospital: "/hospital",
  staff: "/doctor",
};

export const LOGIN_ROUTES: Record<PortalRole, string> = {
  admin: "/login/admin",
  hospital: "/login/hospital",
  staff: "/login/staff",
};

let portalCache: PortalSession | null = null;
let patientCache: PatientSession | null = null;

const PORTAL_ROLES_SET = new Set<string>(["admin", "hospital", "staff"]);

/**
 * True for a JWT-shaped token that must not be trusted as a session:
 * exp already past, or exp present but not a finite number. The server
 * (PyJWT) rejects a non-integer exp outright, so mirror that here instead
 * of letting a hand-edited string/null exp slip past client validation.
 * Opaque (non-JWT-shaped) tokens are left to the server.
 */
function isExpiredJwt(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload: unknown = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    if (payload && typeof payload === "object" && "exp" in payload) {
      const exp = (payload as { exp: unknown }).exp;
      return typeof exp !== "number" || !Number.isFinite(exp) || exp * 1000 <= Date.now();
    }
  } catch {
    return false;
  }
  return false;
}

function isValidPortalSession(v: unknown): v is PortalSession {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.token === "string" &&
    s.token.length > 0 &&
    typeof s.name === "string" &&
    s.name.trim().length > 0 &&
    typeof s.role === "string" &&
    PORTAL_ROLES_SET.has(s.role) &&
    !isExpiredJwt(s.token)
  );
}

function isValidPatientSession(v: unknown): v is PatientSession {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.token === "string" &&
    s.token.length > 0 &&
    typeof s.phone === "string" &&
    s.phone.trim().length > 0 &&
    !isExpiredJwt(s.token)
  );
}

function dropCorruptPortal(): null {
  portalCache = null;
  try { window.localStorage.removeItem(PORTAL_KEY); } catch { /* ignore */ }
  return null;
}

function dropCorruptPatient(): null {
  patientCache = null;
  try { window.localStorage.removeItem(PATIENT_KEY); } catch { /* ignore */ }
  return null;
}

function readPortal(): PortalSession | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PORTAL_KEY);
  } catch {
    return portalCache; // storage itself unavailable (privacy mode): in-memory fallback
  }
  if (!raw) {
    portalCache = null;
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return dropCorruptPortal();
  }
  if (!isValidPortalSession(parsed)) return dropCorruptPortal();
  if (
    portalCache &&
    portalCache.token === parsed.token &&
    portalCache.role === parsed.role &&
    portalCache.name === parsed.name
  ) {
    return portalCache;
  }
  portalCache = parsed;
  return portalCache;
}

function readPatient(): PatientSession | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PATIENT_KEY);
  } catch {
    return patientCache;
  }
  if (!raw) {
    patientCache = null;
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return dropCorruptPatient();
  }
  if (!isValidPatientSession(parsed)) return dropCorruptPatient();
  if (patientCache && patientCache.token === parsed.token && patientCache.phone === parsed.phone) {
    return patientCache;
  }
  patientCache = parsed;
  return patientCache;
}

function subscribe(onStoreChange: () => void, storageKey: string, eventName: string): () => void {
  const handler = (e: Event) => {
    // Cross-tab storage events fire for every key; only react to ours (or a full clear, key === null).
    if (e.type === "storage") {
      const se = e as StorageEvent;
      if (se.key !== null && se.key !== storageKey) return;
    }
    onStoreChange();
  };
  window.addEventListener("storage", handler);
  window.addEventListener(eventName, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(eventName, handler);
  };
}

const subscribePortal = (cb: () => void) => subscribe(cb, PORTAL_KEY, PORTAL_EVENT);
const subscribePatient = (cb: () => void) => subscribe(cb, PATIENT_KEY, PATIENT_EVENT);

export function setPortalSession(session: PortalSession): void {
  try {
    window.localStorage.setItem(PORTAL_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable; the in-memory cache still serves this tab.
  }
  portalCache = session;
  window.dispatchEvent(new Event(PORTAL_EVENT));
}

export function clearPortalSession(): void {
  try {
    window.localStorage.removeItem(PORTAL_KEY);
  } catch {
    // ignore
  }
  portalCache = null;
  window.dispatchEvent(new Event(PORTAL_EVENT));
}

export function setPatientSession(phone: string, token: string): void {
  const session: PatientSession = { phone, token };
  try {
    window.localStorage.setItem(PATIENT_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
  patientCache = session;
  window.dispatchEvent(new Event(PATIENT_EVENT));
}

export function clearPatientSession(): void {
  try {
    window.localStorage.removeItem(PATIENT_KEY);
  } catch {
    // ignore
  }
  patientCache = null;
  window.dispatchEvent(new Event(PATIENT_EVENT));
}

export function usePortalSession(): PortalSession | null {
  return useSyncExternalStore(subscribePortal, readPortal, () => null);
}

export function usePatientSession(): PatientSession | null {
  return useSyncExternalStore(subscribePatient, readPatient, () => null);
}

/**
 * False during SSR and the hydrating render, true from the first client update.
 *
 * `useSyncExternalStore` serves the server snapshot (null) for the hydrating
 * render, so guards that redirect on a missing session must wait for this flag
 * or a signed-in reload would bounce through the login page.
 */
const subscribeNothing = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false
  );
}

/** Non-hook accessor for fetch call sites. */
export function getPatientSession(): PatientSession | null {
  return readPatient();
}

function authHeader(token: string | undefined): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function portalHeaders(): Record<string, string> {
  return authHeader(readPortal()?.token);
}

export function patientHeaders(): Record<string, string> {
  return authHeader(readPatient()?.token);
}

/** fetch() with the portal (staff) Authorization header attached. */
export async function portalFetch(path: string, init: RequestInit = {}): Promise<Response> {
  // new Headers() handles plain objects, Headers instances, and tuples;
  // spreading init.headers dropped every header when it was a Headers instance.
  const headers = new Headers(init.headers);
  const auth = portalHeaders();
  if (auth.Authorization) headers.set("Authorization", auth.Authorization);
  const response = await fetchWithTimeout(apiUrl(path), {
    ...init,
    headers,
  });
  if (response.status === 401) clearPortalSession();
  return response;
}

/** fetch() with the patient OTP-session Authorization header attached. */
export async function patientFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const owner = readPatient();
  const auth = authHeader(owner?.token);
  if (auth.Authorization) headers.set("Authorization", auth.Authorization);
  const response = await fetchWithTimeout(apiUrl(path), {
    ...init,
    headers,
  });
  if (response.status === 401 && readPatient() === owner) clearPatientSession();
  return response;
}

// The API stores naive UTC dates and uses IST for the hospital day.
const hospitalDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata" });

export function isTodayVisit(created: unknown): boolean {
  if (typeof created !== "string") return false;
  const time = Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(created) ? created : created + "Z");
  return Number.isFinite(time) && hospitalDay.format(time) === hospitalDay.format(Date.now());
}

/**
 * Where a patient with a verified session should land next.
 *
 * Opens their live token when the number holds an ACTIVE visit (awaiting assignment, waiting,
 * called, consulting) and falls back to the registration form otherwise.
 * A terminal visit (completed, cancelled, skipped) must never trap the
 * patient on an old token page — they came back for a new token.
 */
export async function patientLandingRoute(phone: string): Promise<string> {
  try {
    const response = await patientFetch(`/patients/by-phone/${encodeURIComponent(phone)}`);
    if (response.ok) {
      const record = await response.json();
      if (
        record &&
        record.requires_verification !== true &&
        (!record.created_at || isTodayVisit(record.created_at)) &&
        (!record.phone || record.phone === phone) &&
        typeof record.id === "number"
      ) {
        const status = String(record.status ?? "").toLowerCase();
        if (["awaiting_assignment", "waiting", "called", "consulting"].includes(status)) {
          return `/queue/${record.id}`;
        }
      }
    }
  } catch {
    // Fall through to registration when the lookup is unavailable.
  }
  return "/register";
}

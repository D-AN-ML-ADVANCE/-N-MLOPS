"use client";

import { useSyncExternalStore } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { phoneCountry } from "@/lib/phone";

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
function invalidJwt(token: string, role?: PortalRole, phone?: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload: unknown = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    // Claims can only disqualify a stored role, never grant one.
    if (!payload || typeof payload !== "object") return true;
    if ("kind" in payload && payload.kind !== (role ? "staff" : "patient")) return true;
    if (role && "role" in payload && payload.role !== role) return true;
    if (phone && "phone" in payload && payload.phone !== phone) return true;
    if (payload && typeof payload === "object" && "exp" in payload) {
      const exp = (payload as { exp: unknown }).exp;
      return typeof exp !== "number" || !Number.isFinite(exp) || exp * 1000 <= Date.now();
    }
  } catch {
    return true;
  }
  return false;
}

function isValidPortalSession(v: unknown): v is PortalSession {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.token === "string" &&
    s.token.trim().length > 0 &&
    typeof s.name === "string" &&
    s.name.trim().length > 0 &&
    typeof s.role === "string" &&
    PORTAL_ROLES_SET.has(s.role) &&
    !invalidJwt(s.token, s.role as PortalRole)
  );
}

export function isValidPatientSession(v: unknown): v is PatientSession {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.token === "string" &&
    s.token.trim().length > 0 &&
    typeof s.phone === "string" &&
    (process.env.NEXT_PUBLIC_EMAIL_ONLY === "true"
      ? /^em_[a-f0-9]{64}$/.test(s.phone)
      : Boolean(phoneCountry(s.phone))) &&
    !invalidJwt(s.token, undefined, s.phone)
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
    return isValidPortalSession(portalCache) ? portalCache : null;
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
    return isValidPatientSession(patientCache) ? patientCache : null;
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

function watchSession(cb: () => void, key: string, event: string) {
  const unsubscribe = subscribe(cb, key, event);
  // Catch expiry even on idle screens, including restored browser tabs.
  const timer = window.setInterval(cb, 10_000);
  window.addEventListener("pageshow", cb);
  window.addEventListener("focus", cb);
  return () => {
    unsubscribe();
    window.clearInterval(timer);
    window.removeEventListener("pageshow", cb);
    window.removeEventListener("focus", cb);
  };
}
const subscribePortal = (cb: () => void) => watchSession(cb, PORTAL_KEY, PORTAL_EVENT);
const subscribePatient = (cb: () => void) => watchSession(cb, PATIENT_KEY, PATIENT_EVENT);

export function setPortalSession(session: PortalSession): void {
  try {
    window.localStorage.setItem(PORTAL_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable; the in-memory cache still serves this tab.
  }
  portalCache = session;
  window.dispatchEvent(new Event(PORTAL_EVENT));
}

// Explicit user action only. A denied read must not revoke another valid session.
function revoke(token?: string) {
  if (!token) return;
  void fetch(apiUrl("/auth/logout"), {
    method: "POST", headers: authHeader(token), keepalive: true, cache: "no-store",
  }).catch(() => { /* Local sign-out must work offline too. */ });
}

export function signOutPortalSession() {
  revoke(readPortal()?.token);
  clearPortalSession();
}

export function signOutPatientSession() {
  revoke(readPatient()?.token);
  clearPatientSession();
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
  clearVisitState();
  window.dispatchEvent(new Event(PATIENT_EVENT));
}

function clearVisitState() {
  try {
    const keys = ["pendingVerifyPhone", "verifiedPhone", "phoneVerified", "queueless.selectedVisit"];
    for (const key of Object.keys(sessionStorage)) {
      if (keys.includes(key) || key.startsWith("ql.room.seen.")) sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. */ }
}

export function watchOtherTabs() {
  function changed(event: StorageEvent) {
    if (event.key !== null && event.key !== PATIENT_KEY && event.key !== PORTAL_KEY) return;
    if (event.key !== PORTAL_KEY) clearVisitState();
    // Discard private forms and in-flight responses belonging to the previous user.
    if (event.oldValue || event.key === null) window.location.reload();
  }
  function restored(event: PageTransitionEvent) {
    if (event.persisted) window.location.reload();
  }
  window.addEventListener("storage", changed);
  window.addEventListener("pageshow", restored);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("pageshow", restored);
  };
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
  const owner = readPortal();
  const auth = authHeader(owner?.token);
  if (auth.Authorization) headers.set("Authorization", auth.Authorization);
  const response = await fetchWithTimeout(apiUrl(path), {
    ...init,
    headers,
  });
  if (owner !== readPortal()) throw new DOMException("Portal session changed", "AbortError");
  if (owner && response.status === 403 && typeof window !== 'undefined' && path !== '/operations/me') {
    window.dispatchEvent(new Event('queueless:forbidden'));
  }
  // A forbidden operation need not invalidate an otherwise valid session.
  // A denied workspace read, however, must also remove previously loaded data.
  const workspaceRead = /^(?:\/admin\/(?:overview|department-load|analytics)|\/hospital\/overview|\/patients|\/rooms(?:\/(?:snapshot|awaiting|\d+\/queue))?)(?:\?|$)/.test(path)
    && (init.method ?? "GET").toUpperCase() === "GET";
  if (owner && (response.status === 401 || (response.status === 403 && workspaceRead && response.headers.get('X-Operations-Policy') !== 'v2'))) {
    clearPortalSession();
  }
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

// The API stores naive UTC dates and uses ICT for the hospital day.
const hospitalDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });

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
export async function familyDestination(phone: string, fallback: string): Promise<string> {
  const owner = getPatientSession();
  if (!owner || owner.phone !== phone) return fallback;
  try {
    const res = await patientFetch("/patients/mine/active", { cache: "no-store" });
    const visits = res.ok && await res.json();
    if (owner === getPatientSession() && Array.isArray(visits) && visits.length > 1) return "/register?visits=1";
  } catch { /* The individual ticket still checks ownership. */ }
  return fallback;
}

export async function patientLandingRoute(phone: string): Promise<string> {
  const owner = getPatientSession();
  if (!owner || owner.phone !== phone) return '/verify';
  try {
    // Only an authenticated, successful empty list proves there is no active ticket.
    // Day boundaries and family selection are owned by the server, not the device clock.
    const res = await patientFetch('/patients/mine/active', { cache: 'no-store' });
    const rows = res.ok ? await res.json() : null;
    if (owner !== getPatientSession()) return '/verify';
    if (Array.isArray(rows)) {
      if (!rows.length) return '/register';
      if (rows.length === 1 && Number.isSafeInteger(rows[0]?.id) && rows[0].id > 0)
        return '/queue/' + rows[0].id;
    }
  } catch { /* Retry from the ticket list, never assume an empty queue. */ }
  return owner === getPatientSession() ? '/register?visits=1' : '/verify';
}

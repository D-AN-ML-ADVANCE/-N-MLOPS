"use client";

// Persist only routing context, never a patient, token, or clinical draft.
export function rememberRoomFilter(service: string, roomId?: number | null) {
  const url = new URL(window.location.href);
  url.searchParams.set('service', service);
  if (roomId == null) url.searchParams.delete('room');
  else url.searchParams.set('room', String(roomId));
  window.history.replaceState(null, '', url);
}

/**
 * Thin client for the reception-dispatch API (branch `dieuphoi`).
 *
 * Wraps `portalFetch` from `lib/auth.ts` (staff/admin token + `/api` base via
 * `lib/api.ts`). Error bodies from FastAPI may be a plain string or a dict
 * with a `message` (409 conflicts carry a fresh snapshot); `apiErrorMessage`
 * normalizes that for banners.
 */

import { getPatientSession, patientFetch, portalFetch, portalHeaders } from "@/lib/auth";
import { apiUrl, isNetworkError, isTimeoutError } from "@/lib/api";
import { HttpStatusError } from "@/lib/fetch-state";

export type RoomServiceInfo = {
  service_code: string;
  avg_minutes: number | null;
};

export type RoomInfo = {
  id: number;
  code: string;
  name: string;
  department_code: string | null;
  services: RoomServiceInfo[];
  map_x?: number | null;
  map_y?: number | null;
};

export type RoomSummary = {
  awaiting_desk?: boolean;
  room_id: number;
  code: string;
  name: string;
  department_code: string | null;
  eligible: boolean;
  position_status: "ready" | "busy" | "called" | "paused" | "unconfirmed" | "closed" | string;
  has_active_shift: boolean;
  shift_id: number | null;
  accepts_new: boolean;
  staff_checked_in: boolean;
  supports_service?: boolean;
  waiting_count: number;
  called_token: number | null;
  consulting_token: number | null;
  avg_minutes: number;
  estimated_wait_minutes: number;
  room_version: number;
  last_assigned_at: string | null;
  map_x?: number | null;
  map_y?: number | null;
  signal_age_seconds?: number | null;
  signal_fresh?: boolean | null;
  cadence_seconds?: number | null;
  median_consult_minutes?: number | null;
  last_signal_at?: string | null;
};

export type RoomSnapshot = {
  unassigned_count?: number;
  forecast?: { version: number; minutes: number; fallback: boolean };
  service: string;
  generated_at: string;
  recommended_room_code: string | null;
  eligible_rooms: RoomSummary[];
  rooms: RoomSummary[];
};

export type TransferSuggestion = {
  source_room_code: string;
  target_room_code: string;
  source_waiting_count: number;
  target_waiting_count: number;
  source_estimated_wait_minutes: number;
  target_estimated_wait_minutes: number;
  saved_minutes: number;
};

export type TransferSuggestions = {
  service: string;
  generated_at: string;
  suggestions: TransferSuggestion[];
};

export type ReceptionVisit = {
  awaiting_desk?: boolean;
  visit_step?: string;
  id: number;
  patient_id: number;
  name: string;
  phone: string;
  service: string | null;
  token_number: number;
  status: string;
  priority: string | null;
  symptoms: string | null;
  created_at: string | null;
  called_at: string | null;
  consulted_at: string | null;
  completed_at: string | null;
  room_id: number | null;
  room_code: string | null;
  assignment_id: number | null;
};

export type AssignmentResult = {
  id: number;
  assignment_id: number;
  patient_id: number;
  token_number: number | null;
  room_id: number;
  room_code: string | null;
  from_room_code?: string;
  shift_id: number | null;
  status: string;
  reason: string | null;
  assigned_at: string | null;
  closed_at: string | null;
  room_version: number;
};

export type RoomShiftInfo = {
  id: number;
  room_id: number;
  staff_name: string;
  open_at: string | null;
  close_at: string | null;
  accepts_new: boolean;
  status: string;
  checked_in_at: string | null;
  last_signal_at: string | null;
};

export type JourneyAssignment = {
  room_code: string | null;
  room_name: string | null;
  status: string;
  reason: string | null;
  assigned_at: string | null;
  closed_at: string | null;
};

export type JourneyEvent = {
  type: string;
  room_code: string | null;
  at: string | null;
};

export type VisitJourney = {
  care_target?: string | null;
  care_remaining?: string[];
  handoffs?: {source:string; target:string; at:string; returned:boolean}[];
  visit: ReceptionVisit;
  current_room_code: string | null;
  assignments: JourneyAssignment[];
  events: JourneyEvent[];
  next_step: string;
};

export type VisitEventType =
  | "call" | "consult" | "complete" | "skip" | "cancel" | "absent";

/** POST /rooms/{room_id}/signal response (backend may add fields). */
export type RoomSignalResult = {
  room_id?: number;
  last_signal_at?: string | null;
  signal_age_seconds?: number | null;
  signal_fresh?: boolean | null;
  cadence_seconds?: number | null;
  [key: string]: unknown;
};

export type PermissionMatrixEntry = {
  role?: string;
  staff_name?: string;
  room_id?: number | null;
  room_code?: string | null;
  actions?: string[];
  [key: string]: unknown;
};

/** GET /rooms/permission-matrix may be a dict wrapping entries or a list. */
export type PermissionMatrix =
  | PermissionMatrixEntry[]
  | {
      entries?: PermissionMatrixEntry[];
      matrix?: PermissionMatrixEntry[];
      [key: string]: unknown;
    };

export type SeedDemoResult = {
  rooms?: RoomInfo[];
  created?: unknown;
  seeded?: unknown;
  [key: string]: unknown;
};

export type VisitQr = {
  visit_id: number;
  payload: string;
  signature: string;
  token_number?: number | null;
  room_code?: string | null;
  [key: string]: unknown;
};

export type QrVerifyResult = {
  valid: boolean;
  visit_id?: number;
  [key: string]: unknown;
};

export type ClinicalOrder = {
  id: number;
  visit_id?: number;
  patient_id?: number;
  room_id?: number | null;
  type?: string;
  note?: string | null;
  status?: string;
  created_at?: string | null;
  completed_at?: string | null;
  completed_by?: string | null;
  [key: string]: unknown;
};
/** Alias: backend calls each order a clinical step. */
export type ClinicalStep = ClinicalOrder;

export function idempotencyKey(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

async function jsonRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await portalFetch(path, init);
  const data = (await response.json().catch(() => null)) as T | null;
  if (!response.ok) {
    throw new Error(apiErrorMessage(data, `Request failed (${response.status})`));
  }
  return data as T;
}

function jsonBody(body: unknown): RequestInit {
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

/** Human-readable message out of a FastAPI error body (string or {message}). */
export function apiErrorMessage(data: unknown, fallback: string): string {
  if (typeof data === "string" && data.trim()) return data.trim();
  if (data && typeof data === "object") {
    const record = data as { detail?: unknown; message?: unknown };
    if ("detail" in record) {
      const detail = record.detail;
      if (typeof detail === "string" && detail.trim()) return detail.trim();
      if (detail && typeof detail === "object" && "message" in detail) {
        const msg = (detail as { message: unknown }).message;
        if (typeof msg === "string" && msg.trim()) return msg.trim();
      }
      if (Array.isArray(detail)) {
        for (const item of detail) {
          const msg =
            item && typeof item === "object" && "msg" in item
              ? (item as { msg?: unknown }).msg
              : undefined;
          if (typeof msg === "string" && msg.trim()) return msg.trim();
        }
      }
    }
    // Some proxies return `{ message: "..." }` without FastAPI's detail wrapper.
    if (typeof record.message === "string" && record.message.trim()) return record.message.trim();
  }
  return fallback;
}

/**
 * User-facing error text from an unknown throwable.
 *
 * Network/timeout failures have no useful server message (fetch throws the raw
 * "Failed to fetch" TypeError, timeout a DOMException), so when a translator is
 * supplied they map to the existing localized keys. Real HTTP errors thrown by
 * jsonRequest keep their server-provided message. The network check must stay
 * ahead of the generic message branch: TypeError extends Error and its message
 * would otherwise leak through.
 */
export function errorText(
  err: unknown,
  fallback: string,
  translate?: (key: "login.errorUnreachable" | "common.errorTimeout") => string,
): string {
  if (translate && isNetworkError(err)) return translate("login.errorUnreachable");
  if (translate && isTimeoutError(err)) return translate("common.errorTimeout");
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return fallback;
}

export async function listRooms(): Promise<RoomInfo[]> {
  return jsonRequest<RoomInfo[]>("/rooms", { method: "GET" });
}

export async function createRoom(payload: {
  code: string;
  name: string;
  department_code?: string | null;
  services: RoomServiceInfo[];
  map_x?: number | null;
  map_y?: number | null;
}): Promise<RoomInfo> {
  return jsonRequest<RoomInfo>("/rooms", { method: "POST", ...jsonBody(payload) });
}

export async function createShift(payload: {
assigned_user_id?: number;
  room_id: number;
  staff_name: string;
  open_at: string;
  close_at: string;
  accepts_new: boolean;
}): Promise<RoomShiftInfo> {
  return jsonRequest<RoomShiftInfo>("/rooms/shifts", {
    method: "POST",
    ...jsonBody(payload),
  });
}

export const legacyShifts = (signal: AbortSignal) =>
  jsonRequest<{ as_of: string; shifts: RoomShiftInfo[] }>("/rooms/shifts/legacy", { cache: "no-store", signal });

export function roomName(room: Pick<RoomInfo, "code" | "name" | "department_code">) {
  const name = room.name.trim();
  return !name || name === room.code || /^(no[t ]?found|null|undefined)$/i.test(name)
    ? room.department_code || "" : name;
}

export async function checkInShift(shiftId: number): Promise<RoomShiftInfo> {
  return jsonRequest<RoomShiftInfo>(`/rooms/shifts/${shiftId}/check-in`, {
    method: "POST",
  });
}

export async function getSnapshot(service: string, signal?: AbortSignal): Promise<RoomSnapshot> {
  return jsonRequest<RoomSnapshot>(
    `/rooms/snapshot?service=${encodeURIComponent(service)}`,
    { method: "GET", signal }
  );
}

export async function getTransferSuggestions(service: string): Promise<TransferSuggestions> {
  return jsonRequest<TransferSuggestions>(
    `/rooms/transfer-suggestions?service=${encodeURIComponent(service)}`,
    { method: "GET" }
  );
}

export type DispatchTicket = Pick<ReceptionVisit, 'id' | 'patient_id' | 'token_number' | 'name' | 'service' | 'status' | 'room_id' | 'assignment_id'>;
export type DispatchQueues = Record<number, DispatchTicket[]>;

export function dispatchBoard(service: string) {
  return jsonRequest<{snapshot: RoomSnapshot; queues: DispatchQueues}>(
    '/rooms/dispatch-board?service=' + encodeURIComponent(service), { method: 'GET', cache: 'no-store' });
}

export async function listAwaiting(): Promise<ReceptionVisit[]> {
  return jsonRequest<ReceptionVisit[]>("/rooms/awaiting", { method: "GET", cache: "no-store" });
}

export async function getRoomQueue(roomId: number, signal?: AbortSignal): Promise<ReceptionVisit[]> {
  return jsonRequest<ReceptionVisit[]>(`/rooms/${roomId}/queue`, { method: "GET", signal });
}

export async function createVisit(payload: {
  name: string;
  age: number;
  additional_member?: boolean;
  service: string;
  priority?: string;
  symptoms?: string | null;
} & ({ phone: string } | { email: string }), requestKey = idempotencyKey("intake")): Promise<ReceptionVisit> {
  return jsonRequest<ReceptionVisit>("/rooms/visits", {
    method: "POST",
    ...jsonBody({
      ...payload,
      priority: payload.priority ?? "regular",
      idempotency_key: requestKey,
    }),
  });
}

export async function createAssignment(payload: {
  patient_id: number;
  room_id: number;
  expected_room_version: number;
}): Promise<AssignmentResult> {
  return jsonRequest<AssignmentResult>("/rooms/assignments", {
    method: "POST",
    ...jsonBody({ ...payload, idempotency_key: idempotencyKey("assign") }),
  });
}

export async function transferVisit(payload: {
  patient_id: number;
  to_room_id: number;
  expected_assignment_id?: number;
  expected_from_version: number;
  expected_to_version: number;
  reason?: string | null;
}): Promise<AssignmentResult> {
  return jsonRequest<AssignmentResult>("/rooms/assignments/transfer", {
    method: "POST",
    ...jsonBody({ ...payload, idempotency_key: idempotencyKey("transfer") }),
  });
}

export function callFromDesk(room: RoomSummary, next: DispatchTicket) {
  return jsonRequest<ReceptionVisit>(`/rooms/visits/${next.id}/events`, {
    method: "POST",
    ...jsonBody({ type: "call", desk_call: true, room_id: room.room_id,
      expected_assignment_id: next.assignment_id, expected_room_version: room.room_version,
      idempotency_key: idempotencyKey("desk-call") }),
  });
}

export async function recordVisitEvent(
  patientId: number,
  type: VisitEventType
): Promise<ReceptionVisit> {
  return jsonRequest<ReceptionVisit>(`/rooms/visits/${patientId}/events`, {
    method: "POST",
    ...jsonBody({ type, idempotency_key: idempotencyKey("event") }),
  });
}

export async function cancelVisit(patientId: number, expected?: DispatchTicket): Promise<ReceptionVisit> {
  if (!expected) return recordVisitEvent(patientId, "cancel");
  return jsonRequest<ReceptionVisit>(`/rooms/visits/${patientId}/events`, {
    method: "POST",
    ...jsonBody({ type: "cancel", idempotency_key: idempotencyKey("cancel"),
      expected_status: expected.status, expected_assignment_id: expected.assignment_id }),
  });
}

export async function markAbsent(patientId: number): Promise<ReceptionVisit> {
  return recordVisitEvent(patientId, "absent");
}
/** Alias matching the "absent" event name. */
export const absentVisit = markAbsent;

export async function sendRoomSignal(roomId: number): Promise<RoomSignalResult> {
  return jsonRequest<RoomSignalResult>(`/rooms/${roomId}/signal`, { method: "POST" });
}

export async function getPermissionMatrix(): Promise<PermissionMatrix> {
  return jsonRequest<PermissionMatrix>("/rooms/permission-matrix", { method: "GET" });
}

export async function seedDemoRooms(): Promise<SeedDemoResult> {
  return jsonRequest<SeedDemoResult>("/rooms/seed-demo", { method: "POST" });
}

export async function getVisitQr(visitId: number): Promise<VisitQr> {
  return jsonRequest<VisitQr>(`/rooms/visits/${visitId}/qr`, { method: "GET" });
}

export async function verifyQr(payload: string, signature: string): Promise<QrVerifyResult> {
  return jsonRequest<QrVerifyResult>("/rooms/visits/qr/verify", {
    method: "POST",
    ...jsonBody({ payload, signature }),
  });
}

export async function createClinicalOrder(
  visitId: number,
  payload: { type: string; note?: string | null }
): Promise<ClinicalOrder> {
  return jsonRequest<ClinicalOrder>(`/rooms/visits/${visitId}/clinical/orders`, {
    method: "POST",
    ...jsonBody(payload),
  });
}

export async function completeClinicalStep(stepId: number): Promise<ClinicalOrder> {
  return jsonRequest<ClinicalOrder>(`/rooms/clinical/${stepId}/complete`, { method: "POST" });
}

export async function getClinicalOrders(visitId: number, signal?: AbortSignal): Promise<ClinicalOrder[]> {
  return jsonRequest<ClinicalOrder[]>(`/rooms/visits/${visitId}/clinical/orders`, {
    method: "GET", signal,
  });
}

/**
 * Patient journey (UC07). Uses the patient OTP session when present,
 * otherwise the portal (staff) session; the API enforces ownership (403
 * for another patient's phone) either way.
 */
export async function getJourney(visitId: number): Promise<VisitJourney> {
  const path = `/rooms/visits/${visitId}/journey`;
  const response = getPatientSession()
    ? await patientFetch(path, { method: "GET" })
    : await portalFetch(path, { method: "GET" });
  const data = (await response.json().catch(() => null)) as VisitJourney | null;
  if (!response.ok) {
    // Carry the status so the journey screen can tell "not found"/"forbidden"
    // apart from a generic failure and pick the right localized card.
    throw new HttpStatusError(
      response.status,
      apiErrorMessage(data, `Request failed (${response.status})`)
    );
  }
  return data as VisitJourney;
}

// ---------------------------------------------------------------------------
// SSE stream client (UC08)
// ---------------------------------------------------------------------------

export interface SnapshotStreamHandlers {
  onFrame: (snapshot: RoomSnapshot) => void;
  onError?: (error: Error) => void;
  onClose?: () => void;
}

/**
 * Open an authenticated SSE stream against GET /rooms/stream.
 *
 * The native `EventSource` API cannot set the Authorization header, so this
 * helper uses fetch() and a ReadableStream instead. Callers must pass an
 * AbortSignal to stop the stream and clean up on unmount.
 *
 * Returns a close function that aborts the underlying fetch request.
 */
export function openSnapshotStream(
  service: string,
  handlers: SnapshotStreamHandlers,
  signal?: AbortSignal,
): () => void {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onOuterAbort, { once: true });
  }

  void (async () => {
    try {
      const response = await fetch(
        apiUrl(`/rooms/stream?service=${encodeURIComponent(service)}`),
        { headers: portalHeaders(), signal: controller.signal },
      );
      if (!response.ok || !response.body) {
        handlers.onError?.(new Error(`Stream failed (${response.status})`));
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n\n")) !== -1) {
          const rawFrame = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          for (const line of rawFrame.split("\n")) {
            if (line.startsWith("data: ")) {
              const payload = JSON.parse(line.slice(6)) as RoomSnapshot;
              handlers.onFrame(payload);
            }
          }
        }
      }
      handlers.onClose?.();
    } catch (err) {
      if (!controller.signal.aborted) {
        handlers.onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      if (signal) signal.removeEventListener("abort", onOuterAbort);
    }
  })();

  return () => controller.abort();
}

export type StaffAssignment = {
  id: number;
  name: string;
  department_id: number | null;
  doctor_id: number | null;
  capabilities: string[];
  revision: number;
};
export type Directory = {
  staff: StaffAssignment[];
  doctors: { id: number; name: string; department_id: number }[];
  departments: { id: number; name: string; code: string }[];
};
export type OperationalShift = RoomShiftInfo & {
  room_code: string;
  room_name: string;
  assigned_user_id: number | null;
  pending_user_id: number | null;
  checked_in_by: number | null;
  actions: Record<"check_in" | "signal", { allowed: boolean; reason_code: string }>;
};
export type AuditEntry = {
  id: number;
  actor_id: number;
  action: string;
  target: string;
  reason: string;
  created_at: string;
};

export function eligibleStaff(directory: Directory, departmentCode?: string | null) {
  const department = directory.departments.find(d => d.code.trim().toLowerCase() === departmentCode?.trim().toLowerCase());
  return directory.staff.filter(s => s.department_id === department?.id && s.capabilities.includes("shift"));
}

export const getDirectory = () => jsonRequest<Directory>("/operations/directory", {});
export const getAudit = (filters = "") => jsonRequest<AuditEntry[]>(
  "/operations/audit" + (filters ? "?" + filters : ""), { cache: "no-store" });
export const listShifts = (mine: boolean) =>
  jsonRequest<{ shifts: OperationalShift[] }>(mine ? "/rooms/shifts/mine" : "/rooms/shifts", {});

export function saveAssignment(id: number, payload: Omit<StaffAssignment, "id" | "name">) {
  return jsonRequest(`/operations/staff/${id}`, { method: "PUT", ...jsonBody(payload) });
}
export function handover(id: number, assigned_user_id: number | null) {
  return jsonRequest(`/rooms/shifts/${id}/handover`, {
    method: "POST", ...jsonBody({ assigned_user_id }),
  });
}
export function createException(payload: {
  admin_pin: string;
  reason: string;
  room_id: number;
  assigned_user_id: number;
  open_at: string;
  close_at: string;
}) {
  return jsonRequest("/operations/exception", { method: "POST", ...jsonBody(payload) });
}

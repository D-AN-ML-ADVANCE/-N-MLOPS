"use client";

/**
 * Admin room + shift setup for reception dispatch (UC05 / UC09 minimal).
 * Standalone component: intentionally NOT wired into the legacy /admin page
 * in this release (per PLAN-DIEUPHOI scope) — mount it from /admin later.
 *
 * - Create a logical room (code is stable, e.g. P101) with its services.
 * - Open a shift window for a room; the API rejects overlapping windows
 *   on the same room with 409 and keeps the original shift.
 * - Check in a freshly opened shift so the room becomes eligible.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  type Directory,
  eligibleStaff,
  checkInShift,
  createRoom,
  createShift,
  errorText,
  listRooms,
  type RoomInfo,
  type RoomShiftInfo,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", labelKey: "dept.general" },
  { code: "orthopedics", labelKey: "dept.orthopedics" },
  { code: "cardiology", labelKey: "dept.cardiology" },
  { code: "dental", labelKey: "dept.dental" },
  { code: "neurology", labelKey: "dept.neurology" },
  { code: "gastro", labelKey: "dept.gastro" },
] as const;

/** Backend RoomServiceIn rejects avg_minutes <= 0 or > 240. */
export const MAX_AVG_MINUTES = 240;

/**
 * Parse the avg-minutes input: blank means "use server default" (null);
 * anything non-numeric, non-finite, <= 0 or > 240 is rejected instead of being
 * sent as NaN/Infinity (JSON.stringify turns both into null silently).
 */
export function avgMinutesInput(raw: string): { ok: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AVG_MINUTES) return { ok: false, value: null };
  return { ok: true, value: n };
}

/** True only when both datetime-local values parse and close strictly after open. */
export function isValidShiftWindow(openAt: string, closeAt: string): boolean {
  const openMs = new Date(openAt).getTime();
  const closeMs = new Date(closeAt).getTime();
  return Number.isFinite(openMs) && Number.isFinite(closeMs) && closeMs > openMs;
}

function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RoomShifts({ directory, onCreated }: { directory?: Directory; onCreated?: () => void } = {}) {
  const { t, locale } = useI18n();
  const [department, setDepartment] = useState(directory?.departments[0]?.code ?? "");
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "error" } | null>(null);
  const busyRef = useRef(false);

  // Room form
  const [roomCode, setRoomCode] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomService, setRoomService] = useState<string>(() => SERVICE_OPTIONS.find(o => o.code === department)?.code ?? "general");
  const [roomAvg, setRoomAvg] = useState("6");

  // Shift form
  const [shiftRoomId, setShiftRoomId] = useState("");
  const [staffName, setStaffName] = useState("");
  const [openAt, setOpenAt] = useState(() => localInputValue(new Date(Date.now() - 60 * 60 * 1000)));
  const [closeAt, setCloseAt] = useState(() => localInputValue(new Date(Date.now() + 7 * 60 * 60 * 1000)));
  const [acceptsNew, setAcceptsNew] = useState(true);
  const [lastShift, setLastShift] = useState<RoomShiftInfo | null>(null);

  const candidates = directory ? eligibleStaff(directory, rooms.find(r => r.id === Number(shiftRoomId))?.department_code) : [];
  const assignee = candidates.find(s => s.id === Number(staffName));
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const loadRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const list = await listRooms();
      setRooms(list);
      setLoadError(false);
      setLoadErrorMessage("");
      // Functional update: never close over shiftRoomId (that made the
      // callback identity change on every room pick and re-fetch /rooms).
      setShiftRoomId((prev) => prev || (list[0] ? String(list[0].id) : ""));
    } catch (err) {
      setLoadError(true);
      setLoadErrorMessage(errorText(err, tRef.current("roomShifts.errorLoad"), tRef.current));
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  /** Serialize every mutating action: a rapid second click cannot double-POST. */
  async function withBusy(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!roomCode.trim() || !roomName.trim()) {
      setMessage({ text: t("roomShifts.errorCreate"), kind: "error" });
      return;
    }
    const avg = avgMinutesInput(roomAvg);
    if (!avg.ok) {
      setMessage({ text: t("roomShifts.errorCreate"), kind: "error" });
      return;
    }
    await withBusy(async () => {
      setMessage(null);
      try {
        const created = await createRoom({
          code: roomCode.trim(),
          name: roomName.trim(),
          department_code: directory ? department : roomService,
          services: [{ service_code: roomService, avg_minutes: avg.value }],
        });
        setMessage({ text: t("roomShifts.created", { code: created.code }), kind: "success" });
        setRoomCode("");
        setRoomName("");
        setShiftRoomId(String(created.id));
        if (directory) setStaffName("");
        onCreated?.();
        setLastShift(null);
        await loadRooms();
      } catch (err) {
        setMessage({
          text: errorText(err, t("roomShifts.errorCreate"), t),
          kind: "error",
        });
      }
    });
  }

  async function handleCreateShift(event: React.FormEvent) {
    event.preventDefault();
    const roomIdNum = Number(shiftRoomId);
    if (
      !Number.isFinite(roomIdNum) ||
      roomIdNum <= 0 ||
      (directory ? !assignee : !staffName.trim()) ||
      !isValidShiftWindow(openAt, closeAt)
    ) {
      setMessage({ text: t("roomShifts.errorOpenShift"), kind: "error" });
      return;
    }
    await withBusy(async () => {
      setMessage(null);
      setLastShift(null);
      try {
        const created = await createShift({
          room_id: roomIdNum,
          staff_name: assignee?.name ?? staffName.trim(),
          assigned_user_id: assignee?.id,
          open_at: new Date(openAt).toISOString(),
          close_at: new Date(closeAt).toISOString(),
          accepts_new: acceptsNew,
        });
        setLastShift(created);
        onCreated?.();
        setMessage({
          text: directory ? t("roomShifts.latestNotChecked", { id: created.id, room: created.room_id, staff: created.staff_name }) : t("roomShifts.shiftOpened", { id: created.id }),
          kind: "success",
        });
      } catch (err) {
        setMessage({
          text: errorText(err, t("roomShifts.errorOpenShift"), t),
          kind: "error",
        });
      }
    });
  }

  async function handleCheckIn() {
    if (!lastShift || lastShift.checked_in_at) return;
    await withBusy(async () => {
      setMessage(null);
      try {
        const checked = await checkInShift(lastShift.id);
        setLastShift(checked);
        setMessage({ text: t("roomShifts.checkedIn", { id: checked.id }), kind: "success" });
      } catch (err) {
        setMessage({
          text: errorText(err, t("roomShifts.errorCheckIn"), t),
          kind: "error",
        });
      }
    });
  }

  const inputClass =
    "mt-1 min-h-11 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none";

  return (
    <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm space-y-8" aria-busy={busy}>
      <div>
        <h2 className="text-base font-black text-slate-950">{t("roomShifts.heading")}</h2>
        <p className="mt-1 text-xs text-ink-subtle">
          {t("roomShifts.intro")}
        </p>
      </div>

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`rounded-2xl border p-3.5 text-xs font-semibold ${
            message.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.text}
        </p>
      )}

      <form onSubmit={handleCreateRoom} className="space-y-4" aria-busy={busy}>
        <h3 className="text-sm font-black text-ink">{t("roomShifts.createTitle")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="room-code" className="text-xs font-bold text-slate-700">
              {t("roomShifts.roomCode")}
            </label>
            <input
              id="room-code"
              name="code"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              required
              placeholder="P104"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="room-name" className="text-xs font-bold text-slate-700">
              {t("roomShifts.roomName")}
            </label>
            <input
              id="room-name"
              name="name"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          {directory && <label className="text-xs font-bold text-slate-700">{t("common.department")}
            <select required className={inputClass} value={department} onChange={e => {
              const next = e.target.value;
              setDepartment(next);
              if (SERVICE_OPTIONS.some(o => o.code === next)) setRoomService(next);
            }}>
              {directory.departments.map(d => <option key={d.id} value={d.code}>{d.name} ({d.code})</option>)}
            </select>
          </label>}
          <div>
            <label htmlFor="room-service" className="text-xs font-bold text-slate-700">
              {t("admin.colService")}
            </label>
            <select
              id="room-service"
              name="service"
              value={roomService}
              onChange={(e) => setRoomService(e.target.value)}
              className={inputClass}
            >
              {SERVICE_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {t(o.labelKey)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="room-avg" className="text-xs font-bold text-slate-700">
              {t("roomShifts.avgMinutes")}
            </label>
            <input
              id="room-avg"
              name="avg_minutes"
              type="number"
              min={1}
              max={MAX_AVG_MINUTES}
              step="0.5"
              value={roomAvg}
              onChange={(e) => setRoomAvg(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {t("roomShifts.createButton")}
        </button>
      </form>

      <form onSubmit={handleCreateShift} className="space-y-4 border-t border-slate-100 pt-6" aria-busy={busy}>
        <h3 className="text-sm font-black text-ink">{t("roomShifts.openShiftTitle")}</h3>
        {loadingRooms ? (
          <div role="status" aria-busy="true" aria-live="polite" className="space-y-3">
            <span className="sr-only">{t("rooms.loadingRooms")}</span>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : loadError && rooms.length === 0 ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-xs font-semibold text-danger">
            <span>{loadErrorMessage || t("roomShifts.errorLoad")}</span>
            <button
              type="button"
              onClick={() => void loadRooms()}
              disabled={busy || loadingRooms}
              className="inline-flex min-h-11 items-center px-2 text-xs font-bold underline disabled:opacity-50"
            >
              {t("common.retry")}
            </button>
          </div>
        ) : rooms.length === 0 ? (
          <p className="text-xs text-ink-subtle" role="status" aria-live="polite">
            {t("roomShifts.createFirst")}
          </p>
        ) : (
          <>
            {loadError && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900"
              >
                {t("state.staleTitle")} · {loadErrorMessage || t("roomShifts.errorLoad")}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="shift-room" className="text-xs font-bold text-slate-700">
                  {t("hospital.room")}
                </label>
                <select
                  id="shift-room"
                  name="room_id"
                  value={shiftRoomId}
                  onChange={(e) => {
                    setShiftRoomId(e.target.value);
                    if (directory) setStaffName("");
                    setLastShift(null);
                  }}
                  required
                  className={inputClass}
                >
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.code} — {room.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="shift-staff" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.staffOnDuty")}
                </label>
                {directory ? <select required id="shift-staff" name="assigned_user_id" value={assignee?.id ?? ""}
                  className={inputClass} onChange={e => setStaffName(e.target.value)}>
                  <option value="">{candidates.length ? t("roomShifts.staffOnDuty") : locale === "vi" ? "Chưa có nhân viên đủ quyền trực trong khoa" : "No eligible staff in this department"}</option>
                  {candidates.map(s => <option key={s.id} value={s.id}>{s.name} (#{s.id})</option>)}
                </select> : <input
                  id="shift-staff"
                  name="staff_name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  required
                  className={inputClass}
                />}
              </div>
              <div>
                <label htmlFor="shift-open" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.opensAt")}
                </label>
                <input
                  id="shift-open"
                  name="open_at"
                  type="datetime-local"
                  value={openAt}
                  onChange={(e) => setOpenAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="shift-close" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.closesAt")}
                </label>
                <input
                  id="shift-close"
                  name="close_at"
                  type="datetime-local"
                  value={closeAt}
                  min={openAt || undefined}
                  onChange={(e) => setCloseAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                name="accepts_new"
                type="checkbox"
                checked={acceptsNew}
                onChange={(e) => setAcceptsNew(e.target.checked)}
                className="h-6 w-6 rounded border-border-strong"
              />
              {t("roomShifts.acceptingNew")}
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {t("roomShifts.openButton")}
              </button>
              {!directory && <button
                type="button"
                disabled={busy || !lastShift || Boolean(lastShift.checked_in_at)}
                onClick={() => void handleCheckIn()}
                className="inline-flex min-h-11 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                {t("roomShifts.checkInLatest")}
              </button>}
            </div>
            {!directory && lastShift && (
              <p className="text-xs text-ink-subtle">
                {t(
                  lastShift.checked_in_at
                    ? "roomShifts.latestChecked"
                    : "roomShifts.latestNotChecked",
                  {
                    id: lastShift.id,
                    room: lastShift.room_id,
                    staff: lastShift.staff_name,
                  }
                )}
              </p>
            )}
          </>
        )}
      </form>
    </section>
  );
}

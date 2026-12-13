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

import { useCallback, useEffect, useState } from "react";
import {
  checkInShift,
  createRoom,
  createShift,
  listRooms,
  type RoomInfo,
  type RoomShiftInfo,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", label: "General Medicine" },
  { code: "orthopedics", label: "Orthopedics" },
  { code: "cardiology", label: "Cardiology" },
  { code: "dental", label: "Dental" },
  { code: "neurology", label: "[PERSON_NAME]" },
  { code: "gastro", label: "Gastroenterology" },
];

function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RoomShifts() {
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "error" } | null>(null);

  // Room form
  const [roomCode, setRoomCode] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomService, setRoomService] = useState("general");
  const [roomAvg, setRoomAvg] = useState("6");

  // Shift form
  const [shiftRoomId, setShiftRoomId] = useState("");
  const [staffName, setStaffName] = useState("");
  const [openAt, setOpenAt] = useState(() => localInputValue(new Date(Date.now() - 60 * 60 * 1000)));
  const [closeAt, setCloseAt] = useState(() => localInputValue(new Date(Date.now() + 7 * 60 * 60 * 1000)));
  const [acceptsNew, setAcceptsNew] = useState(true);
  const [lastShift, setLastShift] = useState<RoomShiftInfo | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      const list = await listRooms();
      setRooms(list);
      if (!shiftRoomId && list[0]) setShiftRoomId(String(list[0].id));
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Could not load rooms.",
        kind: "error",
      });
    } finally {
      setLoadingRooms(false);
    }
  }, [shiftRoomId]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const avg = roomAvg.trim() ? Number(roomAvg) : null;
      const created = await createRoom({
        code: roomCode.trim(),
        name: roomName.trim(),
        department_code: roomService,
        services: [{ service_code: roomService, avg_minutes: avg }],
      });
      setMessage({ text: `Room ${created.code} created.`, kind: "success" });
      setRoomCode("");
      setRoomName("");
      setShiftRoomId(String(created.id));
      await loadRooms();
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Could not create the room.",
        kind: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateShift(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setLastShift(null);
    try {
      const created = await createShift({
        room_id: Number(shiftRoomId),
        staff_name: staffName.trim(),
        open_at: new Date(openAt).toISOString(),
        close_at: new Date(closeAt).toISOString(),
        accepts_new: acceptsNew,
      });
      setLastShift(created);
      setMessage({
        text: `Shift #${created.id} opened. Check in to make the room eligible.`,
        kind: "success",
      });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Could not open this shift.",
        kind: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckIn() {
    if (!lastShift) return;
    setBusy(true);
    setMessage(null);
    try {
      const checked = await checkInShift(lastShift.id);
      setLastShift(checked);
      setMessage({ text: `Shift #${checked.id} checked in — room is ready.`, kind: "success" });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : "Could not check in this shift.",
        kind: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none";

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-8">
      <div>
        <h2 className="text-base font-black text-slate-950">Dispatch rooms & shifts</h2>
        <p className="mt-1 text-xs text-slate-500">
          Rooms here are logical dispatch rooms (P101, P102, …). Overlapping shift windows on the same room are
          rejected by the server.
        </p>
      </div>

      {message && (
        <p
          role="status"
          className={`rounded-2xl border p-3.5 text-xs font-semibold ${
            message.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.text}
        </p>
      )}

      <form onSubmit={handleCreateRoom} className="space-y-4">
        <h3 className="text-sm font-black text-slate-900">Create a room</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="room-code" className="text-xs font-bold text-slate-700">
              Room code
            </label>
            <input
              id="room-code"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              required
              placeholder="P104"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="room-name" className="text-xs font-bold text-slate-700">
              Room name
            </label>
            <input
              id="room-name"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="room-service" className="text-xs font-bold text-slate-700">
              Service
            </label>
            <select
              id="room-service"
              value={roomService}
              onChange={(e) => setRoomService(e.target.value)}
              className={inputClass}
            >
              {SERVICE_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="room-avg" className="text-xs font-bold text-slate-700">
              Avg minutes / visit
            </label>
            <input
              id="room-avg"
              type="number"
              min={1}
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
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Create room
        </button>
      </form>

      <form onSubmit={handleCreateShift} className="space-y-4 border-t border-slate-100 pt-6">
        <h3 className="text-sm font-black text-slate-900">Open a shift</h3>
        {loadingRooms ? (
          <p className="text-xs text-slate-400">Loading rooms…</p>
        ) : rooms.length === 0 ? (
          <p className="text-xs text-slate-500">Create a room first, then open its shift.</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="shift-room" className="text-xs font-bold text-slate-700">
                  Room
                </label>
                <select
                  id="shift-room"
                  value={shiftRoomId}
                  onChange={(e) => setShiftRoomId(e.target.value)}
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
                  Staff on duty
                </label>
                <input
                  id="shift-staff"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="shift-open" className="text-xs font-bold text-slate-700">
                  Opens at
                </label>
                <input
                  id="shift-open"
                  type="datetime-local"
                  value={openAt}
                  onChange={(e) => setOpenAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="shift-close" className="text-xs font-bold text-slate-700">
                  Closes at
                </label>
                <input
                  id="shift-close"
                  type="datetime-local"
                  value={closeAt}
                  onChange={(e) => setCloseAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={acceptsNew}
                onChange={(e) => setAcceptsNew(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Accepting new visits in this shift
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Open shift
              </button>
              <button
                type="button"
                disabled={busy || !lastShift}
                onClick={() => void handleCheckIn()}
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                Check in latest shift
              </button>
            </div>
            {lastShift && (
              <p className="text-xs text-slate-500">
                Latest: shift #{lastShift.id} for room #{lastShift.room_id} · {lastShift.staff_name} ·{" "}
                {lastShift.checked_in_at ? "checked in" : "not checked in yet"}
              </p>
            )}
          </>
        )}
      </form>
    </section>
  );
}

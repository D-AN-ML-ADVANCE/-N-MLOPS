"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";
import { formatClock } from "@/lib/format";
import {
  cancelVisit,
  createAssignment,
  createVisit,
  getSnapshot,
  getTransferSuggestions,
  listAwaiting,
  listRooms,
  transferVisit,
  type ReceptionVisit,
  type RoomInfo,
  type RoomSnapshot,
  type RoomSummary,
  type TransferSuggestion,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", label: "General Medicine" },
  { code: "orthopedics", label: "Orthopedics" },
  { code: "cardiology", label: "Cardiology" },
  { code: "dental", label: "Dental" },
  { code: "neurology", label: "Neurology" },
  { code: "gastro", label: "Gastroenterology" },
];

const PRIORITY_OPTIONS = [
  { code: "regular", label: "Regular" },
  { code: "follow_up", label: "Follow-up" },
  { code: "elderly", label: "Elderly" },
  { code: "pregnant", label: "Pregnant" },
  { code: "emergency", label: "Emergency" },
];

type Banner = { text: string; kind: "success" | "error" | "info" };

export default function ReceptionPage() {
  const router = useRouter();
  const session = usePortalSession();
  const hydrated = useHydrated();

  const [service, setService] = useState("general");
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [awaiting, setAwaiting] = useState<ReceptionVisit[]>([]);
  const [suggestions, setSuggestions] = useState<TransferSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const [name, setName] = useState("");
  const [age, setAge] = useState("40");
  const [phone, setPhone] = useState("");
  const [priority, setPriority] = useState("regular");
  const [selectedVisitId, setSelectedVisitId] = useState<number | null>(null);
  const [transferFrom, setTransferFrom] = useState<RoomSummary | null>(null);
  const [transferVisitRow, setTransferVisitRow] = useState<ReceptionVisit | null>(null);

  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const [roomList, snap, waitingList, suggestionData] = await Promise.all([
        listRooms(),
        getSnapshot(service),
        listAwaiting(),
        getTransferSuggestions(service).catch(() => null),
      ]);
      setRooms(roomList);
      setSnapshot(snap);
      setAwaiting(waitingList);
      setSuggestions(suggestionData?.suggestions ?? []);
      setLastRefreshed(new Date());
    } catch {
      // Keep showing the last good data; the banner surfaces action errors.
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    if (!hydrated) return;
    if (!session || (session.role !== "staff" && session.role !== "admin")) {
      router.replace("/login/staff");
      return;
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, session, router, refresh]);

  const selectedVisit =
    awaiting.find((v) => v.id === selectedVisitId) ??
    (transferVisitRow && transferVisitRow.id === selectedVisitId ? transferVisitRow : null);

  async function handleIntake(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      const created = await createVisit({
        name: name.trim(),
        age: Number(age),
        phone: phone.trim(),
        service,
        priority,
      });
      setBanner({
        text: `Token #${created.token_number} issued for ${created.name} — awaiting room assignment.`,
        kind: "success",
      });
      setSelectedVisitId(created.id);
      setName("");
      setPhone("");
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : "Could not issue this token.",
        kind: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleAssign(room: RoomSummary) {
    if (!selectedVisit) return;
    setBusy(true);
    setBanner(null);
    try {
      const result = await createAssignment({
        patient_id: selectedVisit.id,
        room_id: room.room_id,
        expected_room_version: room.room_version,
      });
      setBanner({
        text: `Token #${result.token_number} sent to ${result.room_code}.`,
        kind: "success",
      });
      setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : "Assignment failed.",
        kind: "error",
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(visit: ReceptionVisit) {
    if (!window.confirm(`Cancel token #${visit.token_number} for ${visit.name}?`)) return;
    setBusy(true);
    setBanner(null);
    try {
      const updated = await cancelVisit(visit.id);
      setBanner({ text: `Token #${updated.token_number} cancelled.`, kind: "success" });
      if (selectedVisitId === visit.id) setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : "Cancel failed.", kind: "error" });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function startTransfer(visit: ReceptionVisit) {
    if (!snapshot) return;
    const from = snapshot.rooms.find((r) => r.room_id === visit.room_id) ?? null;
    setTransferFrom(from);
    setTransferVisitRow(visit);
    setSelectedVisitId(visit.id);
    setBanner({
      text: `Transferring token #${visit.token_number} — pick the destination room below.`,
      kind: "info",
    });
  }

  async function handleTransfer(room: RoomSummary) {
    if (!transferVisitRow || !transferFrom) return;
    setBusy(true);
    setBanner(null);
    try {
      const result = await transferVisit({
        patient_id: transferVisitRow.id,
        to_room_id: room.room_id,
        expected_from_version: transferFrom.room_version,
        expected_to_version: room.room_version,
        reason: "reception transfer",
      });
      setBanner({
        text: `Token #${result.token_number} moved ${result.from_room_code ?? ""} → ${result.room_code}.`,
        kind: "success",
      });
      setTransferFrom(null);
      setTransferVisitRow(null);
      setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : "Transfer failed.",
        kind: "error",
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function applySuggestion(suggestion: TransferSuggestion) {
    const source = allRooms.find((r) => r.code === suggestion.source_room_code);
    const target = allRooms.find((r) => r.code === suggestion.target_room_code);
    if (!source || !target) return;
    setTransferFrom(source);
    setTransferVisitRow(null);
    setSelectedVisitId(null);
    setBanner({
      text: `Suggestion: move a waiting visit from ${suggestion.source_room_code} to ${suggestion.target_room_code} (~${suggestion.saved_minutes} min saved). Pick the visit in "Transfer a waiting visit" below, then confirm with "Move here" on ${suggestion.target_room_code}.`,
      kind: "info",
    });
  }

  const eligibleRooms = snapshot?.eligible_rooms ?? [];
  const allRooms = snapshot?.rooms ?? [];

  return (
    <main className="min-h-screen bg-[#f8fafc] text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              Reception dispatch
            </p>
            <h1 className="text-lg font-black text-slate-950">Reception desk</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
            <span className="hidden sm:inline">
              Live (refreshed {formatClock(lastRefreshed) || "—"})
            </span>
            <Link href="/reception/twin" className="text-blue-600 hover:text-blue-700 font-bold">
              Coordination map ↗
            </Link>
            <Link href="/doctor/room" className="hover:text-blue-600">
              Doctor room ↗
            </Link>
            <button
              onClick={() => {
                clearPortalSession();
                router.replace("/login/staff");
              }}
              className="hover:text-rose-600"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-2xl border p-4 text-xs font-semibold ${
              banner.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : banner.kind === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="text-slate-400 hover:text-slate-600 font-bold" aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
            <h2 className="text-sm font-black text-slate-950">Issue a token</h2>
            <p className="mt-1 text-xs text-slate-500">
              New visits start as awaiting assignment. Picking a room sends the patient there.
            </p>
            <form onSubmit={handleIntake} className="mt-5 space-y-4">
              <div>
                <label htmlFor="reception-name" className="text-xs font-bold text-slate-700">
                  Patient name
                </label>
                <input
                  id="reception-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reception-age" className="text-xs font-bold text-slate-700">
                    Age
                  </label>
                  <input
                    id="reception-age"
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reception-priority" className="text-xs font-bold text-slate-700">
                    Priority
                  </label>
                  <select
                    id="reception-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    {PRIORITY_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="reception-phone" className="text-xs font-bold text-slate-700">
                  Phone (10 digits)
                </label>
                <input
                  id="reception-phone"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  title="Phone must be exactly 10 digits"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reception-service" className="text-xs font-bold text-slate-700">
                  Service
                </label>
                <select
                  id="reception-service"
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {SERVICE_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-3 text-xs font-bold text-white shadow-md shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? "Working…" : "Issue token"}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-950">Awaiting assignment ({awaiting.length})</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Select a visit, then choose a room on the right. Rooms are ranked by estimated wait.
                  </p>
                </div>
                <label className="text-xs font-bold text-slate-700">
                  Service{" "}
                  <select
                    aria-label="Service filter"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="ml-2 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                  >
                    {SERVICE_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {loading ? (
                <p className="py-10 text-center text-xs text-slate-400">Loading reception queue…</p>
              ) : awaiting.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Nobody is waiting for a room right now.
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {awaiting.map((visit) => (
                    <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedVisitId(visit.id)}
                        aria-pressed={selectedVisitId === visit.id}
                        className={`rounded-xl px-3 py-2 text-left text-sm font-bold ${
                          selectedVisitId === visit.id
                            ? "bg-blue-600 text-white"
                            : "bg-slate-50 text-slate-800 hover:bg-blue-50"
                        }`}
                      >
                        #{visit.token_number} {visit.name}
                        <span className={selectedVisitId === visit.id ? " text-blue-100" : " text-slate-400"}>
                          {" "}
                          · {visit.service ?? service}
                        </span>
                      </button>
                      <span className="flex items-center gap-2 text-xs text-slate-500">
                        {visit.priority ?? "regular"} · entered {formatClock(visit.created_at) || "—"}
                        <button type="button" disabled={busy} onClick={() => void handleCancel(visit)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
                          Cancel
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950">
                {transferVisitRow ? "Choose destination room" : "Choose a room"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {selectedVisit
                  ? `For token #${selectedVisit.token_number} (${selectedVisit.name}).`
                  : "Select an awaiting visit above first."}{" "}
                {snapshot?.recommended_room_code &&
                  `Recommended now: ${snapshot.recommended_room_code}.`}
              </p>

              {allRooms.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No rooms configured yet. An admin can create rooms and open shifts.
                </p>
              ) : (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {allRooms.map((room) => {
                    const isRecommended = snapshot?.recommended_room_code === room.code;
                    const isSource = transferFrom?.room_id === room.room_id;
                    return (
                      <div
                        key={room.room_id}
                        className={`rounded-2xl border p-4 ${
                          room.eligible
                            ? "border-slate-200 bg-white"
                            : "border-slate-100 bg-slate-50 opacity-70"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-black text-slate-900">
                            {room.code}
                            {isRecommended && <span className="ml-2 text-xs font-bold text-blue-600">recommended</span>}
                          </p>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600">
                            {room.position_status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {room.name} · {room.waiting_count} waiting · ~{room.estimated_wait_minutes} min
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy || !room.eligible || !selectedVisit || isSource}
                            onClick={() => void (transferVisitRow ? handleTransfer(room) : handleAssign(room))}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-40"
                          >
                            {transferVisitRow ? `Move here` : `Send here`}
                          </button>
                          {!room.eligible && (
                            <span className="self-center text-[11px] font-semibold text-slate-400">
                              not ready (shift / service / check-in)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {eligibleRooms.length > 0 && rooms.length === 0 && (
                <p className="mt-4 text-[11px] text-slate-400">Eligible rooms: {eligibleRooms.length}</p>
              )}
            </div>
          </section>
        </div>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-black text-slate-950">Suggested transfers</h2>
          <p className="mt-1 text-xs text-slate-500">
            Advisory only — nothing moves automatically. Suggestions pair a loaded room with a ready room
            that would lower the estimated wait for the same service.
          </p>
          {loading ? (
            <p className="mt-4 text-xs text-slate-400">Loading suggestions…</p>
          ) : suggestions.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">No transfer is worth suggesting right now.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {suggestions.map((s) => (
                <li
                  key={`${s.source_room_code}->${s.target_room_code}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs"
                >
                  <span className="font-semibold text-slate-800">
                    {s.source_room_code} ({s.source_waiting_count} waiting, ~{s.source_estimated_wait_minutes} min) →{" "}
                    <span className="font-black">{s.target_room_code}</span> ({s.target_waiting_count} waiting, ~{s.target_estimated_wait_minutes} min) · saves ~{s.saved_minutes} min
                  </span>
                  <button
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="rounded-lg border border-blue-200 bg-white px-2 py-1 font-bold text-blue-700 hover:bg-blue-100"
                  >
                    Use this suggestion
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-black text-slate-950">Transfer a waiting visit</h2>
          <p className="mt-1 text-xs text-slate-500">
            Only visits still waiting (not yet called) can move. The token number and entry time stay the same.
            Current waiting visits are listed per room below.
          </p>
          <WaitingTransfers snapshot={snapshot} onTransfer={startTransfer} onCancel={(v) => void handleCancel(v)} />
        </section>
      </div>
    </main>
  );
}

function WaitingTransfers({
  snapshot,
  onTransfer,
  onCancel,
}: {
  snapshot: RoomSnapshot | null;
  onTransfer: (visit: ReceptionVisit) => void;
  onCancel: (visit: ReceptionVisit) => void;
}) {
  const [queues, setQueues] = useState<Record<number, ReceptionVisit[]>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    (async () => {
      try {
        const entries = await Promise.all(
          snapshot.rooms.map(async (room) => {
            try {
              const visits = await fetchRoomQueue(room.room_id);
              return [room.room_id, visits] as const;
            } catch {
              return [room.room_id, [] as ReceptionVisit[]] as const;
            }
          })
        );
        if (!cancelled) setQueues(Object.fromEntries(entries));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load room queues.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshot]);

  if (!snapshot) return <p className="mt-4 text-xs text-slate-400">Loading rooms…</p>;
  if (error) return <p className="mt-4 text-xs font-semibold text-rose-600">{error}</p>;

  const withWaiting = snapshot.rooms.filter((room) => (queues[room.room_id] ?? []).some((v) => v.status === "waiting"));

  if (withWaiting.length === 0) {
    return <p className="mt-4 text-xs text-slate-500">No waiting visits in any room right now.</p>;
  }

  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {withWaiting.map((room) => (
        <div key={room.room_id} className="rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-black text-slate-900">
            {room.code} · {(queues[room.room_id] ?? []).filter((v) => v.status === "waiting").length} waiting
          </p>
          <ul className="mt-2 space-y-1.5">
            {(queues[room.room_id] ?? [])
              .filter((v) => v.status === "waiting")
              .map((visit) => (
                <li key={visit.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700">
                    #{visit.token_number} {visit.name}
                  </span>
                  <span className="flex gap-1.5">
                    <button type="button" onClick={() => onTransfer(visit)}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-bold text-blue-700 hover:bg-blue-100">
                      Transfer…
                    </button>
                    <button type="button" onClick={() => onCancel(visit)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-rose-700 hover:bg-rose-100">
                      Cancel
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

async function fetchRoomQueue(roomId: number): Promise<ReceptionVisit[]> {
  const { getRoomQueue } = await import("@/lib/rooms");
  return getRoomQueue(roomId);
}

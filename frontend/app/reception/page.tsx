"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import { PRIORITY_KEYS, useI18n } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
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
  { code: "general", labelKey: "dept.general" },
  { code: "orthopedics", labelKey: "dept.orthopedics" },
  { code: "cardiology", labelKey: "dept.cardiology" },
  { code: "dental", labelKey: "dept.dental" },
  { code: "neurology", labelKey: "dept.neurology" },
  { code: "gastro", labelKey: "dept.gastro" },
] as const;

const PRIORITY_OPTIONS = [
  { code: "regular", labelKey: "priority.regular" },
  { code: "follow_up", labelKey: "priority.follow_up" },
  { code: "elderly", labelKey: "priority.elderly" },
  { code: "pregnant", labelKey: "priority.pregnant" },
  { code: "emergency", labelKey: "priority.emergency" },
] as const;

const ROOM_STATUS_KEYS: Record<string, TranslationKey> = {
  ready: "rooms.status.ready",
  busy: "rooms.status.busy",
  called: "rooms.status.called",
  paused: "rooms.status.paused",
  unconfirmed: "rooms.status.unconfirmed",
  closed: "rooms.status.closed",
};

type Banner = { text: string; kind: "success" | "error" | "info" };

export default function ReceptionPage() {
  const router = useRouter();
  const { t } = useI18n();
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
        text: t("reception.issued", { token: created.token_number, name: created.name }),
        kind: "success",
      });
      setSelectedVisitId(created.id);
      setName("");
      setPhone("");
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : t("reception.errorIssue"),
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
        text: t("reception.sentTo", {
          token: String(result.token_number),
          code: String(result.room_code),
        }),
        kind: "success",
      });
      setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : t("reception.errorAssign"),
        kind: "error",
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(visit: ReceptionVisit) {
    if (!window.confirm(t("reception.cancelConfirm", { token: visit.token_number, name: visit.name }))) return;
    setBusy(true);
    setBanner(null);
    try {
      const updated = await cancelVisit(visit.id);
      setBanner({ text: t("reception.cancelled", { token: updated.token_number }), kind: "success" });
      if (selectedVisitId === visit.id) setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : t("reception.errorCancel"), kind: "error" });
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
      text: t("reception.transferring", { token: visit.token_number }),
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
        text: t("reception.moved", {
          token: String(result.token_number),
          from: result.from_room_code ?? "",
          to: String(result.room_code),
        }),
        kind: "success",
      });
      setTransferFrom(null);
      setTransferVisitRow(null);
      setSelectedVisitId(null);
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : t("reception.errorTransfer"),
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
      text: t("reception.suggestionBanner", {
        source: suggestion.source_room_code,
        target: suggestion.target_room_code,
        mins: suggestion.saved_minutes,
      }),
      kind: "info",
    });
  }

  const eligibleRooms = snapshot?.eligible_rooms ?? [];
  const allRooms = snapshot?.rooms ?? [];

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              {t("reception.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("reception.title")}</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {t("reception.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
            </span>
            <Link href="/reception/twin" className="text-blue-600 hover:text-info font-bold">
              {t("rooms.navTwin")}
            </Link>
            <Link href="/doctor/room" className="hover:text-blue-600">
              {t("rooms.navDoctorRoom")}
            </Link>
            <button
              onClick={() => {
                clearPortalSession();
                router.replace("/login/staff");
              }}
              className="hover:text-rose-600"
            >
              {t("login.signOut")}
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
            <button onClick={() => setBanner(null)} className="text-ink-muted hover:text-ink font-bold" aria-label={t("common.dismiss")}>
              ✕
            </button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          <section className="lg:col-span-4 rounded-3xl border border-border bg-surface p-6 shadow-sm h-fit">
            <h2 className="text-sm font-black text-slate-950">{t("reception.issueToken")}</h2>
            <p className="mt-1 text-xs text-ink-subtle">
              {t("reception.issueHint")}
            </p>
            <form onSubmit={handleIntake} className="mt-5 space-y-4">
              <div>
                <label htmlFor="reception-name" className="text-xs font-bold text-slate-700">
                  {t("reception.patientName")}
                </label>
                <input
                  id="reception-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reception-age" className="text-xs font-bold text-slate-700">
                    {t("queue.age")}
                  </label>
                  <input
                    id="reception-age"
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reception-priority" className="text-xs font-bold text-slate-700">
                    {t("queue.priority")}
                  </label>
                  <select
                    id="reception-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    {PRIORITY_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {t(o.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="reception-phone" className="text-xs font-bold text-slate-700">
                  {t("reception.phoneLabel")}
                </label>
                <input
                  id="reception-phone"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  title={t("reception.phoneTitle")}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reception-service" className="text-xs font-bold text-slate-700">
                  {t("admin.colService")}
                </label>
                <select
                  id="reception-service"
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {SERVICE_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {t(o.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-3 text-xs font-bold text-white shadow-md shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? t("reception.working") : t("reception.issueButton")}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 space-y-6">
            <div className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-950">
                    {t("reception.awaitingTitle", { n: awaiting.length })}
                  </h2>
                  <p className="mt-1 text-xs text-ink-subtle">
                    {t("reception.awaitingHint")}
                  </p>
                </div>
                <label className="text-xs font-bold text-slate-700">
                  {t("admin.colService")}{" "}
                  <select
                    aria-label={t("reception.serviceFilterAria")}
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="ml-2 rounded-lg border border-border px-2 py-1.5 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                  >
                    {SERVICE_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {t(o.labelKey)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {loading ? (
                <p className="py-10 text-center text-xs text-ink-subtle">{t("reception.loadingQueue")}</p>
              ) : awaiting.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-subtle">
                  {t("reception.awaitingEmpty")}
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {awaiting.map((visit) => {
                    const priorityKey = PRIORITY_KEYS[visit.priority ?? "regular"];
                    const priorityLabel = priorityKey ? t(priorityKey) : visit.priority ?? "regular";
                    return (
                    <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedVisitId(visit.id)}
                        aria-pressed={selectedVisitId === visit.id}
                        className={`rounded-xl px-3 py-2 text-left text-sm font-bold ${
                          selectedVisitId === visit.id
                            ? "bg-blue-600 text-white"
                            : "bg-canvas text-slate-800 hover:bg-blue-50"
                        }`}
                      >
                        #{visit.token_number} {visit.name}
                        <span className={selectedVisitId === visit.id ? " text-white" : " text-ink-subtle"}>
                          {" "}
                          · {visit.service ?? service}
                        </span>
                      </button>
                      <span className="flex items-center gap-2 text-xs text-ink-subtle">
                        {t("reception.visitMeta", {
                          priority: priorityLabel,
                          time: formatClock(visit.created_at) || "—",
                        })}
                        <button type="button" disabled={busy} onClick={() => void handleCancel(visit)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-danger hover:bg-rose-100 disabled:opacity-50">
                          {t("hospital.cancel")}
                        </button>
                      </span>
                    </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950">
                {transferVisitRow ? t("reception.chooseDestRoom") : t("reception.chooseRoom")}
              </h2>
              <p className="mt-1 text-xs text-ink-subtle">
                {selectedVisit
                  ? t("reception.forToken", { token: selectedVisit.token_number, name: selectedVisit.name })
                  : t("reception.selectVisitFirst")}{" "}
                {snapshot?.recommended_room_code &&
                  t("reception.recommendedNow", { code: snapshot.recommended_room_code })}
              </p>

              {allRooms.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-subtle">
                  {t("reception.noRooms")}
                </p>
              ) : (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {allRooms.map((room) => {
                    const isRecommended = snapshot?.recommended_room_code === room.code;
                    const isSource = transferFrom?.room_id === room.room_id;
                    const statusKey = ROOM_STATUS_KEYS[room.position_status];
                    const statusLabel = statusKey ? t(statusKey) : room.position_status;
                    return (
                      <div
                        key={room.room_id}
                        className={`rounded-2xl border p-4 ${
                          room.eligible
                            ? "border-border bg-surface"
                            : "border-slate-100 bg-canvas"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-black text-ink">
                            {room.code}
                            {isRecommended && <span className="ml-2 text-xs font-bold text-blue-600">{t("rooms.recommended")}</span>}
                          </p>
                          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-black uppercase text-ink-muted">
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-ink-subtle">
                          {t("reception.roomMeta", { name: room.name, n: room.waiting_count, mins: room.estimated_wait_minutes })}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy || !room.eligible || !selectedVisit || isSource}
                            onClick={() => void (transferVisitRow ? handleTransfer(room) : handleAssign(room))}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-40"
                          >
                            {transferVisitRow ? t("reception.moveHere") : t("reception.sendHere")}
                          </button>
                          {!room.eligible && (
                            <span className="self-center text-[11px] font-semibold text-ink-subtle">
                              {t("reception.notReady")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {eligibleRooms.length > 0 && rooms.length === 0 && (
                <p className="mt-4 text-[11px] text-ink-subtle">{t("reception.eligibleRooms", { n: eligibleRooms.length })}</p>
              )}
            </div>
          </section>
        </div>

        <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="text-sm font-black text-slate-950">{t("reception.suggestedTransfers")}</h2>
          <p className="mt-1 text-xs text-ink-subtle">
            {t("reception.suggestedHint")}
          </p>
          {loading ? (
            <p className="mt-4 text-xs text-ink-subtle">{t("reception.loadingSuggestions")}</p>
          ) : suggestions.length === 0 ? (
            <p className="mt-4 text-xs text-ink-subtle">{t("reception.noSuggestion")}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {suggestions.map((s) => {
                const line = t("reception.suggestionLine", {
                  source: s.source_room_code,
                  n: s.source_waiting_count,
                  mins: s.source_estimated_wait_minutes,
                  target: s.target_room_code,
                  tN: s.target_waiting_count,
                  tMins: s.target_estimated_wait_minutes,
                  saved: s.saved_minutes,
                });
                const targetIndex = line.indexOf(s.target_room_code);
                return (
                <li
                  key={`${s.source_room_code}->${s.target_room_code}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs"
                >
                  <span className="font-semibold text-slate-800">
                    {targetIndex < 0 ? (
                      line
                    ) : (
                      <>
                        {line.slice(0, targetIndex)}
                        <span className="font-black">{s.target_room_code}</span>
                        {line.slice(targetIndex + s.target_room_code.length)}
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="rounded-lg border border-blue-200 bg-surface px-2 py-1 font-bold text-info hover:bg-blue-100"
                  >
                    {t("reception.useSuggestion")}
                  </button>
                </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="text-sm font-black text-slate-950">{t("reception.transferWaitingTitle")}</h2>
          <p className="mt-1 text-xs text-ink-subtle">
            {t("reception.transferWaitingHint")}
          </p>
          <WaitingTransfers snapshot={snapshot} onTransfer={startTransfer} onCancel={(v) => void handleCancel(v)} />
        </section>
      </div>
      </main>
    </>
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
  const { t } = useI18n();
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
        if (!cancelled) setError(err instanceof Error ? err.message : t("reception.errorRoomQueues"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshot, t]);

  if (!snapshot) return <p className="mt-4 text-xs text-ink-subtle">{t("rooms.loadingRooms")}</p>;
  if (error) return <p className="mt-4 text-xs font-semibold text-rose-600">{error}</p>;

  const withWaiting = snapshot.rooms.filter((room) => (queues[room.room_id] ?? []).some((v) => v.status === "waiting"));

  if (withWaiting.length === 0) {
    return <p className="mt-4 text-xs text-ink-subtle">{t("reception.noWaitingAnywhere")}</p>;
  }

  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {withWaiting.map((room) => (
        <div key={room.room_id} className="rounded-2xl border border-border p-4">
          <p className="text-xs font-black text-ink">
            {t("reception.roomWaitingHeader", {
              code: room.code,
              n: (queues[room.room_id] ?? []).filter((v) => v.status === "waiting").length,
            })}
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
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-bold text-info hover:bg-blue-100">
                      {t("reception.transferAction")}
                    </button>
                    <button type="button" onClick={() => onCancel(visit)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-danger hover:bg-rose-100">
                      {t("hospital.cancel")}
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

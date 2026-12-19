"use client";

/**
 * Doctor room console (UC03): call / consult / complete / skip for one
 * logical dispatch room. The room is picked from the live snapshot; the queue
 * comes from GET /rooms/{roomId}/queue. The legacy department console at
 * /doctor is untouched.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";
import { formatClock } from "@/lib/format";
import { PRIORITY_KEYS, useI18n, VISIT_STATUS_KEYS, type TranslationKey } from "@/lib/i18n";
import {
  completeClinicalStep,
  createClinicalOrder,
  getRoomQueue,
  getSnapshot,
  recordVisitEvent,
  type ReceptionVisit,
  type RoomSnapshot,
  type VisitEventType,
} from "@/lib/rooms";

type Banner = { text: string; kind: "success" | "error" | "info" };

const POSITION_STATUS_KEYS: Record<string, TranslationKey> = {
  ready: "rooms.status.ready",
  busy: "rooms.status.busy",
  called: "rooms.status.called",
  paused: "rooms.status.paused",
  unconfirmed: "rooms.status.unconfirmed",
  closed: "rooms.status.closed",
};

export default function DoctorRoomPage() {
  const router = useRouter();
  const session = usePortalSession();
  const hydrated = useHydrated();
  const { t } = useI18n();

  const priorityLabel = (value?: string | null) => {
    const raw = value ?? "regular";
    const key = PRIORITY_KEYS[raw];
    return key ? t(key) : raw;
  };
  const statusLabel = (value: string) => {
    const key = VISIT_STATUS_KEYS[value];
    return key ? t(key) : value;
  };
  const positionStatusLabel = (value: string) => {
    const key = POSITION_STATUS_KEYS[value];
    return key ? t(key) : value;
  };

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [queue, setQueue] = useState<ReceptionVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const snap = await getSnapshot("general");
      setSnapshot(snap);
      setLastRefreshed(new Date());
      const targetId = roomId ?? snap.rooms[0]?.room_id ?? null;
      if (targetId !== null) {
        const roomQueue = await getRoomQueue(targetId);
        setQueue(roomQueue);
        if (roomId === null) setRoomId(targetId);
      } else {
        setQueue([]);
      }
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : t("doctorRoom.errorLoad"),
        kind: "error",
      });
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [roomId, t]);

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

  const activeVisit =
    queue.find((v) => v.status === "consulting") ??
    queue.find((v) => v.status === "called") ??
    null;
  const waitingVisits = queue.filter((v) => v.status === "waiting");

  const [clinicalNote, setClinicalNote] = useState("");
  const [clinicalSteps, setClinicalSteps] = useState<{ id: number; type?: string; note?: string | null; status?: string; completed_by?: string | null }[]>([]);
  const clinicalVisitId = useRef<number | null>(null);

  useEffect(() => {
    const nextId = activeVisit?.id ?? null;
    if (clinicalVisitId.current !== nextId) {
      clinicalVisitId.current = nextId;
      setClinicalSteps([]);
      setClinicalNote("");
    }
  }, [activeVisit?.id]);

  async function handleCreateClinical(visitId: number) {
    setBusy(true); setBanner(null);
    try {
      const step = await createClinicalOrder(visitId, { type: "lab", note: clinicalNote.trim() || null });
      setClinicalSteps((s) => [...s, step]); setClinicalNote("");
      setBanner({ text: t("doctorRoom.stepCreated", { id: step.id }), kind: "success" });
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : t("doctorRoom.errorCreateStep"), kind: "error" });
    } finally { setBusy(false); }
  }

  async function handleCompleteClinical(stepId: number) {
    setBusy(true); setBanner(null);
    try {
      const done = await completeClinicalStep(stepId);
      setClinicalSteps((s) => s.map((x) => (x.id === stepId ? { ...x, ...done } : x)));
      setBanner({ text: t("doctorRoom.stepCompleted", { id: stepId }), kind: "success" });
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : t("doctorRoom.errorCompleteStep"), kind: "error" });
    } finally { setBusy(false); }
  }

  async function handleEvent(patientId: number, type: VisitEventType) {
    setBusy(true);
    setBanner(null);
    try {
      const updated = await recordVisitEvent(patientId, type);
      setBanner({
        text: t("doctorRoom.tokenNow", {
          token: updated.token_number,
          status: statusLabel(updated.status),
        }),
        kind: "success",
      });
      await refresh();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : t("doctorRoom.errorUpdate"),
        kind: "error",
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              {t("doctorRoom.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("doctorRoom.title")}</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {t("doctorRoom.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
            </span>
            <Link href="/reception/twin" className="hover:text-blue-600">
              {t("rooms.navTwin")}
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

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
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
            <button onClick={() => setBanner(null)} className="text-ink-muted hover:text-slate-600 font-bold" aria-label={t("common.dismiss")}>
              ✕
            </button>
          </div>
        )}

        <div>
          <label htmlFor="doctor-room-select" className="text-xs font-bold text-slate-700">
            {t("doctorRoom.myRoom")}
          </label>
          <select
            id="doctor-room-select"
            value={roomId ?? ""}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRoomId(Number.isFinite(next) ? next : null);
              setQueue([]);
              setBanner(null);
            }}
            className="mt-2 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
          >
            <option value="">{t("doctorRoom.selectRoom")}</option>
            {(snapshot?.rooms ?? []).map((room) => (
              <option key={room.room_id} value={room.room_id}>
                {t("doctorRoom.roomOption", {
                  code: room.code,
                  name: room.name,
                  status: positionStatusLabel(room.position_status),
                  n: room.waiting_count,
                })}
              </option>
            ))}
          </select>
          {!loading && (snapshot?.rooms.length ?? 0) === 0 && (
            <p className="mt-2 text-xs text-ink-subtle">{t("doctorRoom.noRooms")}</p>
          )}
        </div>

        {loading && roomId === null ? (
          <p className="py-16 text-center text-xs text-ink-subtle">{t("doctorRoom.loadingQueue")}</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-5 rounded-3xl border border-border bg-surface p-6 shadow-sm h-fit">
              <h2 className="text-sm font-black text-slate-950">{t("doctorRoom.inRoomNow")}</h2>
              {activeVisit ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-2xl bg-blue-50/80 p-5 border border-blue-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                      {t("doctorRoom.tokenHeading", { token: activeVisit.token_number })}
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-950">{activeVisit.name}</p>
                    <p className="text-xs text-ink-muted">
                      {priorityLabel(activeVisit.priority)} · {statusLabel(activeVisit.status)}
                      {activeVisit.symptoms ? ` · ${activeVisit.symptoms}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeVisit.status === "called" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEvent(activeVisit.id, "consult")}
                        className="rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
                      >
                        {t("doctorRoom.startConsult")}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleEvent(activeVisit.id, "complete")}
                      className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {t("doctorRoom.completeFree")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleEvent(activeVisit.id, "skip")}
                      className="rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-bold text-ink-muted hover:bg-slate-50 disabled:opacity-50"
                    >
                      {t("doctorRoom.skip")}
                    </button>
                  </div>
                  <div className="rounded-2xl border border-border p-4">
                    <p className="text-xs font-black text-ink">{t("doctorRoom.clinicalSteps")}</p>
                    <p className="mt-1 text-[11px] text-ink-subtle">{t("doctorRoom.clinicalHint")}</p>
                    {clinicalSteps.length > 0 && (
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {clinicalSteps.map((s) => (
                          <li key={s.id} className="flex items-center justify-between gap-2">
                            <span>#{s.id} {s.type ?? "lab"}{s.note ? ` · ${s.note}` : ""} · {s.status ?? t("doctorRoom.stepPending")}</span>
                            {s.status !== "done" && s.status !== "completed" && (
                              <button type="button" disabled={busy} onClick={() => void handleCompleteClinical(s.id)}
                                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-bold text-success disabled:opacity-50">{t("doctorRoom.completeStep")}</button>
                            )}
                            <span>{s.completed_by ? t("doctorRoom.by", { who: s.completed_by }) : ""}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 flex gap-2">
                      <input value={clinicalNote} onChange={(e) => setClinicalNote(e.target.value)} placeholder={t("doctorRoom.notePlaceholder")}
                        className="min-w-0 flex-1 rounded-lg border border-border px-2 py-1.5 text-xs" />
                      <button type="button" disabled={busy} onClick={() => void handleCreateClinical(activeVisit.id)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{t("doctorRoom.addLabOrder")}</button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-ink-subtle">
                  {roomId === null
                    ? t("doctorRoom.pickRoomFirst")
                    : t("doctorRoom.noActive")}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950">
                {t("doctorRoom.waitingTitle", { n: waitingVisits.length })}
              </h2>
              <p className="mt-1 text-xs text-ink-subtle">
                {t("doctorRoom.waitingHint")}
              </p>
              {waitingVisits.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-subtle">{t("doctorRoom.waitingEmpty")}</p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {waitingVisits.map((visit) => (
                    <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span className="text-sm font-bold text-slate-800">
                        #{visit.token_number} {visit.name}
                        <span className="ml-2 text-xs font-semibold text-ink-subtle">
                          {priorityLabel(visit.priority)}
                          {visit.symptoms ? ` · ${visit.symptoms}` : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEvent(visit.id, "call")}
                        className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-info hover:bg-blue-100 disabled:opacity-50"
                      >
                        {t("doctor.btnCallNow")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
      </main>
    </>
  );
}

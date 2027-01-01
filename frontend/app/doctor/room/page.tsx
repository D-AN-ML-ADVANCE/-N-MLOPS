"use client";

import { rememberRoomFilter } from "@/lib/rooms";

import Link from 'next/link';
import { clinicDepartment } from '@/lib/clinic-shared';
import { DEPARTMENT_KEYS } from '@/lib/i18n';
import RoomDutyHint from "@/components/RoomDutyHint";
import { roomName } from "@/lib/rooms";
import PortalGuard, { PortalNavigation, usePortalOperations } from "@/lib/PortalGuard";

/**
 * Doctor room console (UC03): call / consult / complete / skip for one
 * logical dispatch room. The room is picked from the live snapshot; the queue
 * comes from GET /rooms/{roomId}/queue. The legacy department console at
 * /doctor is untouched.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { signOutPortalSession } from "@/lib/auth";
import { formatClock } from "@/lib/format";
import { PRIORITY_KEYS, useI18n, VISIT_STATUS_KEYS, type TranslationKey } from "@/lib/i18n";
import {
  completeClinicalStep,
  createClinicalOrder,
  errorText,
  getClinicalOrders,
  getRoomQueue,
  getSnapshot,
  recordVisitEvent,
  type ReceptionVisit,
  type RoomSnapshot,
  type VisitEventType,
} from "@/lib/rooms";

const completionHandoff = {
  vi: "Đã bàn giao phòng. Lễ tân sẽ gọi số tiếp theo.",
  en: "Room handed over. Reception will call the next number.",
  hi: "परामर्श समाप्त। अगला नंबर रिसेप्शन बुलाएगा।",
  fr: "Consultation terminée. L’accueil appellera le numéro suivant.",
  es: "Consulta finalizada. Recepción llamará al siguiente número.",
  zh: "诊室已移交，前台将呼叫下一位。",
};

type Banner = { text: string; kind: "success" | "error" | "info"; showHandoff?: boolean };

const POSITION_STATUS_KEYS: Record<string, TranslationKey> = {
  ready: "rooms.status.ready",
  busy: "rooms.status.busy",
  called: "rooms.status.called",
  paused: "rooms.status.paused",
  unconfirmed: "rooms.status.unconfirmed",
  closed: "rooms.status.closed",
};

const services = Array.from(new Set(clinicDepartment.values()));

export default function DoctorRoomPage() {
  const [service, setService] = useState('general');
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('service');
    if (requested && services.includes(requested)) setService(requested);
  }, []);
  return <PortalGuard access="staff"><Workspace key={service} service={service} onService={code => { rememberRoomFilter(code); setService(code); }} /></PortalGuard>;
}

function Workspace({ service, onService }: { service: string; onService: (s: string) => void }) {
  const ops = usePortalOperations();
  const can = (cap: string) => !ops?.enabled || ops.capabilities.includes(cap);
  const doctor = ops?.role === 'staff' && can('doctor');
  const clinical = can('clinical');
  const queueAccess = can('queue');
  const department = ops?.enabled ? ops.department_code ?? '' : null;
  const router = useRouter();
  const { t, locale } = useI18n();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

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
  const stepStatusLabel = (value?: string | null) => {
    if (value === "done" || value === "completed") return t("status.completed");
    if (value === "pending" || !value) return t("doctorRoom.stepPending");
    return value;
  };

  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [queue, setQueue] = useState<ReceptionVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [staleError, setStaleError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const activeReq = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const busyRef = useRef(false);
  // Only the initial load may auto-select. Never silently switch operators
  // to another room if their chosen room disappears from the snapshot.
  const selection = useRef<number | null | undefined>(undefined);

  const refresh = useCallback(async (afterMutation = false) => {
    if (!mounted.current || activeReq.current || (busyRef.current && !afterMutation)) return;
    const controller = new AbortController();
    const { signal } = controller;
    activeReq.current = controller;
    const selected = selection.current;
    try {
      const snapshotRequest = getSnapshot(department || service, signal).then(snap => {
        if (department !== null) {
          snap.rooms = snap.rooms.filter(room => department && room.department_code?.trim().toLowerCase() === department);
        }
        if (!signal.aborted) {
          setSnapshot(snap);
          if (selected != null && !snap.rooms.some(room => room.room_id === selected)) {
            selection.current = null;
            setRoomId(null);
            setQueue([]);
            setBanner(null);
            setLastRefreshed(null);
          }
        }
        return snap;
      });
      const [snap, rows] = await Promise.all([
        snapshotRequest,
        selected == null ? null : getRoomQueue(selected, signal),
      ]);
      if (signal.aborted) return;
      if (selected === undefined && snap.rooms.length) {
        const requested = Number(new URLSearchParams(location.search).get('room'));
        selection.current = snap.rooms.find(r => r.room_id === requested)?.room_id ?? snap.rooms[0].room_id;
        setRoomId(selection.current);
      }
      const target = selection.current;
      const visits = target == null ? [] : rows ?? await getRoomQueue(target, signal);
      if (signal.aborted) return;
      setQueue(visits.filter(visit => visit.room_id === target));
      setStaleError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      if (signal.aborted) return;
      controller.abort();
      setQueue([]);
      setBanner(null);
      setStaleError(errorText(err, tRef.current("doctorRoom.errorLoad"), tRef.current));
    } finally {
      if (activeReq.current === controller) {
        activeReq.current = null;
        setLoading(false);
      }
    }
  }, [department, service]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(poll, 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      mounted.current = false;
      activeReq.current?.abort();
      activeReq.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);

  const activeVisit =
    queue.find((v) => v.status === "consulting") ??
    queue.find((v) => v.status === "called") ??
    null;
  const waitingVisits = queue.filter((v) => v.status === "waiting");

  const [clinicalNote, setClinicalNote] = useState("");
  const [clinicalSteps, setClinicalSteps] = useState<{ id: number; type?: string; note?: string | null; status?: string; completed_by?: string | null }[]>([]);
  // Visit id whose clinical orders were successfully loaded. Until it matches
  // the active visit, the orders list is unknown (still loading or failed to
  // load), so Complete must stay guarded instead of firing a doomed 409.
  const [clinicalLoadedFor, setClinicalLoadedFor] = useState<number | null>(null);
  const clinicalVisitId = useRef<number | null>(null);
  // Server rejects POST /rooms/visits/{id}/events {type:"complete"} with 409
  // while any clinical step is still pending. Mirror that condition client-side
  // so the button is disabled with a visible reason instead of a doomed 409.
  const pendingClinicalSteps = clinicalSteps.filter(
    (s) => s.status !== "done" && s.status !== "completed",
  );
  const clinicalReady = activeVisit !== null && clinicalLoadedFor === activeVisit.id;
  const hasPendingClinical = pendingClinicalSteps.length > 0 || !clinicalReady;

  useEffect(() => {
    const nextId = activeVisit?.id ?? null;
    clinicalVisitId.current = nextId;
    setClinicalSteps([]);
    setClinicalLoadedFor(null);
    setClinicalNote("");
    if (nextId === null || (!clinical && !doctor)) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const orders = await getClinicalOrders(nextId, controller.signal);
        if (!controller.signal.aborted && clinicalVisitId.current === nextId) {
          setClinicalSteps(orders);
          setClinicalLoadedFor(nextId);
        }
      } catch (err) {
        if (!controller.signal.aborted && clinicalVisitId.current === nextId) {
          setBanner({ text: errorText(err, tRef.current("doctorRoom.errorLoad"), tRef.current), kind: "error" });
        }
      }
    })();
    return () => {
      controller.abort();
    };
  }, [activeVisit?.id, clinical, doctor]);

  /** Serialize mutating actions: guards a fast double click before re-render. */
  async function withBusy(action: () => Promise<void>) {
    if (busyRef.current) return;
    activeReq.current?.abort();
    activeReq.current = null;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreateClinical(visitId: number) {
    await withBusy(async () => {
      setBanner(null);
      try {
        const step = await createClinicalOrder(visitId, { type: "lab", note: clinicalNote.trim() || null });
        setClinicalSteps(steps => [...steps, step]);
        setClinicalNote("");
        await refresh(true);
        setBanner({ text: t("doctorRoom.stepCreated", { id: step.id }), kind: "success" });
      } catch (err) {
        setBanner({ text: errorText(err, t("doctorRoom.errorCreateStep"), t), kind: "error" });
      }
    });
  }

  async function handleCompleteClinical(stepId: number) {
    await withBusy(async () => {
      setBanner(null);
      try {
        const done = await completeClinicalStep(stepId);
        setClinicalSteps((s) => s.map((x) => (x.id === stepId ? { ...x, ...done } : x)));
        setBanner({ text: t("doctorRoom.stepCompleted", { id: stepId }), kind: "success" });
      } catch (err) {
        setBanner({ text: errorText(err, t("doctorRoom.errorCompleteStep"), t), kind: "error" });
      }
    });
  }

  async function handleEvent(patientId: number, type: VisitEventType) {
    if (type === "complete") {
      if (hasPendingClinical || activeVisit?.id !== patientId || activeVisit.status !== "consulting") return;
      const room = snapshot?.rooms.find(r => r.room_id === roomId);
      if (!window.confirm(`${t("doctor.confirmComplete")} · ${room?.code ?? ""} · #${activeVisit.token_number}`)) return;
    }
    if (type === "call" && activeVisit) return;
    await withBusy(async () => {
      setBanner(null);
      try {
        const updated = await recordVisitEvent(patientId, type);
        setBanner({
          text: t("doctorRoom.tokenNow", {
            token: updated.token_number,
            status: statusLabel(updated.status),
          }),
          showHandoff: type === "complete",
          kind: "success",
        });
        await refresh(true);
      } catch (err) {
        setBanner({
          text: errorText(err, t("doctorRoom.errorUpdate"), t),
          kind: "error",
        });
        await refresh(true);
      }
    });
  }

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("doctorRoom.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("doctorRoom.title")}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {t("doctorRoom.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
            </span>
            <button
              type="button"
              onClick={() => {
                signOutPortalSession();
                router.replace("/login/staff");
              }}
              className="inline-flex min-h-11 items-center hover:text-rose-600"
            >
              {t("login.signOut")}
            </button>
            <LanguageSwitcher />
          </div>
        </div>
      </header>
      <PortalNavigation />

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6" aria-busy={busy}>
        {banner && (
          <div
            role={banner.kind === "error" ? "alert" : "status"}
            className={`flex items-center justify-between rounded-2xl border p-4 text-xs font-semibold ${
              banner.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : banner.kind === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            <span>
              {banner.text}
              {banner.showHandoff && <span className="mt-1 block">{completionHandoff[locale]}</span>}
            </span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="inline-flex h-11 w-11 items-center justify-center font-bold text-ink-muted hover:text-slate-600"
              aria-label={t("common.dismiss")}
            >
              ✕
            </button>
          </div>
        )}

        {staleError && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900"
          >
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-bold">{t("state.staleTitle")}</p>
              <p className="mb-1">
                {lastRefreshed
                  ? t("state.staleBody", { time: formatClock(lastRefreshed) })
                  : t("state.staleBodyUnknown")}
              </p>
              <span className="font-medium">{staleError}</span>
            </div>
            <button
              type="button"
              disabled={loading || busy}
              onClick={() => void refresh()}
              className="min-h-11 rounded-xl border border-amber-300 bg-surface px-3 py-2 font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              {t("state.retryRefresh")}
            </button>
          </div>
        )}

        <div>
          {department === null && <label className="mb-3 block text-sm font-bold text-ink">{t('common.department')}
            <select id="doctor-service" disabled={busy} className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface px-3" value={service} onChange={e => onService(e.target.value)}>
              {services.map(code => <option key={code} value={code}>{t(DEPARTMENT_KEYS[code])}</option>)}
            </select>
          </label>}
          {!staleError && snapshot && snapshot.unassigned_count != null && <div data-unassigned className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3 text-sm">
            <strong>{t('reception.awaitingTitle', {n: snapshot.unassigned_count})}</strong>
            {can('dispatch') && <Link href={'/reception?service=' + encodeURIComponent(snapshot.service) + '#desk-pending'} className="focus-ring inline-flex min-h-11 items-center font-bold text-info underline">{t('rooms.navReception')} →</Link>}
          </div>}
          {!doctor && <p className="mb-3 rounded-xl bg-info-surface p-3 text-sm text-ink" role="status">{({vi:'Bắt đầu và kết thúc khám cần tài khoản nhân viên có quyền bác sĩ.',en:'A staff account with doctor access must start and finish consultations.',es:'Se requiere una cuenta médica para iniciar y finalizar la consulta.',fr:'Un compte médecin doit démarrer et terminer la consultation.',hi:'परामर्श शुरू और समाप्त करने के लिए डॉक्टर खाता आवश्यक है।',zh:'开始和结束就诊需要医生权限。'})[locale]}</p>}
          <label htmlFor="doctor-room-select" className="text-xs font-bold text-slate-700">
            {t("doctorRoom.myRoom")}
          </label>
          <select
            id="doctor-room-select"
            name="room_id"
            disabled={busy}
            value={roomId ?? ""}
            onChange={(e) => {
              const raw = e.target.value;
              const next = Number(raw);
              if (busyRef.current) return;
              activeReq.current?.abort();
              activeReq.current = null;
              selection.current = raw && snapshot?.rooms.some(room => room.room_id === next) ? next : null;
              rememberRoomFilter(department || service, selection.current);
              setRoomId(selection.current);
              setLoading(true);
              setStaleError(null);
              setLastRefreshed(null);
              void refresh();
              setQueue([]);
              setBanner(null);
            }}
            className="mt-2 min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
          >
            <option value="">{t("doctorRoom.selectRoom")}</option>
            {(snapshot?.rooms ?? []).map((room) => (
              <option key={room.room_id} value={room.room_id}>
                {t("doctorRoom.roomOption", {
                  code: room.code,
                  name: roomName(room) || t("hospital.room"),
                  status: positionStatusLabel(room.position_status),
                  n: room.waiting_count,
                })}
              </option>
            ))}
          </select>
          <RoomDutyHint room={snapshot?.rooms.find(r => r.room_id === roomId)} />
          {!loading && (snapshot?.rooms.length ?? 0) === 0 && (
            <p className="mt-2 text-xs text-ink-subtle">
              {t("doctorRoom.noRooms")} {t("doctorRoom.emptyNoRoomsAction")}
            </p>
          )}
        </div>

        {loading ? (
          <div role="status" aria-busy="true" aria-live="polite">
            <span className="sr-only">{t("doctorRoom.loadingQueue")}</span>
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="h-64 animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface shadow-sm lg:col-span-5" />
              <div className="h-64 animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface shadow-sm lg:col-span-7" />
            </div>
          </div>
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
                    <p className="mt-1 min-w-0 break-words text-lg font-black text-slate-950">{activeVisit.name}</p>
                    <p className="min-w-0 break-words text-xs text-ink-muted">
                      {priorityLabel(activeVisit.priority)} · {statusLabel(activeVisit.status)}
                      {activeVisit.symptoms ? ` · ${activeVisit.symptoms}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {doctor && activeVisit.status === "called" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEvent(activeVisit.id, "consult")}
                        className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
                      >
                        {t("doctorRoom.startConsult")}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!doctor || activeVisit.status !== "consulting" || busy || hasPendingClinical}
                      aria-describedby={hasPendingClinical ? "complete-clinical-reason" : undefined}
                      title={hasPendingClinical ? t("doctorRoom.clinicalHint") : undefined}
                      onClick={() => void handleEvent(activeVisit.id, "complete")}
                      className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {t("doctorRoom.completeFree")}
                    </button>
                    <button
                      type="button"
                      disabled={!queueAccess || busy}
                      onClick={() => void handleEvent(activeVisit.id, "skip")}
                      className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 py-2.5 text-xs font-bold text-ink-muted hover:bg-slate-50 disabled:opacity-50"
                    >
                      {t("doctorRoom.skip")}
                    </button>
                  </div>
                  {hasPendingClinical && (
                    <p
                      id="complete-clinical-reason"
                      className="text-[11px] font-semibold"
                    >
                      {t("doctorRoom.clinicalHint")}
                    </p>
                  )}
                  <div className="rounded-2xl border border-border p-4">
                    <p className="text-xs font-black text-ink">{t("doctorRoom.clinicalSteps")}</p>
                    <p className="mt-1 text-[11px] text-ink-subtle">{t("doctorRoom.clinicalHint")}</p>
                    {clinicalReady && clinicalSteps.length > 0 && (
                      <ul className="mt-2 space-y-1.5 text-xs" aria-live="polite">
                        {clinicalSteps.map((s) => (
                          <li key={s.id} className="flex items-center justify-between gap-2">
                            <span>#{s.id} {s.type ?? "lab"}{s.note ? ` · ${s.note}` : ""} · {stepStatusLabel(s.status)}</span>
                            {s.status !== "done" && s.status !== "completed" && (
                              <button type="button" disabled={!clinical || busy} onClick={() => void handleCompleteClinical(s.id)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-bold text-success disabled:opacity-50">{t("doctorRoom.completeStep")}</button>
                            )}
                            <span>{s.completed_by ? t("doctorRoom.by", { who: s.completed_by }) : ""}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 flex gap-2">
                      <input
                        name="note"
                        value={clinicalReady ? clinicalNote : ""}
                        disabled={!clinicalReady || busy}
                        onChange={(e) => setClinicalNote(e.target.value)}
                        placeholder={t("doctorRoom.notePlaceholder")}
                        aria-label={t("doctorRoom.notePlaceholder")}
                        className="min-h-11 min-w-0 flex-1 rounded-lg border border-border px-2 py-1.5 text-xs"
                      />
                      <button type="button" disabled={!doctor || activeVisit.status !== "consulting" || busy || hasPendingClinical} onClick={() => void handleCreateClinical(activeVisit.id)}
                        className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{t("doctorRoom.addLabOrder")}</button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-xs text-ink-subtle">
                  {roomId === null
                    ? `${t("doctorRoom.pickRoomFirst")} ${t("doctorRoom.emptyPickRoomAction")}`
                    : t("doctorRoom.noActive")}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950" aria-live="polite">
                {t("doctorRoom.waitingTitle", { n: waitingVisits.length })}
              </h2>
              <p id="doctor-call-blocked-reason" className="mt-1 text-xs text-ink-subtle">
                {t("doctorRoom.waitingHint")}
              </p>
              {waitingVisits.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-subtle">{t("doctorRoom.waitingEmpty")}</p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {waitingVisits.map((visit) => (
                    <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span className="min-w-0 break-words text-sm font-bold text-slate-800">
                        #{visit.token_number} {visit.name}
                        {visit.visit_step === "returned" && <span className="ml-2 text-xs text-success">{{
                          vi: "Đã có kết quả", en: "Results ready", hi: "रिपोर्ट तैयार", fr: "Résultats prêts", es: "Resultados listos", zh: "结果已出",
                        }[locale]}</span>}
                        <span className="ml-2 text-xs font-semibold text-ink-subtle">
                          {priorityLabel(visit.priority)}
                          {visit.symptoms ? ` · ${visit.symptoms}` : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={!queueAccess || busy || Boolean(activeVisit) || visit.awaiting_desk}
                        aria-describedby={activeVisit ? "doctor-call-blocked-reason" : undefined}
                        title={activeVisit ? t("doctorRoom.waitingHint") : undefined}
                        onClick={() => void handleEvent(visit.id, "call")}
                        className="inline-flex min-h-11 items-center rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-info hover:bg-blue-100 disabled:opacity-50"
                      >
                        {visit.awaiting_desk ? ({vi:"Chờ lễ tân gọi",en:"Reception to call",fr:"Appel à l’accueil",es:"Llama recepción",hi:"रिसेप्शन बुलाएगा",zh:"等待前台叫号"})[locale] : t("doctor.btnCallNow")}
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

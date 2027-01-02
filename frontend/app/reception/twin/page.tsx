"use client";

import { rememberRoomFilter } from "@/lib/rooms";

import RoomDutyHint from "@/components/RoomDutyHint";
import { roomName } from "@/lib/rooms";
import PortalGuard, { PortalNavigation, usePortalOperations } from "@/lib/PortalGuard";

/**
 * Live coordination twin (UC08). Reads GET /rooms/snapshot only.
 * Deliberately does NOT import the 2D clinic map data: this is the dispatch
 * view over logical rooms (P101/P102/…), not the physical floor plan.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useI18n } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
import { signOutPortalSession, usePortalSession } from "@/lib/auth";
import {
  classifyFailure,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import { formatClock, formatDateTime } from "@/lib/format";
import {
  getSnapshot,
  openSnapshotStream,
  type RoomSnapshot,
  type RoomSummary,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", labelKey: "dept.general" },
  { code: "orthopedics", labelKey: "dept.orthopedics" },
  { code: "cardiology", labelKey: "dept.cardiology" },
  { code: "dental", labelKey: "dept.dental" },
  { code: "neurology", labelKey: "dept.neurology" },
  { code: "gastro", labelKey: "dept.gastro" },
] as const;

const ROOM_STATUS_KEYS: Record<string, TranslationKey> = {
  ready: "rooms.status.ready",
  busy: "rooms.status.busy",
  called: "rooms.status.called",
  paused: "rooms.status.paused",
  unconfirmed: "rooms.status.unconfirmed",
  closed: "rooms.status.closed",
};

const POSITION_STYLES: Record<string, string> = {
  ready: "border-emerald-200 bg-emerald-50 text-emerald-800",
  busy: "border-blue-200 bg-blue-50 text-blue-800",
  called: "border-amber-200 bg-amber-50 text-warning",
  paused: "border-border bg-surface-muted text-ink-muted",
  unconfirmed: "border-amber-200 bg-amber-50 text-warning",
  closed: "border-border bg-surface-muted text-ink-muted",
};

export default function ReceptionTwinPage() {
  return <PortalGuard access="roomLoad"><Workspace /></PortalGuard>;
}

function Workspace() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const ops = usePortalOperations();
  const [pending, assigned, ready, openPending, noRooms, noReady] = {
    en: ["Waiting for assignment", "Waiting in room queues", "Rooms ready to accept / total", "View pending visits", "No rooms for this service", "No room is ready. Check shift, check-in and intake status below."],
    vi: ["Chờ phân phòng", "Đang chờ tại các phòng", "Phòng sẵn sàng nhận lượt / tổng số", "Xem lượt chờ phân phòng", "Không có phòng cho dịch vụ này", "Chưa có phòng sẵn sàng. Kiểm tra ca trực, xác nhận có mặt và trạng thái nhận lượt bên dưới."],
    es: ["En espera de asignación", "En las colas de las salas", "Salas listas para recibir / total", "Ver visitas pendientes", "No hay salas para este servicio", "Ninguna sala está lista. Revisa los turnos, la asistencia y las admisiones abajo."],
    fr: ["En attente d’affectation", "Dans les files des salles", "Salles prêtes à accueillir / total", "Voir les visites en attente", "Aucune salle pour ce service", "Aucune salle prête. Vérifiez les vacations, les présences et les admissions ci-dessous."],
    hi: ["कक्ष आवंटन की प्रतीक्षा में", "कक्षों की कतारों में", "मरीज़ लेने को तैयार कक्ष / कुल", "लंबित विज़िट देखें", "इस सेवा के लिए कोई कक्ष नहीं है", "कोई कक्ष तैयार नहीं है। नीचे शिफ़्ट, उपस्थिति और नए प्रवेश की स्थिति जाँचें।"],
    zh: ["等待分配诊室", "已分配诊室候诊", "可立即接诊的诊室 / 总数", "查看待分配患者", "此服务暂无诊室", "暂无就绪诊室。请在下方检查排班、签到和接诊状态。"],
  }[locale];
  const role = usePortalSession()?.role;
  const hospital = role === "hospital";
  const admin = role === "admin";
  const [service, setService] = useState("general");
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('service');
    if (code && SERVICE_OPTIONS.some(o => o.code === code)) setService(code);
  }, []);
  const [latest, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [streaming, setStreaming] = useState(false);
  const inFlight = useRef<{ service: string; seq: number } | null>(null);
  const refreshSeq = useRef(0);
  const streamingRef = useRef(false);

  const refresh = useCallback(async () => {
    const svc = service;
    const pending = inFlight.current;
    if (pending && pending.service === svc) return;
    const seq = ++refreshSeq.current;
    inFlight.current = { service: svc, seq };
    try {
      const snap = await getSnapshot(svc);
      if (seq !== refreshSeq.current) return;
      setSnapshot(snap);
      setFailure(null);
      setLastRefreshed(new Date());
    } catch (err) {
      if (seq !== refreshSeq.current) return;
      const mapped = classifyFailure(err, "twin.errorLoad");
      if (mapped) setFailure(mapped);
    } finally {
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, [service]);

  useEffect(() => {

    setLoading(true);
    setFailure(null);
    setLastRefreshed(null);
    setStreaming(false);
    void refresh();

    // Prefer the live SSE stream; fall back to 5s polling if it errors
    // (proxy buffering, older backend, network hiccup).
    const abort = new AbortController();
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const setStreamingState = (value: boolean) => {
      streamingRef.current = value;
      setStreaming(value);
    };

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = () => {
      if (pollTimer || abort.signal.aborted) return;
      pollTimer = setInterval(() => void refresh(), 5000);
    };

    const closeStream = openSnapshotStream(
      service,
      {
        onFrame: (snap) => {
          if (abort.signal.aborted) return;
          if (snap.service !== service) return;
          // A slower REST response must not overwrite a newer live frame.
          refreshSeq.current += 1;
          inFlight.current = null;
          stopPolling();
          setStreamingState(true);
          setSnapshot(snap);
          setFailure(null);
          setLastRefreshed(new Date());
          setLoading(false);
        },
        onError: () => {
          if (abort.signal.aborted) return;
          setStreamingState(false);
          startPolling();
        },
        onClose: () => {
          if (abort.signal.aborted) return;
          setStreamingState(false);
          if (!abort.signal.aborted) startPolling();
        },
      },
      abort.signal,
    );

    // Safety net: if no frame arrives shortly, poll anyway so the page is
    // never blank when the stream is silently buffered by a proxy.
    const fallbackTimer = setTimeout(() => {
      if (!streamingRef.current && !abort.signal.aborted) startPolling();
    }, 6000);

    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      abort.abort();
      refreshSeq.current += 1;
      inFlight.current = null;
      streamingRef.current = false;
      stopPolling();
      closeStream();
      clearTimeout(fallbackTimer);
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, service]);

  const snapshot = latest?.service === service ? latest : null;
  const waitingForService = !snapshot && !failure;
  const readyCount = snapshot?.rooms.filter(room => room.eligible && room.position_status === "ready").length;
  const canDispatch = ops && (ops.enabled
    ? role === "staff" && ops.capabilities.includes("dispatch")
    : admin || role === "staff");

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen scroll-mt-24 bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("twin.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("twin.title")}</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {streaming ? t("twin.streaming") : t("twin.polling")} {t("twin.updated", { time: formatClock(lastRefreshed) || "—" })}
            </span>
            <LanguageSwitcher className="shrink-0" />
            <button
              type="button"
              onClick={() => {
                signOutPortalSession();
                router.replace(admin ? "/login/admin" : hospital ? "/login/hospital" : "/login/staff");
              }}
              className="min-h-11 hover:text-rose-600"
            >
              {t("login.signOut")}
            </button>
          </div>
        </div>
      </header>
      <PortalNavigation />

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6" aria-busy={waitingForService}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label htmlFor="twin-service" className="text-xs font-bold text-slate-700">
              {t("admin.colService")}
            </label>
            <select
              id="twin-service"
              value={service}
              onChange={(e) => { rememberRoomFilter(e.target.value); setService(e.target.value); }}
              className="ml-2 min-h-11 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold focus:border-blue-500 focus:outline-none"
            >
              {SERVICE_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {t(o.labelKey)}
                </option>
              ))}
            </select>
          </div>
          {snapshot && (
            <p className="min-w-0 text-xs text-ink-subtle [overflow-wrap:anywhere]">
              {t("twin.snapshot", { time: formatDateTime(snapshot.generated_at) || "—" })}
              {snapshot.service === service && snapshot.forecast && (
                <span className="ml-2 font-semibold text-blue-800">
                  Dự báo lượt mới · {snapshot.forecast.minutes} phút · v{snapshot.forecast.version}
                  {snapshot.forecast.fallback ? " (mô hình chung)" : " (theo khoa)"}
                </span>
              )}
              {snapshot.recommended_room_code && (
                <>
                  {" "}
                  {t("twin.recommendedPrefix")} <strong className="text-slate-800">{snapshot.recommended_room_code}</strong>
                </>
              )}
            </p>
          )}
        </div>

        {failure && (
          <div
            role={snapshot ? "status" : "alert"}
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
          >
            <div className="min-w-0 [overflow-wrap:anywhere]">
              {snapshot && (
                <>
                  <p className="font-bold">{t("state.staleTitle")}</p>
                  <p className="mb-1">
                    {lastRefreshed
                      ? t("state.staleBody", { time: formatClock(lastRefreshed) })
                      : t("state.staleBodyUnknown")}
                  </p>
                </>
              )}
              <span>
                {snapshot
                  ? failureText(failure, t).body
                  : `${failureText(failure, t).title}. ${failureText(failure, t).body}`}
              </span>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void refresh()}
              className="min-h-11 rounded-xl border border-rose-300 bg-surface px-3 py-2 font-bold text-danger hover:bg-rose-100 disabled:opacity-50"
            >
              {snapshot ? t("state.retryRefresh") : t("common.retry")}
            </button>
          </div>
        )}

        {snapshot && (
          <div className="space-y-3">
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                [pending, snapshot.unassigned_count ?? "—"],
                [assigned, snapshot.rooms.reduce((sum, room) => sum + room.waiting_count, 0)],
                [ready, `${readyCount} / ${snapshot.rooms.length}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-border bg-surface p-4">
                  <dt className="text-sm font-semibold text-ink-muted">{label}</dt>
                  <dd className="text-2xl font-black tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {canDispatch && (
              <Link prefetch={false} href={`/reception?service=${encodeURIComponent(service)}#desk-pending`} className="focus-ring inline-flex min-h-11 items-center text-sm font-bold text-info underline">
                {openPending} →
              </Link>
            )}
            {readyCount === 0 && snapshot.rooms.length > 0 && <p className="text-sm font-semibold text-warning">{noReady}</p>}
          </div>
        )}

        {waitingForService ? (
          <div role="status" aria-busy="true" aria-live="polite">
            <span className="block mb-3 text-sm font-semibold">{t("twin.loading")}</span>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-56 animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface p-5 shadow-sm"
                />
              ))}
            </div>
          </div>
        ) : failure && !snapshot ? null :
        !snapshot || snapshot.rooms.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-ink-muted">{noRooms}</p>
            {(admin || hospital) && <Link prefetch={false}
              href={admin ? "/admin/rooms" : "/hospital"}
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              {admin ? t("rooms.title") : t("hospital.title")}
            </Link>}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {snapshot.rooms.map((room) => (
              <RoomCard key={room.room_id} room={room} recommended={snapshot.recommended_room_code === room.code} />
            ))}
          </div>
        )}
      </div>
      </main>
    </>
  );
}

function RoomCard({ room, recommended }: { room: RoomSummary; recommended: boolean }) {
  const { t } = useI18n();
  const style = POSITION_STYLES[room.position_status] ?? POSITION_STYLES.closed;
  const statusKey = ROOM_STATUS_KEYS[room.position_status];
  const statusLabel = statusKey ? t(statusKey) : room.position_status;
  const ageSeconds = room.signal_age_seconds == null ? null : Math.round(room.signal_age_seconds);
  // Long outages read better in minutes than "653s ago"; under a minute keeps seconds.
  const agoLabel = ageSeconds == null
    ? null
    : ageSeconds >= 60
      ? t("twin.signalAgoMin", { n: Math.round(ageSeconds / 60) })
      : t("twin.signalAgo", { n: ageSeconds });
  const signalState =
    room.signal_fresh == null
      ? ageSeconds == null
        ? t("twin.signalNone")
        : agoLabel ?? ""
      : room.signal_fresh
        ? t("twin.signalFresh", { age: ageSeconds == null ? t("twin.signalJustNow") : agoLabel ?? "" })
        : t("twin.signalStale", { age: ageSeconds == null ? "—" : agoLabel ?? "" });
  return (
    <article className="min-w-0 rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="min-w-0 text-xl font-black text-slate-950 [overflow-wrap:anywhere]">
            {room.code}
            {recommended && <span className="ml-2 align-middle text-[11px] font-bold text-blue-600">{t("rooms.recommended")}</span>}
          </h2>
          <p className="mt-0.5 min-w-0 text-xs text-ink-subtle [overflow-wrap:anywhere]">{roomName(room)}</p>
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-black uppercase tracking-wider ${style}`}>
          {statusLabel}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="min-w-0 rounded-2xl bg-canvas p-3">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">{t("admin.colWaiting")}</dt>
          <dd className="mt-1 text-2xl font-black text-ink">{room.waiting_count}</dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-canvas p-3">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">{t("card.estWait")}</dt>
          <dd className="mt-1 text-2xl font-black text-ink">
            {room.eligible ? <>{room.estimated_wait_minutes}
            <span className="text-xs font-bold text-ink-subtle"> {t("common.minutes")}</span></> : "—"}
          </dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-canvas p-3">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">{t("twin.version")}</dt>
          <dd className="mt-1 text-2xl font-black text-ink">{room.room_version}</dd>
        </div>
      </dl>

      <p className="mt-3 min-w-0 text-[11px] font-semibold text-ink-subtle [overflow-wrap:anywhere]">
        {room.has_active_shift && room.staff_checked_in && t("twin.signalLabel", { state: signalState })}
        {room.median_consult_minutes != null && <>{" "}{t("twin.medianConsult", { n: room.median_consult_minutes })}</>}
        {room.map_x != null && room.map_y != null && <> · map ({room.map_x}, {room.map_y})</>}
      </p>
      <p className="mt-4 min-w-0 text-xs font-semibold text-ink-muted [overflow-wrap:anywhere]">
        {room.eligible ? t("twin.accepting") : t("twin.notAccepting")}
        {room.called_token !== null && <>{" "}{t("twin.calling", { n: room.called_token })}</>}
        {room.consulting_token !== null && <>{" "}{t("twin.consulting", { n: room.consulting_token })}</>}
      </p>
      <p className="mt-1 min-w-0 text-[11px] text-ink-subtle [overflow-wrap:anywhere]">
        {room.has_active_shift ? t("twin.shiftOpen") : t("twin.shiftClosed")} ·{" "}
        {room.has_active_shift && (room.staff_checked_in ? t("twin.checkInYes") : t("twin.checkInNo"))}{room.has_active_shift && " · "}
        {t("twin.avgPerVisit", { n: room.avg_minutes })}
        {room.last_assigned_at ? <>{" "}{t("twin.lastAssigned", { time: formatClock(room.last_assigned_at) })}</> : ""}
      </p>
      <RoomDutyHint room={room} serviceFilter />
    </article>
  );
}

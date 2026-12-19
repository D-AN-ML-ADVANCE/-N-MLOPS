"use client";

/**
 * Live coordination twin (UC08). Reads GET /rooms/snapshot only.
 * Deliberately does NOT import the 2D clinic map data: this is the dispatch
 * view over logical rooms (P101/P102/…), not the physical floor plan.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import { useI18n } from "@/lib/i18n";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";
import { formatClock, formatDateTime } from "@/lib/format";
import {
  getSnapshot,
  openSnapshotStream,
  type RoomSnapshot,
  type RoomSummary,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", label: "General Medicine" },
  { code: "orthopedics", label: "Orthopedics" },
  { code: "cardiology", label: "Cardiology" },
  { code: "dental", label: "Dental" },
  { code: "neurology", label: "Neurology" },
  { code: "gastro", label: "Gastroenterology" },
];

const POSITION_STYLES: Record<string, string> = {
  ready: "border-emerald-200 bg-emerald-50 text-emerald-800",
  busy: "border-blue-200 bg-blue-50 text-blue-800",
  called: "border-amber-200 bg-amber-50 text-warning",
  paused: "border-border bg-surface-muted text-ink-muted",
  unconfirmed: "border-amber-200 bg-amber-50 text-warning",
  closed: "border-border bg-surface-muted text-ink-muted",
};

export default function ReceptionTwinPage() {
  const router = useRouter();
  const { t } = useI18n();
  const session = usePortalSession();
  const hydrated = useHydrated();
  const [service, setService] = useState("general");
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [streaming, setStreaming] = useState(false);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const snap = await getSnapshot(service);
      setSnapshot(snap);
      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : t("twin.errorLoad"));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [service, t]);

  useEffect(() => {
    if (!hydrated) return;
    if (!session || (session.role !== "staff" && session.role !== "admin")) {
      router.replace("/login/staff");
      return;
    }

    void refresh();

    // Prefer the live SSE stream; fall back to 5s polling if it errors
    // (proxy buffering, older backend, network hiccup).
    const abort = new AbortController();
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => void refresh(), 5000);
    };

    const closeStream = openSnapshotStream(
      service,
      {
        onFrame: (snap) => {
          setSnapshot(snap);
          setError(null);
          setLastRefreshed(new Date());
          setLoading(false);
          setStreaming(true);
        },
        onError: () => {
          setStreaming(false);
          startPolling();
        },
        onClose: () => {
          setStreaming(false);
          if (!abort.signal.aborted) startPolling();
        },
      },
      abort.signal,
    );

    // Safety net: if no frame arrives shortly, poll anyway so the page is
    // never blank when the stream is silently buffered by a proxy.
    const fallbackTimer = setTimeout(() => {
      if (!streaming) startPolling();
    }, 6000);

    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      abort.abort();
      closeStream();
      clearTimeout(fallbackTimer);
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // `streaming` is intentionally not a dependency: it only gates the
    // one-shot fallback timer inside this effect run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, session, router, refresh, service]);

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              {t("twin.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("twin.title")}</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {streaming ? t("twin.streaming") : t("twin.polling")} · updated {formatClock(lastRefreshed) || "—"}
            </span>
            <Link href="/reception" className="text-blue-600 hover:text-info font-bold">
              {t("rooms.navReception")}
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

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label htmlFor="twin-service" className="text-xs font-bold text-slate-700">
              Service
            </label>
            <select
              id="twin-service"
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="ml-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold focus:border-blue-500 focus:outline-none"
            >
              {SERVICE_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          {snapshot && (
            <p className="text-xs text-ink-subtle" aria-live="polite">
              Snapshot {formatDateTime(snapshot.generated_at) || "—"}
              {snapshot.recommended_room_code && (
                <>
                  {" "}
                  · recommended: <strong className="text-slate-800">{snapshot.recommended_room_code}</strong>
                </>
              )}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
            {error}
          </p>
        )}

        {loading && !snapshot ? (
          <p className="py-16 text-center text-xs text-ink-subtle">{t("twin.loading")}</p>
        ) : !snapshot || snapshot.rooms.length === 0 ? (
          <p className="py-16 text-center text-xs text-ink-subtle">
            No dispatch rooms yet. Create rooms and open checked-in shifts to see load here.
          </p>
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
  return (
    <article className="rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-950">
            {room.code}
            {recommended && <span className="ml-2 align-middle text-[11px] font-bold text-blue-600">recommended</span>}
          </h2>
          <p className="mt-0.5 text-xs text-ink-subtle">{room.name}</p>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${style}`}>
          {room.position_status}
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-2xl bg-canvas p-3">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Waiting</dt>
          <dd className="mt-1 text-2xl font-black text-ink">{room.waiting_count}</dd>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Est. wait</dt>
          <dd className="mt-1 text-2xl font-black text-ink">
            {room.estimated_wait_minutes}
            <span className="text-xs font-bold text-ink-subtle"> min</span>
          </dd>
        </div>
        <div className="rounded-2xl bg-canvas p-3">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-subtle">Version</dt>
          <dd className="mt-1 text-2xl font-black text-ink">{room.room_version}</dd>
        </div>
      </dl>

      <p className="mt-3 text-[11px] font-semibold text-ink-subtle">
        Signal: {room.signal_fresh == null ? (room.signal_age_seconds == null ? "no signal yet" : `${Math.round(room.signal_age_seconds)}s ago`) : room.signal_fresh ? `fresh (${room.signal_age_seconds == null ? "just now" : `${Math.round(room.signal_age_seconds)}s ago`})` : `stale (${room.signal_age_seconds == null ? "—" : `${Math.round(room.signal_age_seconds)}s ago`})`}
        {room.median_consult_minutes != null && <> · median consult {room.median_consult_minutes} min</>}
        {room.map_x != null && room.map_y != null && <> · map ({room.map_x}, {room.map_y})</>}
      </p>
      <p className="mt-4 text-xs font-semibold text-ink-muted">
        {room.eligible ? t("twin.accepting") : t("twin.notAccepting")}
        {room.called_token !== null && <> · calling #{room.called_token}</>}
        {room.consulting_token !== null && <> · consulting #{room.consulting_token}</>}
      </p>
      <p className="mt-1 text-[11px] text-ink-subtle">
        Shift {room.has_active_shift ? "open" : "closed"} · check-in {room.staff_checked_in ? "yes" : "no"} ·
        avg {room.avg_minutes} min/visit
        {room.last_assigned_at ? ` · last assigned ${formatClock(room.last_assigned_at)}` : ""}
      </p>
    </article>
  );
}

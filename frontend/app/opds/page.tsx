"use client";

import { useSnapshotExpiry } from "../journey/useSnapshotExpiry";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { roomById } from "@/lib/clinic2d-data";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import {
  classifyFailure,
  failureFromStatus,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import { formatClock } from "@/lib/format";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";

type OpdData = {
  department: string;
  code?: string;
  doctor: string;
  room: string;
  timing: string;
  status: "Available" | "Busy" | "Closed" | string;
  status_code?: "available" | "busy" | "break";
  waiting: number;
  wait_time?: string;
  wait_minutes?: number;
  current_token: number | null;
};

function onBreak({ status_code, status }: OpdData) {
  return status_code ? status_code === "break" : status === "Closed" || status === "Doctor on Break";
}

function OpdCard({ opd, stale }: { opd: OpdData; stale: boolean }) {
  const { t } = useI18n();
  const { department, doctor, room, waiting, wait_minutes, current_token, timing } = opd;
  // Legacy labels like "Room 204" do not necessarily correspond to P204.
  const roomLabel = typeof room === "string" ? room.trim() : "";
  const mapRoom = /^p\d+$/i.test(roomLabel) ? roomById(roomLabel.toLowerCase()) : undefined;
  const code = opd.code?.trim().toLowerCase();
  const canRegister = code && Object.hasOwn(DEPARTMENT_KEYS, code);
  const isClosed = onBreak(opd);
  const isBusy = opd.status_code ? opd.status_code === "busy" : opd.status === "Busy";

  const statusLabel = isClosed
    ? t("status.onBreak")
    : isBusy
    ? t("status.busy")
    : t("status.available");

  const departmentLabel = canRegister ? t(DEPARTMENT_KEYS[code]) : department;
  const waitLabel = isClosed || wait_minutes == null
    ? t("live.noEstimate")
    : wait_minutes > 0 ? `${wait_minutes} ${t("common.minutes")}` : t("wait.noWait");

  const statusBadge = isClosed
    ? "bg-surface-muted text-ink-muted border-border"
    : isBusy
    ? "bg-amber-50 text-amber-700 border-amber-200"
    : "bg-emerald-50 text-success border-emerald-200";

  const dotColor = isClosed
    ? "bg-slate-400"
    : isBusy
    ? "bg-amber-500"
    : "bg-emerald-500";

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm focus-within:border-focus sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-ink [overflow-wrap:anywhere]">{departmentLabel}</h2>
        <span className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadge}`}>
          <span className={`size-2 rounded-full ${dotColor}`} />
          {statusLabel}
        </span>
      </div>
      <div className="text-sm leading-6 text-ink-muted [overflow-wrap:anywhere]">
        <p className="font-semibold text-ink">{doctor}</p>
        <p className="flex flex-wrap items-center gap-x-2">
          {roomLabel && <span>{roomLabel}</span>}
          {mapRoom && !stale && (
            <Link
              href={`/clinic-2d?room=${mapRoom.id}`}
              prefetch={false}
              className="inline-flex min-h-11 max-w-full items-center gap-1 rounded font-semibold text-ink underline underline-offset-4"
            >
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              <span>{t("clinic.mapLink")}<span className="sr-only"> {mapRoom.code}</span></span>
            </Link>
          )}
          <span>{roomLabel && "· "}{timing}</span>
        </p>
      </div>
      <dl className="mt-auto grid grid-cols-2 gap-3 rounded-xl bg-canvas p-3 text-sm text-ink-muted">
        <div>
          <dt>{t("card.inQueue")}</dt>
          <dd className="text-xl font-bold tabular-nums text-ink">{waiting}</dd>
        </div>
        <div>
          <dt>{t("card.estWait")}</dt>
          <dd className="text-xl font-bold tabular-nums text-ink [overflow-wrap:anywhere]">{waitLabel}</dd>
        </div>
        <div className="col-span-2 flex flex-wrap justify-between gap-1">
          <dt>{t("card.nowServing")}</dt>
          <dd className="font-semibold text-ink">{current_token ? `#${current_token}` : t("card.noneActive")}</dd>
        </div>
      </dl>
      {canRegister && !isClosed && !stale && (
        <Link
          href={`/verify?department=${code}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border-strong text-sm font-bold text-ink hover:bg-canvas focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {t("landing.primaryCta")}<span className="sr-only"> {departmentLabel}</span>
        </Link>
      )}
    </article>
  );
}

export default function Home() {
  const { t } = useI18n();

  const [opds, setOpds] = useState<OpdData[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [requestFailure, setFailure] = useState<FailureState | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const expired = useSnapshotExpiry(lastUpdated);
  const failure = requestFailure ?? expired;
  // Announced only when the board data really changes, so the live region does
  // not speak on every 8 s poll.
  const [announcement, setAnnouncement] = useState("");

  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastFingerprint = useRef<string | null>(null);
  const hadFailure = useRef(false);
  const retryAfter = useRef(0);

  const fetchOpds = useCallback(async () => {
    if (inFlight.current) {
      // A manual Refresh/Retry arrived while a poll is already in flight. The
      // poll's finally block will settle loading state; clear the manual
      // spinner now so the button does not stay disabled saying "Refreshing..."
      // until the next 8 s poll tick.
      setIsRefreshing(false);
      return;
    }

    inFlight.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetchWithTimeout(apiUrl("/opds"), {
        signal: controller.signal, cache: "no-store",
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        hadFailure.current = true;
        retryAfter.current = Date.now() + (response.status === 429 ? 60000 : 30000);
        setFailure(failureFromStatus(response.status, "error.offlineTitle"));
        return;
      }
      const data: OpdData[] = await response.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(data) || data.some(row => !row || typeof row.department !== "string" ||
        (row.code != null && typeof row.code !== "string") || !Number.isSafeInteger(row.waiting) || row.waiting < 0)) {
        throw new Error("Invalid department list");
      }
      retryAfter.current = 0;
      const fingerprint = JSON.stringify(data);
      setOpds(data);
      setFailure(null);
      const stamped = new Date();
      setLastUpdated(stamped);
      if (hadFailure.current) {
        hadFailure.current = false;
        setAnnouncement(t("live.recovered", { time: formatClock(stamped) }));
      } else if (lastFingerprint.current !== fingerprint) {
        setAnnouncement(t("live.updated", { time: formatClock(stamped) }));
      }
      lastFingerprint.current = fingerprint;
    } catch (err) {
      const mapped = classifyFailure(err, "error.offlineTitle");
      if (!mapped) return;
      if (controller.signal.aborted) return;
      hadFailure.current = true;
      retryAfter.current = Date.now() + 30000;
      setFailure(mapped);
    } finally {
      if (abortRef.current === controller && !controller.signal.aborted) {
        inFlight.current = false;
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [t]);

  // Poll while the tab is visible; stop entirely when it is hidden.
  useEffect(() => {
    fetchOpds();

    let interval: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (interval === null) {
        interval = setInterval(() => {
          if (navigator.onLine && Date.now() >= retryAfter.current) void fetchOpds();
        }, 8000);
      }
    };

    const stop = () => {
      if (interval !== null) {
        clearInterval(interval);
        interval = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        fetchOpds();
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onVisibilityChange);
      abortRef.current?.abort();
      // The aborted request will never settle, so clear the guard or the
      // StrictMode remount's fetch is skipped and the public board renders
      // "no OPD active" with zero stats until the first poll tick (8 s).
      inFlight.current = false;
    };
  }, [fetchOpds]);

  const totalWaiting = opds.reduce((sum, item) => sum + item.waiting, 0);
  const activeOpdsCount = opds.filter((item) => !onBreak(item)).length;

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-canvas text-ink">
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
            <Link href="/" className="text-lg font-extrabold tracking-tight">QueueLess</Link>
            <LanguageSwitcher />
            <nav className="flex w-full gap-2 text-sm font-bold sm:w-auto">
              <Link href="/check-token" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border px-2 text-center sm:flex-auto sm:px-4">
                {t("nav.checkToken")}
              </Link>
              <Link href="/verify" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-primary px-2 text-center text-white hover:bg-primary-hover sm:flex-auto sm:px-4">
                {t("landing.primaryCta")}
              </Link>
            </nav>
          </div>
        </header>
        <section id="opds" className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t("live.title")}</h1>
              {opds.length > 0 && (
                <p className="mt-1 text-sm text-ink-muted">
                  {t("live.summary", { open: activeOpdsCount, total: opds.length, waiting: totalWaiting })}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                aria-live="off"
                className="flex flex-wrap items-center gap-2 text-xs text-ink-muted"
              >
                {lastUpdated ? (
                  <>
                    <span>
                      {t("live.lastUpdated", { time: formatClock(lastUpdated) })}
                    </span>
                    {failure && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                        {t("live.staleChip")}
                      </span>
                    )}
                  </>
                ) : loading ? (
                  <span>{t("live.fetching")}</span>
                ) : null}
              </div>
              {/* Polite live region: data changes and the recovery notice. */}
              <p role="status" aria-live="polite" className="sr-only">
                {!failure && announcement}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsRefreshing(true);
                  fetchOpds();
                }}
                disabled={isRefreshing}
                aria-live="polite"
                className="min-h-11 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm hover:bg-canvas transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                title={t("common.refresh")}
              >
                {isRefreshing ? t("common.refreshing") : t("common.refresh")}
              </button>
            </div>
          </div>

          {/* STALE NOTICE: previous numbers stay on screen but are marked old. */}
          {failure && lastUpdated && (
            <div
              role="status"
              aria-live="polite"
              className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold">{t("state.staleTitle")}</p>
                  <p className="mt-1 text-xs font-medium">
                    {t("state.staleBody", { time: formatClock(lastUpdated) })}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRefreshing(true);
                      fetchOpds();
                    }}
                    disabled={isRefreshing}
                    className="rounded-xl border border-amber-300 bg-surface px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRefreshing ? t("common.retrying") : t("state.retryRefresh")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* HARD FAILURE: no good data exists to show yet. */}
          {failure && !lastUpdated && (
            <div
              role="alert"
              className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold">{failureText(failure, t).title}</p>
                  <p className="mt-1 text-xs text-rose-700">
                    {failureText(failure, t).body}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRefreshing(true);
                      fetchOpds();
                    }}
                    disabled={isRefreshing}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isRefreshing ? t("common.retrying") : t("common.retry")}
                  </button>
                  <Link href="/clinic-2d" prefetch={false} className="inline-flex min-h-11 items-center rounded-xl border border-border-strong bg-surface px-3 font-semibold text-ink">
                    {t("clinic.mapLink")} · 3D
                  </Link>
                  <Link
                    href="/check-token"
                    className="inline-flex items-center rounded-xl border border-rose-300 bg-surface px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("nav.checkToken")}
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* CARDS GRID */}
          <div
            className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3"
            aria-busy={loading}
            role={loading ? "status" : undefined}
          >
            {loading ? (
              // Skeleton loading cards
              Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse motion-reduce:animate-none rounded-2xl border border-border bg-slate-100/70 p-6"
                />
              ))
            ) : opds.length > 0 ? (
              opds.map((opd) => (
                <OpdCard key={opd.code || opd.department} opd={opd} stale={Boolean(failure)} />
              ))
            ) : !failure ? (
              <div className="col-span-full py-12 text-center text-ink-subtle">
                {t("card.noOpds")}
              </div>
            ) : null}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="border-t border-border bg-surface">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-extrabold text-ink text-sm">QueueLess</p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-6 text-xs text-ink-subtle font-medium">
              <Link href="/" className="inline-block py-1 hover:text-blue-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {t("footer.home")}
              </Link>
              <Link href="/check-token" className="inline-block py-1 hover:text-blue-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {t("footer.check")}
              </Link>
              <Link href="/verify" className="inline-block py-1 hover:text-blue-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {t("footer.get")}
              </Link>
              <Link href="/login/staff" className="inline-block py-1 font-bold text-blue-600 hover:text-blue-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {t("footer.doctor")}
              </Link>
              <Link href="/sections" className="inline-block py-1 font-bold text-ink hover:text-blue-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                {t("footer.sections")}
              </Link>
            </div>
          </div>
        </footer>
      </main>
    </>
  );
}

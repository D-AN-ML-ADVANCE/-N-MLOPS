"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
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

function OpdCard({
  department,
  code,
  doctor,
  room,
  status,
  status_code,
  waiting,
  wait_minutes,
  current_token,
  timing,
}: OpdData) {
  const { t } = useI18n();

  // Older API responses only carry the English label, so fall back to it.
  const statusCode =
    status_code ??
    (status === "Busy"
      ? "busy"
      : status === "Doctor on Break" || status === "Closed"
        ? "break"
        : "available");

  const isClosed = statusCode === "break";
  const isBusy = statusCode === "busy";

  const statusLabel = isClosed
    ? t("status.onBreak")
    : isBusy
    ? t("status.busy")
    : t("status.available");

  const departmentLabel =
    code && DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : department;

  // wait_minutes is authoritative (backend: waiting * avg consultation).
  // Missing/null/0 means no wait; never fall through to the raw English
  // wait_time string, which renders untranslated (or empty) in Hindi mode.
  const waitLabel =
    (wait_minutes ?? 0) > 0
      ? `${wait_minutes} ${t("common.minutes")}`
      : t("wait.noWait");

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
    <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:border-blue-200">
      <div>
        {/* Header: Dept name + Status badge */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("card.opdDept")}
            </p>
            <h3 className="mt-1 min-w-0 break-words text-xl font-black tracking-tight text-ink [overflow-wrap:anywhere]">
              {departmentLabel}
            </h3>
          </div>

          <div
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${statusBadge}`}
          >
            <span className={`h-2 w-2 rounded-full ${dotColor}`} />
            {statusLabel}
          </div>
        </div>

        {/* Doctor & Room */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            {t("card.attending")}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words font-bold text-ink text-sm">{doctor}</p>
              <p className="break-words text-xs text-ink-muted font-semibold mt-0.5">{room}</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100/70 text-base shadow-sm">
              👨‍⚕️
            </div>
          </div>
        </div>

        {/* Live Queue Numbers */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("card.inQueue")}
            </p>
            <p className="mt-1 text-2xl font-black text-ink">
              {waiting}
            </p>
            <p className="text-[11px] text-ink-muted font-semibold">
              {waiting === 1
                ? t("card.patientWaiting")
                : t("card.patientsWaiting")}
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("card.estWait")}
            </p>
            <p className="mt-1 text-2xl font-black text-blue-600">
              {waitLabel}
            </p>
            <p className="text-[11px] text-ink-muted font-semibold">
              {t("card.approximate")}
            </p>
          </div>
        </div>
      </div>

      {/* Serving Token & Timing */}
      <div className="mt-4 flex items-center justify-between border-t border-blue-100 pt-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            {t("card.nowServing")}
          </p>
          <p className="mt-0.5 text-lg font-black text-blue-700">
            {current_token
              ? `Token #${current_token}`
              : t("card.noneActive")}
          </p>
        </div>

        <div className="text-right">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            {t("card.opdHours")}
          </p>
          <p className="mt-0.5 text-xs font-bold text-slate-800">{timing}</p>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { t } = useI18n();

  const [opds, setOpds] = useState<OpdData[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  // Announced only when the board data really changes, so the live region does
  // not speak on every 8 s poll.
  const [announcement, setAnnouncement] = useState("");
  // Polite notice shown once after a failed poll starts succeeding again.
  const [recoveryNote, setRecoveryNote] = useState("");

  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastFingerprint = useRef<string | null>(null);
  const hadFailure = useRef(false);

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
        signal: controller.signal,
      });
      if (!response.ok) {
        hadFailure.current = true;
        setFailure(failureFromStatus(response.status, "error.offlineTitle"));
        return;
      }
      const data: OpdData[] = await response.json();
      const fingerprint = JSON.stringify(data);
      setOpds(data);
      setFailure(null);
      const stamped = new Date();
      setLastUpdated(stamped);
      if (hadFailure.current) {
        hadFailure.current = false;
        setRecoveryNote(t("live.recovered", { time: formatClock(stamped) }));
      }
      if (lastFingerprint.current !== fingerprint) {
        lastFingerprint.current = fingerprint;
        setAnnouncement(t("live.updated", { time: formatClock(stamped) }));
      }
    } catch (err) {
      const mapped = classifyFailure(err, "error.offlineTitle");
      if (!mapped) return;
      console.error("Error fetching live OPDs:", err);
      hadFailure.current = true;
      setFailure(mapped);
    } finally {
      inFlight.current = false;
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [t]);

  // Poll while the tab is visible; stop entirely when it is hidden.
  useEffect(() => {
    fetchOpds();

    let interval: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (interval === null) {
        interval = setInterval(fetchOpds, 8000);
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

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      abortRef.current?.abort();
      // The aborted request will never settle, so clear the guard or the
      // StrictMode remount's fetch is skipped and the public board renders
      // "no OPD active" with zero stats until the first poll tick (8 s).
      inFlight.current = false;
    };
  }, [fetchOpds]);

  // Aggregate statistics dynamically from live data. The backend never
  // sends status "Closed" (its labels are Available/Busy/Doctor on Break,
  // status_code break/busy/available), so classify by status_code exactly
  // like OpdCard does. Average wait uses the backend's own wait_minutes
  // (waiting * AVERAGE_CONSULTATION_TIME) rather than re-deriving it here.
  const totalWaiting = opds.reduce((sum, item) => sum + item.waiting, 0);
  const activeOpds = opds.filter(
    (o) =>
      o.status_code !== "break" &&
      !(o.status_code === undefined && o.status === "Closed"),
  );
  const activeOpdsCount = activeOpds.length;
  const averageWaitMinutes =
    activeOpdsCount > 0
      ? Math.round(
          activeOpds.reduce(
            (sum, item) => sum + Math.max(0, item.wait_minutes ?? 0),
            0,
          ) /
            activeOpdsCount,
        )
      : 0;

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6 sm:py-4">
          {/* Logo */}
          <Link href="/" className="flex min-w-0 items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-lg shadow-blue-200">
              Q
            </div>
            <div className="min-w-0">
              <p className="text-lg font-extrabold tracking-tight">QueueLess</p>
              <p className="hidden text-[11px] font-semibold uppercase tracking-widest text-ink-subtle sm:block">
                {t("brand.tagline")}
              </p>
            </div>
          </Link>

          {/* Navigation */}
          <nav className="hidden items-center gap-8 md:flex">
            <a
              href="#opds"
              className="inline-flex items-center min-h-[24px] text-sm font-semibold text-ink-muted transition hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("nav.liveOpds")}
            </a>
            <a
              href="#how-it-works"
              className="inline-flex items-center min-h-[24px] text-sm font-medium text-ink-subtle transition hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("nav.howItWorks")}
            </a>
            <a
              href="#features"
              className="inline-flex items-center min-h-[24px] text-sm font-medium text-ink-subtle transition hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("nav.features")}
            </a>
            <Link
              href="/check-token"
              className="inline-flex items-center min-h-[24px] text-sm font-semibold text-blue-600 transition hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("nav.checkToken")}
            </Link>
            <Link
              href="/sections"
              className="text-xs font-bold uppercase tracking-wider rounded-lg bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800 transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              🔐 {t("nav.signIn")}
            </Link>
          </nav>

          {/* Actions */}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
            <Link
              href="/sections"
              aria-label={t("nav.signIn")}
              className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-slate-800 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              🔐 <span className="hidden sm:inline">{t("nav.signIn")}</span>
            </Link>

            <div className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 sm:flex border border-emerald-100">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-bold text-success">
                {t("home.systemOnline")}
              </span>
            </div>

            <LanguageSwitcher />

            <Link
              href="/verify"
              className="hidden whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 sm:inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("home.getToken")}
            </Link>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden">
        <div className="absolute -left-32 top-10 h-72 w-72 rounded-full bg-blue-200/30 blur-3xl" />
        <div className="absolute -right-32 top-32 h-96 w-96 rounded-full bg-cyan-200/30 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-6 py-16 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                {t("hero.badge")}
              </span>
            </div>

            <h1 className="mt-6 text-5xl font-black leading-[1.08] tracking-tight text-slate-950 sm:text-6xl">
              {t("hero.title1")}
              <span className="block text-blue-600">{t("hero.title2")}</span>
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-8 text-ink-muted font-normal">
              {t("hero.subtitle")}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/verify"
                className="rounded-xl bg-blue-600 px-7 py-4 text-center text-sm font-bold text-white shadow-xl shadow-blue-200 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("hero.ctaPrimary")}
              </Link>
              <Link
                href="/check-token"
                className="rounded-xl border border-border bg-surface px-7 py-4 text-center text-sm font-bold text-slate-700 shadow-sm transition hover:border-blue-200 hover:text-blue-600 hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("hero.ctaSecondary")}
              </Link>
            </div>
          </div>

          {/* LIVE AGGREGATED METRICS */}
          <div className="mt-12 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("metrics.activeOpds")}
              </p>
              <p aria-live="off" className="mt-2 text-3xl font-black text-ink">
                {loading ? "..." : activeOpdsCount}
              </p>
              <p className="text-xs text-ink-subtle font-medium mt-1">
                {t("metrics.accepting")}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("metrics.specialists")}
              </p>
              <p aria-live="off" className="mt-2 text-3xl font-black text-ink">
                {loading ? "..." : opds.length}
              </p>
              <p className="text-xs text-ink-subtle font-medium mt-1">
                {t("metrics.onDuty")}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("metrics.waiting")}
              </p>
              <p aria-live="off" className="mt-2 text-3xl font-black text-ink">
                {loading ? "..." : totalWaiting}
              </p>
              <p className="text-xs text-ink-subtle font-medium mt-1">
                {t("metrics.acrossAll")}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("metrics.avgWait")}
              </p>
              <p aria-live="off" className="mt-2 text-3xl font-black text-blue-600">
                {loading
                  ? "..."
                  : `${averageWaitMinutes} ${t("common.minutes")}`}
              </p>
              <p className="text-xs text-ink-subtle font-medium mt-1">
                {t("metrics.currentAverage")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE OPD DASHBOARD */}
      <section id="opds" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
                  {t("live.kicker")}
                </p>
              </div>
              <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                {t("live.title")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-ink-subtle">
                {t("live.description")}
              </p>
            </div>

            {/* Refresh control */}
            <div className="flex flex-wrap items-center gap-3">
              <div
                aria-live="off"
                className="flex items-center gap-2 rounded-xl border border-border bg-canvas px-4 py-2 text-xs text-ink-subtle font-medium"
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
                ) : (
                  <span>{t("live.fetching")}</span>
                )}
              </div>
              {/* Polite live region: data changes and the recovery notice. */}
              <p role="status" aria-live="polite" className="sr-only">
                {recoveryNote || announcement}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsRefreshing(true);
                  fetchOpds();
                }}
                disabled={isRefreshing}
                aria-live="polite"
                className="rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-canvas transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
            className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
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
                <OpdCard
                  key={opd.department}
                  department={opd.department}
                  code={opd.code}
                  status_code={opd.status_code}
                  wait_minutes={opd.wait_minutes}
                  doctor={opd.doctor}
                  room={opd.room}
                  timing={opd.timing}
                  status={opd.status}
                  waiting={opd.waiting}
                  current_token={opd.current_token}
                />
              ))
            ) : !failure ? (
              <div className="col-span-3 py-12 text-center text-ink-subtle">
                {t("card.noOpds")}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="bg-[#f8fafc]">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              {t("how.kicker")}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
              {t("how.title")}
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-7 shadow-sm transition hover:shadow-md">
              <span className="text-xs font-black text-blue-600 tracking-wider">
                {t("how.stepLabel", { number: "01" })}
              </span>
              <div className="mt-4 text-3xl">🏥</div>
              <h3 className="mt-4 text-lg font-bold text-ink">
                {t("how.step1.title")}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink-subtle">
                {t("how.step1.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-7 shadow-sm transition hover:shadow-md">
              <span className="text-xs font-black text-blue-600 tracking-wider">
                {t("how.stepLabel", { number: "02" })}
              </span>
              <div className="mt-4 text-3xl">📱</div>
              <h3 className="mt-4 text-lg font-bold text-ink">
                {t("how.step2.title")}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink-subtle">
                {t("how.step2.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-7 shadow-sm transition hover:shadow-md">
              <span className="text-xs font-black text-blue-600 tracking-wider">
                {t("how.stepLabel", { number: "03" })}
              </span>
              <div className="mt-4 text-3xl">🎟️</div>
              <h3 className="mt-4 text-lg font-bold text-ink">
                {t("how.step3.title")}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink-subtle">
                {t("how.step3.description")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="bg-surface border-t border-border">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              {t("features.kicker")}
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
              {t("features.title")}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-ink-subtle">
              {t("features.description")}
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">🎫</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.tokens.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.tokens.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">⚡</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.priority.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.priority.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">⏱️</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.wait.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.wait.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">🔒</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.privacy.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.privacy.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">🩺</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.staff.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.staff.description")}
              </p>
            </div>

            <div className="rounded-2xl border border-border p-6 bg-slate-50/50">
              <div className="text-2xl">📈</div>
              <h3 className="mt-4 text-base font-bold text-ink">
                {t("features.insights.title")}
              </h3>
              <p className="mt-2 text-xs leading-6 text-ink-subtle">
                {t("features.insights.description")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA SECTION */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl bg-slate-950 px-8 py-12 text-white sm:px-12 sm:py-14 shadow-2xl">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-400">
                {t("cta.kicker")}
              </p>
              <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
                {t("cta.title")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                {t("cta.description")}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/verify"
                className="shrink-0 rounded-xl bg-blue-600 px-6 py-3.5 text-center text-sm font-bold text-white shadow-lg transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("cta.primary")}
              </Link>
              <Link
                href="/check-token"
                className="shrink-0 rounded-xl bg-white/10 px-6 py-3.5 text-center text-sm font-bold text-white border border-white/20 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("cta.secondary")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-extrabold text-ink text-sm">QueueLess</p>
            <p className="text-xs text-ink-subtle mt-0.5">
              {t("footer.tagline")}
            </p>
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

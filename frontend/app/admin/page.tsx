"use client";

import EmployeeAccounts from "@/components/EmployeeAccounts";
import PortalGuard, { PortalNavigation } from "@/lib/PortalGuard";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { API_BASE_URL } from "@/lib/api";
import { formatClock, hospitalDate } from "@/lib/format";
import { signOutPortalSession, portalFetch } from "@/lib/auth";
import { classifyFailure } from "@/lib/fetch-state";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

type OverviewData = {
  total_patients: number;
  waiting_patients: number;
  consulting_patients: number;
  completed_patients: number;
  skipped_patients: number;
  emergency_cases: number;
  total_doctors: number;
  active_doctors: number;
  open_opds: number;
  avg_wait_minutes: number;
  avg_consultation_time: number;
};

type DepartmentLoad = {
  department_id: number;
  department_name: string;
  department_code: string;
  doctor_name: string;
  room_number: string;
  is_available: boolean;
  timing: string;
  waiting: number;
  consulting: number;
  completed: number;
  total_registered: number;
  avg_wait_minutes: number;
  current_token: number | null;
  load_level: "Normal" | "Elevated" | "Critical";
  bottleneck_alert: boolean;
  suggestion: string;
};

type AnalyticsData = {
  department_workload: { name: string; code: string; waiting: number; completed: number; total: number }[];
  priority_distribution: { priority: string; count: number }[];
  hourly_patient_flow: { hour: string; patients: number; capacity: number }[];
  doctor_utilization: {
    id: number;
    doctor: string;
    department: string;
    room: string;
    is_available: boolean;
    patients_served: number;
    pending_queue: number;
    utilization_pct: number;
  }[];
};

type DemoServiceStats = {
  service: string;
  visits: number;
  avg_length_of_stay: number;
  avg_satisfaction: number;
  staff: number;
  attendance_pct: number;
};

type DemoWeek = {
  week: number;
  requested: number;
  admitted: number;
  refused: number;
  satisfaction: number;
  morale: number;
};

type DemoStaffAttendance = {
  name: string;
  role: string;
  service: string;
  present: number;
  total: number;
  attendance_pct: number;
};

type DemoOverview = {
  available: boolean;
  dataset: {
    visits: number;
    staff: number;
    weeks: number;
    services: number;
    shifts: number;
    avg_length_of_stay: number;
    avg_satisfaction: number;
  } | null;
  services: DemoServiceStats[];
  weekly: DemoWeek[];
  staff_attendance: DemoStaffAttendance[];
  data_quality: {
    schedule?: {
      rows?: number;
      accepted?: number;
      rejected?: number;
      rejected_name_count?: number;
      role_service_conflicts?: number;
    };
    live_queue?: { queued_now?: number };
    generated_at?: string;
  } | null;
};

const PRIORITY_COLORS = ["#ef4444", "#f59e0b", "#ec4899", "#3b82f6", "#64748b"];

// Backend averages are floats (or null when no data); never render raw
// NaN/Infinity/blank from a partial API payload in the ops console.
function fmtMetric(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const rounded = Number.isFinite(value) ? Math.round(value * 10) / 10 : value;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}${suffix}`;
}
function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${fmtMetric(value)}%`;
}
// Wait time: missing/non-finite data must not read as "No wait". Only a
// genuine zero means nobody is waiting.
function fmtWait(value: number | null | undefined, noWait: string, minutes: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value > 0 ? `${fmtMetric(value)} ${minutes}` : noWait;
}

type ScheduleQuality = NonNullable<NonNullable<DemoOverview["data_quality"]>["schedule"]>;
type SummaryTranslate = (
  key: "admin.qualitySummary",
  vars?: Record<string, string | number>
) => string;
// Only mention rejection/conflict clauses when the counts are non-zero; the
// old fixed sentence read "0 names are not on it" on a clean import. The
// translated template still carries both clauses (and one `{n}` used for two
// distinct counts), so markers locate the optional parts in either locale.
function scheduleQualityLine(schedule: ScheduleQuality, t: SummaryTranslate): string {
  const rows = (schedule.rows ?? 0).toLocaleString();
  const accepted = (schedule.accepted ?? 0).toLocaleString();
  const rejected = schedule.rejected ?? 0;
  const rejectedNames = schedule.rejected_name_count ?? 0;
  const conflicts = schedule.role_service_conflicts ?? 0;
  const REJECTED_MARK = "\u2063R\u2063";
  const COUNT_MARK = "\u2063N\u2063";
  const rendered = t("admin.qualitySummary", {
    rows,
    accepted,
    rejected: REJECTED_MARK,
    n: COUNT_MARK,
  });
  const sentences = rendered.split(/(?<=[.।])\s+/);
  let first = sentences[0] ?? "";
  let second = sentences[1] ?? "";
  const punctMatch = /[.।]\s*$/.exec(first);
  const punct = punctMatch ? punctMatch[0].trimEnd() : ".";
  if (rejected === 0) {
    const markIdx = first.indexOf(REJECTED_MARK);
    if (markIdx >= 0) {
      const before = first.slice(0, markIdx);
      const cut = Math.max(before.lastIndexOf(" and "), before.lastIndexOf(" और "));
      if (cut >= 0) first = before.slice(0, cut) + punct;
    }
  } else {
    first = first.replace(REJECTED_MARK, rejected.toLocaleString());
    if (rejectedNames === 0) {
      const ni = first.indexOf(COUNT_MARK);
      const before = first.slice(0, ni);
      const cut = Math.max(before.lastIndexOf(" because "), before.lastIndexOf(" क्योंकि "));
      if (cut >= 0) first = before.slice(0, cut) + punct;
      else first = first.replace(COUNT_MARK, "0");
    } else {
      first = first.replace(COUNT_MARK, String(rejectedNames));
    }
  }
  second = conflicts === 0 ? "" : second.replace(COUNT_MARK, String(conflicts));
  return [first.trim(), second.trim()].filter(Boolean).join(" ");
}

export default function AdminDashboardPage() {
  return <PortalGuard access="admin"><Workspace /></PortalGuard>;
}

function Workspace() {
  const router = useRouter();
  const { t } = useI18n();
  // Localized department label: known department codes come from the shared
  // DEPARTMENT_KEYS map; unknown codes keep the API-provided name.
  const deptLabel = (code: string | null | undefined, fallback: string) =>
    code && DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : fallback;
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [deptLoads, setDeptLoads] = useState<DepartmentLoad[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [demoOverview, setDemoOverview] = useState<DemoOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Starts empty: rendering `new Date()` during SSR guarantees a mismatch.
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState("");
  // True only for connectivity failures; CSV export errors must not tell the
  // operator to start the backend, which is still running in that case.
  const [errorHint, setErrorHint] = useState(false);

  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  // Submit/load failures move focus to the alert banner (role=alert + id).
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  // Error recovery: the banner's Retry button re-runs the fetch that failed.
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryAction, setRetryAction] = useState<(() => Promise<boolean>) | null>(null);
  const retryInFlight = useRef(false);
  const recoveryFocusRef = useRef<HTMLHeadingElement | null>(null);
  // Export is a download action: a rapid double click must not fetch and save
  // the CSV twice. Synchronous ref guard + disabled/aria-busy UI.
  const [exporting, setExporting] = useState(false);
  const exportInFlight = useRef(false);

  const fetchData = useCallback(async function runFetchData(): Promise<boolean> {
    if (inFlight.current) {
      // Manual Refresh pressed during an in-flight poll: the poll's finally
      // settles loading state, so clear the manual spinner here instead of
      // leaving the button disabled on "Refreshing..." until the next 5 s poll.
      setIsRefreshing(false);
      return false;
    }

    inFlight.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const [ovRes, dlRes, anRes] = await Promise.all([
        portalFetch("/admin/overview", { signal: controller.signal }),
        portalFetch("/admin/department-load", { signal: controller.signal }),
        portalFetch("/admin/analytics", { signal: controller.signal }),
      ]);


      if (!ovRes.ok || !dlRes.ok || !anRes.ok) {
        throw new Error("Failed to load admin analytics");
      }

      const ovData = await ovRes.json();
      const dlData = await dlRes.json();
      const anData = await anRes.json();

      setOverview(ovData);
      setDeptLoads(dlData);
      setAnalytics(anData);
      setLastUpdated(new Date());
      // The 5 s poll only owns the connectivity error it raises itself. A CSV
      // export failure must survive a healthy poll tick instead of being wiped
      // by setError("") before the operator can read it or press Retry.
      // Clear any poll/connectivity error; an export failure is a separate
      // action and must stay visible until the operator sees it.
      setError((prev) => (prev === t("admin.errorExport") ? prev : ""));
      setErrorHint(false);
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return false;
      console.error("Admin dashboard fetch error:", err);
      const failure = classifyFailure(err, "admin.errorConnect");
      if (!failure) return false;
      setError(t(failure.bodyKey));
      setErrorHint(true);
      setRetryAction(() => runFetchData);
      return false;
    } finally {
      inFlight.current = false;
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [t]);

  // The historical dataset changes only when the importer runs, so it is not
  // part of the 5-second live poll.
  const fetchDemoOverview = useCallback(async () => {
    try {
      const response = await portalFetch("/demo/overview");
      if (!response.ok) return;
      const data: DemoOverview = await response.json();
      setDemoOverview(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      console.error("Demo overview fetch error:", err);
    }
  }, []);

  // Admin console is gated: employees sign in with their code + PIN.
  useEffect(() => {

    fetchData();
    void fetchDemoOverview();

    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer === null) {
        timer = setInterval(fetchData, 5000);
      }
    };

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        fetchData();
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      abortRef.current?.abort();
      // The aborted request never settles; clear the guard so the StrictMode
      // remount's fetch is not skipped and the dashboard data arrives on the
      // first load instead of waiting for the next poll tick.
      inFlight.current = false;
    };
  }, [fetchData, fetchDemoOverview]);

  // Authenticated CSV download; shared by the toolbar button and the error banner's retry.
  const handleExport = useCallback(async function runHandleExport(): Promise<boolean> {
    if (exportInFlight.current) return false;
    exportInFlight.current = true;
    setExporting(true);
    try {
      const response = await portalFetch("/admin/export/today.csv");
      if (!response.ok) throw new Error(`Export failed (${response.status})`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `queueless-today-${hospitalDate()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setError("");
      setErrorHint(false);
      return true;
    } catch (err) {
      console.error("CSV export failed:", err);
      setError(t("admin.errorExport"));
      setErrorHint(false);
      setRetryAction(() => runHandleExport);
      return false;
    } finally {
      exportInFlight.current = false;
      setExporting(false);
    }
  }, [t]);

  // Single-flight retry: a double click while the first retry is pending must
  // not issue a second request. Focus returns to the page heading on success
  // (never to <body>, which would jump the viewport back to the top).
  async function retryLastError(): Promise<void> {
    if (retryInFlight.current) return;
    const action = retryAction;
    if (!action) return;
    retryInFlight.current = true;
    setRetryBusy(true);
    try {
      const ok = await action();
      if (ok) recoveryFocusRef.current?.focus({ preventScroll: true });
    } finally {
      retryInFlight.current = false;
      setRetryBusy(false);
    }
  }

  // Move focus to the alert banner when a refresh/export fails.
  useEffect(() => {
    if (error) errorBannerRef.current?.focus();
  }, [error]);

  const activeBottlenecks = deptLoads.filter((d) => d.bottleneck_alert);
  // "Flow nominal" and "no bottlenecks" are conclusions — only state them
  // once the data behind them has actually arrived.
  const dataReady = Boolean(overview) && deptLoads.length > 0;

  const serviceLabel = (service: string): string => {
    switch (service) {
      case "emergency":
        return t("admin.serviceEmergency");
      case "surgery":
        return t("admin.serviceSurgery");
      case "general_medicine":
        return t("admin.serviceGeneralMedicine");
      case "icu":
        return t("admin.serviceIcu");
      default:
        return service;
    }
  };

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink pb-16">
      {/* ADMIN TOP NAVIGATION */}
      <header className="sm:sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 font-black text-white shadow-md">
                Q
              </div>
              <div>
                <p className="text-base font-extrabold tracking-tight text-slate-950">
                  QueueLess
                </p>
                <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                  {t("admin.subtitle")}
                </p>
              </div>
            </Link>

            <span className="hidden h-6 w-px bg-slate-200 sm:block" />

            <div className="hidden items-center gap-2 rounded-full border border-border bg-canvas px-3 py-1 text-xs font-semibold text-slate-700 sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  activeBottlenecks.length > 0
                    ? "bg-amber-500"
                    : error && !dataReady
                      ? "bg-rose-500"
                      : "bg-emerald-500"
                }`}
              />
              {activeBottlenecks.length > 0
                ? t("admin.alertBottlenecks", { n: fmtMetric(activeBottlenecks.length) })
                : dataReady
                  ? t("admin.flowNominal")
                  : error
                    ? t("admin.flowUnavailable")
                    : t("admin.flowChecking")}
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-4">
            <LanguageSwitcher />
            <div aria-live="off" className="text-xs text-ink-subtle font-medium hidden md:block">
              {t("admin.autoRefreshLast", { time: formatClock(lastUpdated) || "—" })}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsRefreshing(true);
                fetchData();
              }}
              disabled={isRefreshing}
              className="rounded-xl border border-border bg-surface px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-canvas transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {isRefreshing ? t("common.refreshing") : t("common.refresh")}
            </button>

            <button
              type="button"
              onClick={() => {
                void handleExport();
              }}
              disabled={exporting}
              aria-busy={exporting}
              className="rounded-xl border border-border bg-surface px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-canvas transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {exporting ? t("common.loading") : t("admin.exportToday")}
            </button>


            <button
              type="button"
              onClick={() => {
                signOutPortalSession();
                router.replace("/login/admin");
              }}
              className="inline-flex min-h-6 items-center text-xs font-semibold text-ink-subtle hover:text-rose-600 transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("login.signOut")}
            </button>

            <Link
              href="/"
              className="inline-flex min-h-6 items-center text-xs font-semibold text-ink-subtle hover:text-ink transition motion-reduce:transition-none"
            >
              {t("common.publicView")}
            </Link>
          </div>
        </div>
      </header>
      <PortalNavigation />
      <nav aria-label={t("admin.title")} className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 py-4 sm:px-6 lg:grid-cols-5">
        <a href="#admin-todayLiveFlow" className="focus-ring flex min-h-11 items-center rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">
          {t("admin.todayLiveFlow")}
        </a>
        <a href="#admin-bottleneckTitle" className="focus-ring flex min-h-11 items-center rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">
          {t("admin.bottleneckTitle")}
        </a>
        <a href="#admin-flowChartTitle" className="focus-ring flex min-h-11 items-center rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">
          {t("admin.flowChartTitle")}
        </a>
        <a href="#admin-matrixTitle" className="focus-ring flex min-h-11 items-center rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">
          {t("admin.matrixTitle")}
        </a>
        <a href="#admin-histTitle" className="focus-ring flex min-h-11 items-center rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">
          {t("admin.histTitle")}
        </a>
      </nav>
      <EmployeeAccounts />

      {/* DASHBOARD CONTAINER */}
      <div className="mx-auto max-w-7xl px-3 py-5 space-y-5 sm:px-6 sm:py-8 sm:space-y-8">
        {/* TITLE BANNER */}
        <div id="admin-todayLiveFlow" tabIndex={-1} className="scroll-mt-6 sm:scroll-mt-44 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1
              ref={recoveryFocusRef}
              tabIndex={-1}
              className="text-2xl font-black text-slate-950 tracking-tight sm:text-3xl focus-visible:outline-none"
            >
              {t("admin.title")}
            </h1>
            <p className="text-xs text-ink-subtle mt-1">
              {t("admin.description")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-bold text-slate-700">
              {t("admin.todayLiveFlow")}
            </span>
          </div>
        </div>

        {/* ERROR NOTICE */}
        {error && (
          <div
            ref={errorBannerRef}
            id="admin-error"
            tabIndex={-1}
            role={dataReady && errorHint ? "status" : "alert"}
            aria-live={dataReady && errorHint ? "polite" : undefined}
            aria-busy={retryBusy}
            className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <div className="min-w-0">
              {dataReady && errorHint && (
                <>
                  <p className="font-bold">{t("state.staleTitle")}</p>
                  <p className="mb-1">
                    {lastUpdated
                      ? t("state.staleBody", { time: formatClock(lastUpdated) })
                      : t("state.staleBodyUnknown")}
                  </p>
                </>
              )}
              <span>⚠️ {error}{errorHint ? <> {t("admin.errorBackendHint", { API_BASE_URL })}</> : null}</span>
            </div>
            <button
              type="button"
              onClick={retryLastError}
              disabled={retryBusy}
              className="shrink-0 rounded-lg border border-rose-300 bg-surface px-3 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              {retryBusy
                ? t("common.retrying")
                : dataReady && errorHint
                  ? t("state.retryRefresh")
                  : t("common.retry")}
            </button>
          </div>
        )}

        {/* 1. OVERVIEW STATS CARDS */}
        {loading && (
          <p role="status" className="sr-only">
            {t("admin.loadingAnalytics")}
          </p>
        )}
        <div aria-busy={loading} className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statTotalIntake")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-ink">
              {loading ? t("common.loadingEllipsis") : (overview ? fmtMetric(overview.total_patients) : "—")}
            </p>
            <p className="mt-1 text-[11px] text-ink-muted font-medium">{t("admin.statTotalIntakeHint")}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statWaiting")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-blue-600">
              {loading ? t("common.loadingEllipsis") : (overview ? fmtMetric(overview.waiting_patients) : "—")}
            </p>
            <p className="mt-1 text-[11px] text-blue-700 font-semibold">
              {t("admin.statAvgWait", { n: fmtMetric(overview?.avg_wait_minutes) })}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statConsulting")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-info">
              {loading ? t("common.loadingEllipsis") : (overview ? fmtMetric(overview.consulting_patients) : "—")}
            </p>
            <p className="mt-1 text-[11px] text-ink-muted font-medium">{t("admin.statConsultingHint")}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statCompleted")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-emerald-600">
              {loading ? t("common.loadingEllipsis") : (overview ? fmtMetric(overview.completed_patients) : "—")}
            </p>
            <p className="mt-1 text-[11px] text-ink-muted font-medium">{t("admin.statCompletedHint")}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statPriority")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-rose-600">
              {loading ? t("common.loadingEllipsis") : (overview ? fmtMetric(overview.emergency_cases) : "—")}
            </p>
            <p className="mt-1 text-[11px] text-rose-600 font-semibold">{t("admin.statPriorityHint")}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("admin.statPhysicians")}
            </p>
            <p aria-live="off" className="mt-1 text-3xl font-black text-ink">
              {loading
                ? t("common.loadingEllipsis")
                : overview
                  ? `${fmtMetric(overview.active_doctors)}/${fmtMetric(overview.total_doctors)}`
                  : "—"}
            </p>
            <p className="mt-1 text-[11px] text-success font-semibold">{t("admin.statPhysiciansHint")}</p>
          </div>
        </div>

        {/* 2. BOTTLENECK DETECTION & RECOMMENDATIONS ENGINE */}
        <div id="admin-bottleneckTitle" tabIndex={-1} className="scroll-mt-6 sm:scroll-mt-44 rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-base text-amber-600">
                ⚡
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  {t("admin.bottleneckTitle")}
                </h2>
                <p className="text-xs text-ink-subtle">
                  {t("admin.bottleneckDesc")}
                </p>
              </div>
            </div>

            <span className="text-xs font-black rounded-lg bg-surface-muted px-3 py-1 text-slate-700">
              {t("admin.bottleneckBadge")}
            </span>
          </div>

          <div className="mt-5 space-y-3">
            {activeBottlenecks.length > 0 ? (
              activeBottlenecks.map((item) => (
                <div
                  key={item.department_id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 text-base">⚠️</span>
                    <div>
                      <p className="font-bold text-amber-900 text-sm">
                        {t("admin.queueLoad", { dept: deptLabel(item.department_code, item.department_name), load_level: item.load_level })}
                      </p>
                      <p className="mt-0.5 text-warning font-medium">{item.suggestion}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-lg bg-surface px-2.5 py-1 text-xs font-bold text-amber-900 border border-amber-200 shadow-sm">
                      {t("admin.waitingHint", { n: fmtMetric(item.waiting), m: fmtMetric(item.avg_wait_minutes) })}
                    </span>
                    <Link
                      href="/doctor"
                      className="inline-flex min-h-6 items-center rounded-lg bg-warning px-3 py-1 text-xs font-bold text-white hover:bg-amber-900 transition motion-reduce:transition-none"
                    >
                      {t("admin.manageOpd")}
                    </Link>
                  </div>
                </div>
              ))
            ) : dataReady ? (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs font-medium text-emerald-800">
                <span className="text-base">✓</span>
                <span>
                  {t("admin.allNominal")}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-border bg-canvas p-4 text-xs font-medium text-ink-subtle">
                <span className="text-base">⏳</span>
                <span>{t("admin.loadingDeptLoadsHint")}</span>
              </div>
            )}
          </div>
        </div>

        {/* 3. INTERACTIVE RECHARTS VISUALIZATIONS */}
        <div id="admin-flowChartTitle" tabIndex={-1} className="scroll-mt-6 sm:scroll-mt-44 grid gap-4 sm:gap-8 lg:grid-cols-12">
          {/* A. HOURLY PATIENT INTAKE FLOW (8 COLS) */}
          <div className="lg:col-span-8 rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-950">
                  {t("admin.flowChartTitle")}
                </h3>
                <p className="text-xs text-ink-subtle">
                  {t("admin.flowChartDesc")}
                </p>
              </div>
              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
                {t("admin.opdHours")}
              </span>
            </div>

            <div className="h-72 w-full">
              {analytics && analytics.hourly_patient_flow.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.hourly_patient_flow} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} title={t("admin.flowChartTitle")} desc={t("admin.flowChartDesc")} aria-label={t("admin.flowChartTitle")}>
                    <defs>
                      <linearGradient id="patientFlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
                    <Area
                      type="monotone"
                      dataKey="patients"
                      name={t("admin.seriesPatientIntake")}
                      stroke="#2563eb"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#patientFlow)"
                    />
                    <Area
                      type="monotone"
                      dataKey="capacity"
                      name={t("admin.seriesCapacity")}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      fill="transparent"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-ink-subtle">
                  {t("admin.loadingFlow")}
                </div>
              )}
            </div>
          </div>

          {/* B. PRIORITY BREAKDOWN PIE CHART (4 COLS) */}
          <div className="lg:col-span-4 rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
            <div className="border-b border-slate-100 pb-4 mb-4">
              <h3 className="text-base font-bold text-slate-950">
                {t("admin.priorityChartTitle")}
              </h3>
              <p className="text-xs text-ink-subtle">
                {t("admin.priorityChartDesc")}
              </p>
            </div>

            <div className="h-56 w-full">
              {analytics && analytics.priority_distribution.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart title={t("admin.priorityChartTitle")} desc={t("admin.priorityChartDesc")} aria-label={t("admin.priorityChartTitle")}>
                    <Pie
                      data={analytics.priority_distribution}
                      dataKey="count"
                      nameKey="priority"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={3}
                      rootTabIndex={-1}
                    >
                      {analytics.priority_distribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={PRIORITY_COLORS[index % PRIORITY_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-ink-subtle">
                  {t("admin.noPriorityData")}
                </div>
              )}
            </div>

            {/* Legend pills */}
            <div className="mt-2 flex flex-wrap gap-2 justify-center text-[11px]">
              {analytics?.priority_distribution.map((item, idx) => (
                <div key={item.priority} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PRIORITY_COLORS[idx % PRIORITY_COLORS.length] }}
                  />
                  <span className="font-semibold text-slate-700">{item.priority}:</span>
                  <span className="text-ink-subtle font-bold">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 4. DEPARTMENT WORKLOAD & QUEUE COMPARISON (BAR CHART) */}
        <div className="rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {t("admin.workloadChartTitle")}
              </h3>
              <p className="text-xs text-ink-subtle">
                {t("admin.workloadChartDesc")}
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            {analytics && analytics.department_workload.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  title={t("admin.workloadChartTitle")}
                  desc={t("admin.workloadChartDesc")}
                  aria-label={t("admin.workloadChartTitle")}
                  data={analytics.department_workload.map((d) => ({
                    ...d,
                    name: deptLabel(d.code, d.name),
                  }))}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderRadius: "12px",
                      border: "1px solid #e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
                  <Bar dataKey="waiting" name={t("admin.statWaiting")} fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="completed" name={t("admin.statCompleted")} fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-subtle">
                {t("admin.loadingWorkload")}
              </div>
            )}
          </div>
        </div>

        {/* 5. DEPARTMENT LIVE LOAD MONITORING TABLE */}
        <div id="admin-matrixTitle" tabIndex={-1} className="scroll-mt-6 sm:scroll-mt-44 rounded-3xl border border-border bg-surface shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <h3 className="text-base font-bold text-slate-950">
              {t("admin.matrixTitle")}
            </h3>
            <p className="text-xs text-ink-subtle">
              {t("admin.matrixDesc")}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/30 text-ink-subtle font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th scope="col" className="px-6 py-3.5">{t("common.department")}</th>
                  <th scope="col" className="px-6 py-3.5">{t("admin.colDoctor")}</th>
                  <th scope="col" className="px-6 py-3.5">{t("admin.colRoom")}</th>
                  <th scope="col" className="px-6 py-3.5 text-right tabular-nums">{t("admin.colWaiting")}</th>
                  <th scope="col" className="px-6 py-3.5 text-right tabular-nums">{t("admin.colNowServing")}</th>
                  <th scope="col" className="px-6 py-3.5 text-right tabular-nums">{t("admin.colEstWait")}</th>
                  <th scope="col" className="px-6 py-3.5">{t("admin.colLoadLevel")}</th>
                  <th scope="col" className="px-6 py-3.5 text-right">{t("admin.colAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {deptLoads.length === 0 && (
                  <tr>
                    <td role="status" aria-live="polite" colSpan={8} className="px-6 py-8 text-center text-xs font-medium text-ink-subtle">
                      {loading ? t("admin.loadingDeptLoads") : t("admin.noDeptLoads")}
                    </td>
                  </tr>
                )}
                {deptLoads.map((opd) => (
                  <tr key={opd.department_id} className="hover:bg-slate-50/50 transition">
                    <td className="px-6 py-4 font-bold text-ink text-sm">
                      {deptLabel(opd.department_code, opd.department_name)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${opd.is_available ? "bg-emerald-500" : "bg-amber-500"}`} />
                        <span className="font-semibold text-slate-800">{opd.doctor_name}</span>
                        {!opd.is_available && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700 border border-amber-200">
                            {t("admin.onBreakBadge")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-ink-muted font-medium">{opd.room_number}</td>
                    <td className="px-6 py-4 text-right tabular-nums">
                      <span className="font-black text-ink text-sm">{fmtMetric(opd.waiting)}</span>
                      <span className="text-ink-subtle text-[11px] ml-1">{t("admin.unitPatients")}</span>
                    </td>
                    <td className="px-6 py-4 text-right tabular-nums">
                      {opd.current_token ? (
                        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-black text-blue-700">
                          #{opd.current_token}
                        </span>
                      ) : (
                        <span className="text-ink-subtle">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-bold text-blue-600 text-right tabular-nums">
                      {fmtWait(opd.avg_wait_minutes, t("admin.noWait"), t("common.minutes"))}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                          opd.load_level === "Critical"
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : opd.load_level === "Elevated"
                            ? "bg-amber-50 text-warning border border-amber-200"
                            : "bg-emerald-50 text-success border border-emerald-200"
                        }`}
                      >
                        {opd.load_level}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        href="/doctor"
                        className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-canvas transition shadow-sm"
                      >
                        {t("admin.openConsole")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 6. HISTORICAL DATASET */}
        <div id="admin-histTitle" tabIndex={-1} className="scroll-mt-6 sm:scroll-mt-44 overflow-hidden rounded-3xl border border-border bg-surface shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/60 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {t("admin.histTitle")}
              </h3>
              <p className="text-xs text-ink-subtle">
                {t("admin.histDesc")}
              </p>
            </div>
            <span className="w-fit rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              {t("admin.histBadge")}
            </span>
          </div>

          {demoOverview?.available && demoOverview.dataset ? (
            <div className="space-y-6 p-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: t("admin.histVisits"),
                    value: demoOverview.dataset.visits.toLocaleString(),
                    hint: t("admin.histVisitsHint", {
                      weeks: fmtMetric(demoOverview.dataset.weeks),
                      services: fmtMetric(demoOverview.dataset.services),
                    }),
                  },
                  {
                    label: t("admin.histAvgStay"),
                    value: fmtMetric(demoOverview.dataset.avg_length_of_stay, "d"),
                    hint: t("admin.histAvgStayHint"),
                  },
                  {
                    label: t("admin.histSatisfaction"),
                    value: fmtPct(demoOverview.dataset.avg_satisfaction),
                    hint: t("admin.histSatisfactionHint"),
                  },
                  {
                    label: t("admin.histStaff"),
                    value: demoOverview.dataset.staff.toLocaleString(),
                    hint: t("admin.histStaffHint", {
                      shifts: demoOverview.dataset.shifts.toLocaleString(),
                    }),
                  },
                ].map((card) => (
                  <div key={card.label} className="rounded-2xl border border-border bg-slate-50/40 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                      {card.label}
                    </p>
                    <p className="mt-2 text-2xl font-black text-slate-950">{card.value}</p>
                    <p className="mt-1 text-[11px] text-ink-subtle">{card.hint}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-2xl border border-border p-5">
                  <h4 className="text-sm font-bold text-slate-950">
                    {t("admin.demandChartTitle")}
                  </h4>
                  <p className="text-xs text-ink-subtle">
                    {t("admin.demandChartDesc")}
                  </p>
                  <div className="mt-4 h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={demoOverview.weekly} title={t("admin.demandChartTitle")} desc={t("admin.demandChartDesc")} aria-label={t("admin.demandChartTitle")}>
                        <defs>
                          <linearGradient id="demoRequested" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="demoAdmitted" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                        <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderRadius: "12px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
                        <Area
                          type="monotone"
                          dataKey="requested"
                          name={t("admin.seriesRequested")}
                          stroke="#3b82f6"
                          fill="url(#demoRequested)"
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="admitted"
                          name={t("admin.seriesAdmitted")}
                          stroke="#10b981"
                          fill="url(#demoAdmitted)"
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="refused"
                          name={t("admin.seriesRefused")}
                          stroke="#f59e0b"
                          fill="transparent"
                          strokeWidth={2}
                          strokeDasharray="4 3"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-border p-5">
                  <h4 className="text-sm font-bold text-slate-950">{t("admin.servicePerfTitle")}</h4>
                  <p className="text-xs text-ink-subtle">
                    {t("admin.servicePerfDesc")}
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                        <tr>
                          <th scope="col" className="py-2 pr-3">{t("admin.colService")}</th>
                          <th scope="col" className="px-3 py-2 text-right tabular-nums">{t("admin.colVisits")}</th>
                          <th scope="col" className="px-3 py-2 text-right tabular-nums">{t("admin.colAvgStay")}</th>
                          <th scope="col" className="px-3 py-2 text-right tabular-nums">{t("admin.colSatisfaction")}</th>
                          <th scope="col" className="px-3 py-2 text-right tabular-nums">{t("admin.colStaff")}</th>
                          <th scope="col" className="py-2 pl-3 text-right tabular-nums">{t("admin.colAttendance")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {demoOverview.services.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-4 text-center text-xs font-medium text-ink-subtle">
                              {t("admin.noServices")}
                            </td>
                          </tr>
                        )}
                        {demoOverview.services.map((row) => (
                          <tr key={row.service}>
                            <td className="py-2.5 pr-3 font-bold text-ink">
                              {serviceLabel(row.service)}
                            </td>
                            <td className="px-3 py-2.5 text-ink-muted text-right tabular-nums">{fmtMetric(row.visits)}</td>
                            <td className="px-3 py-2.5 text-ink-muted text-right tabular-nums">{fmtMetric(row.avg_length_of_stay, "d")}</td>
                            <td className="px-3 py-2.5 text-ink-muted text-right tabular-nums">{fmtPct(row.avg_satisfaction)}</td>
                            <td className="px-3 py-2.5 text-ink-muted text-right tabular-nums">{fmtMetric(row.staff)}</td>
                            <td className="py-2.5 pl-3 text-right font-bold text-blue-600 tabular-nums">
                              {fmtPct(row.attendance_pct)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <div className="rounded-2xl border border-border p-5">
                  <h4 className="text-sm font-bold text-slate-950">{t("admin.rosterTitle")}</h4>
                  <p className="text-xs text-ink-subtle">
                    {t("admin.rosterDesc")}
                  </p>
                  <ul className="mt-4 space-y-3">
                    {demoOverview.staff_attendance.length === 0 && (
                      <li className="text-xs font-medium text-ink-subtle">{t("admin.noAttendance")}</li>
                    )}
                    {demoOverview.staff_attendance.slice(0, 6).map((person, index) => (
                      <li key={`${person.name}-${person.service}-${index}`}>
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="font-bold text-slate-800">
                            {person.name}
                            <span className="ml-2 font-medium text-ink-subtle capitalize">
                              {person.role.replace("_", " ")}
                            </span>
                          </span>
                          <span className="font-bold text-ink-muted">{fmtPct(person.attendance_pct)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${Math.min(Math.max(Number.isFinite(person.attendance_pct) ? person.attendance_pct : 0, 0), 100)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
                  <h4 className="text-sm font-bold text-amber-900">{t("admin.qualityTitle")}</h4>
                  <p className="mt-2 text-xs leading-5 text-warning">
                    {demoOverview.data_quality?.schedule ? (
                      scheduleQualityLine(demoOverview.data_quality.schedule, t)
                    ) : (
                      t("admin.qualityMissing")
                    )}
                  </p>
                  <p className="mt-3 text-xs leading-5 text-warning">
                    {t("admin.qualitySeeded", {
                      n: demoOverview.data_quality?.live_queue?.queued_now ?? 0,
                    })}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-ink-subtle">
              {t("admin.histEmpty", {
                code: "python import_demo_data.py",
                dir: "backend/",
              })}
            </div>
          )}
        </div>
      </div>
      </main>
    </>
  );
}

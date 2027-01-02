"use client";
import { watchTicket } from "./watchTicket";
import QueueWait, { type WaitSnapshot } from "./QueueWait";
import CarePreview from '@/components/CarePreview';
import MyAftercare from "@/components/MyAftercare";

import { useSnapshotExpiry } from "../../journey/useSnapshotExpiry";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { formatClock, formatDateTime } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import {
  classifyFailure,
  failureFromStatus,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import { cloneSource, floorName } from '@/lib/clinic-shared';
import { roomById } from "@/lib/clinic2d-data";
import { activeToday, visitGuidance } from "../../journey/visit-guidance";
import { clearPatientSession, patientFetch, patientLandingRoute, useHydrated, usePatientSession } from "@/lib/auth";
import {
  DEPARTMENT_KEYS,
  PRIORITY_KEYS,
  VISIT_STATUS_KEYS,
  useI18n,
  type TranslationKey,
} from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { Printer } from "lucide-react";
import TicketQR from "@/components/TicketQR";
import { FamilyVisits, familyCopy } from "@/components/FamilyVisits";
import EmailVerification from "@/components/EmailVerification";
import SkipLink from "@/components/SkipLink";

type Patient = {
  created_at?: string;
  id: number;
  name: string;
  age: number;
  phone: string;
  department: string;
  token_number: number;
  intake_key?: string | null;
  visit_step?: string | null;
  status: string;
  symptoms: string | null;
  priority: string;
};

type QueueStatus = WaitSnapshot & {
  care_target?: string;
  care_remaining?: string[];
  your_token: number;
  current_token: number | null;
  queue_position: number | null;
  patients_ahead: number;
};

const REFRESH_INTERVAL_MS = 5000;
const terminalStatuses = new Set(["completed", "cancelled", "skipped", "absent"]);

/**
 * True numeric token ids only. Interpolating undefined/an array/the static
 * "active" placeholder produced `/patients/undefined` polls that 404 forever.
 */
function isNumericTokenId(value: string | null | undefined): value is string {
  return typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0;
}

/**
 * Reads the real browser pathname after hydration.
 *
 * Static export serves `/queue/*` from the prebuilt `/queue/active` HTML
 * (public/_redirects `200` rewrite), so `useParams().id` is baked as "active"
 * in that artifact even though the address bar holds a real numeric id.
 * `getServerSnapshot` returns null, matching the SSR/hydrating render, so this
 * never causes a hydration mismatch; after hydration the live pathname is
 * returned synchronously on the same render tick as `useHydrated()`.
 */
function subscribeBrowserPathname(onStoreChange: () => void): () => void {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function readBrowserPathname(): string {
  const path = window.location.pathname;
  const base = process.env.NEXT_PUBLIC_RECOVERY_BASE;
  return base && path.startsWith(base + "/") ? path.slice(base.length) : path;
}

function readServerPathname(): null {
  return null;
}

function useBrowserPathname(): string | null {
  return useSyncExternalStore(
    subscribeBrowserPathname,
    readBrowserPathname,
    readServerPathname
  );
}

/** Numeric token id in a `/queue/<id>` pathname, or null when absent/non-numeric. */
function queueIdFromPathname(pathname: string | null): string | null {
  if (!pathname) return null;
  const match = /^\/queue\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  let segment: string;
  try {
    segment = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return isNumericTokenId(segment) ? segment : null;
}

// Cancellation has its own copy; a rate-limit response must not say "cancel
// failed" when nothing was attempted.
function cancelErrorMessage(
  status: number,
  t: (key: TranslationKey) => string
): string {
  return status === 429 ? t("login.errorRateLimited") : t("queue.cancelFailed");
}

const directions = {
  vi: ["Chờ lễ tân phân phòng", "Đến khu chờ, chưa vào khám", "Đến lượt bạn · Vào phòng", "Đang khám", "Xuất trình vé này khi được gọi.", "Chưa có chỉ đường cho phòng này. Hãy hỏi lễ tân.", "Chưa xác định được phòng. Hãy hỏi lễ tân trước khi vào."],
  en: ["Waiting for room assignment", "Wait outside until called", "Your turn · Enter room", "Consultation in progress", "Show this ticket when called.", "No map directions for this room. Ask reception.", "Room not confirmed. Ask reception before entering."],
  es: ["Espera la asignación de sala", "Espera fuera hasta que te llamen", "Tu turno · Entra en la sala", "Consulta en curso", "Muestra el turno cuando te llamen.", "Sala sin ruta. Pregunta en recepción.", "Sala sin confirmar. Pregunta antes de entrar."],
  fr: ["En attente d’une salle", "Attendez dehors jusqu’à l’appel", "À votre tour · Entrez en salle", "Consultation en cours", "Présentez ce ticket à l’appel.", "Salle hors plan. Demandez à l’accueil.", "Salle non confirmée. Consultez l’accueil avant d’entrer."],
  hi: ["रिसेप्शन से कक्ष मिलने की प्रतीक्षा करें", "बुलाए जाने तक बाहर प्रतीक्षा करें", "आपकी बारी · कक्ष में जाएँ", "परामर्श जारी है", "बुलाने पर टिकट दिखाएँ।", "नक्शे पर कक्ष नहीं है। रिसेप्शन से पूछें।", "कक्ष की पुष्टि नहीं हुई। प्रवेश से पहले रिसेप्शन से पूछें।"],
  zh: ["等待前台分配诊室", "请在诊室外等候叫号", "轮到您了，请进入诊室", "就诊中", "叫号时请出示此票。", "该诊室暂无地图路线，请咨询前台。", "诊室未确认，进入前请咨询前台。"],
};

function TicketDirection({ patient, code, movement }: { patient: Patient; code?: string | null; movement: string }) {
  const { t, locale } = useI18n();
  const text = directions[locale];
  const waiting = patient.status === "waiting";
  const pending = patient.status === "awaiting_assignment" || (waiting && !code);
  const called = patient.status === "called";
  const room = !pending && typeof code === "string" ? code.trim().toUpperCase() : "";
  const id = room.toLowerCase();
  const upstairs = cloneSource.has(id);
  const destination = upstairs ? {id} : room && roomById(id);
  const enter = called && !!room;
  const heading = pending ? text[0] : !room ? text[6] : waiting ? text[1] : called ? text[2] : text[3];
  return <section data-ticket-step={pending ? "awaiting_assignment" : patient.status} data-assigned-room={room || undefined}
    className={"flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 text-ink sm:px-6 " + (enter ? "bg-success-surface" : "bg-info-surface")}>
    <div className="min-w-0 flex-1 basis-52 space-y-1 [overflow-wrap:anywhere]" role={called ? "alert" : "status"} aria-atomic="true">
      {movement && <strong className="block">{movement}</strong>}
      <p className="font-bold">{heading}</p>
      {room && <p className="text-3xl font-black">{t("hospital.room")} {room}{upstairs && ' · ' + floorName[locale] + ' 2'}</p>}
      {pending ? <p className="text-sm">{t("queue.awaitingRoomHint")}</p> : room && <>
        {(waiting || called) && <p className="text-sm">{text[4]}</p>}
        {!destination && <p className="text-sm">{text[5]}</p>}
      </>}
    </div>
    {destination && (waiting || called) && <Link prefetch={false} className="focus-ring inline-flex min-h-11 items-center rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary" href={`/clinic-2d?room=${destination.id}&visit=${patient.id}`}>{t("clinic.mapLink")} · {room}</Link>}
  </section>;
}

export default function QueueClient() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useI18n();
  const hydrated = useHydrated();
  const patientSession = usePatientSession();

  const patientIdRaw = params.id;
  const paramId = Array.isArray(patientIdRaw)
    ? patientIdRaw[0]
    : patientIdRaw;
  const browserPathname = useBrowserPathname();
  // The static export rewrites /queue/* to the prebuilt /queue/active page, so
  // the baked param can be "active" while the address bar is /queue/12345.
  // Prefer a numeric param, otherwise recover the id from the real pathname
  // (Next's usePathname, then the live window pathname as a fallback). A
  // non-numeric result keeps the existing "active"/missing-token behaviour.
  const pathId = queueIdFromPathname(browserPathname ?? pathname);
  const patientId = isNumericTokenId(paramId)
    ? paramId
    : pathId ?? paramId;
  // Only positive numeric ids are real tokens.
  const isValidId = isNumericTokenId(patientId);

  const [patient, setPatient] = useState<Patient | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [pollFailed, setStale] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [missingToken, setMissingToken] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const expired = useSnapshotExpiry(lastUpdated, !!patient && !terminalStatuses.has(patient.status));
  const stale = pollFailed || !!expired;
  const [actionError, setActionError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const leaveTriggerRef = useRef<HTMLButtonElement | null>(null);
  const keepWaitingRef = useRef<HTMLButtonElement | null>(null);
  const terminalNoticeRef = useRef<HTMLDivElement | null>(null);
  const focusCancelledRef = useRef(false);
  const focusLeaveAfterFailRef = useRef(false);

  // The Leave queue trigger unmounts while the inline confirmation is shown, so
  // focus would drop to <body>. Move it to the safe option (Keep waiting) on open.
  useEffect(() => {
    if (confirmingLeave) keepWaitingRef.current?.focus();
  }, [confirmingLeave]);

  // On a failed cancel the confirmation panel unmounts while focus is on its
  // "Yes" button, which would drop focus to <body>. Return it to the Leave
  // trigger so the keyboard user can read the alert and retry.
  useEffect(() => {
    if (confirmingLeave || !focusLeaveAfterFailRef.current) return;
    focusLeaveAfterFailRef.current = false;
    leaveTriggerRef.current?.focus();
  }, [confirmingLeave]);

  // After a confirmed cancel the Leave button is gone; move focus to the
  // terminal-status notice once the refreshed patient state renders.
  useEffect(() => {
    if (!focusCancelledRef.current) return;
    if (!patient || !terminalStatuses.has(patient.status)) return;
    focusCancelledRef.current = false;
    terminalNoticeRef.current?.focus();
  }, [patient]);

  const dismissLeaveConfirm = useCallback(() => {
    setConfirmingLeave(false);
    requestAnimationFrame(() => leaveTriggerRef.current?.focus());
  }, []);

  // Prevents overlapping polls and lets us cancel the request on unmount.
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(false);
  // Once a visit is terminal there is nothing left to poll: the next tick stops
  // the interval instead of re-fetching a finished token forever.
  const terminalRef = useRef(false);
  // The 5s poll re-renders this page with the same status text. Only a real
  // token/status change may reach the single polite status region below.
  const lastAnnouncedRef = useRef("");

  // A same-route id change (/queue/12 -> /queue/34) reuses this component.
  // Drop the previous token's data first: otherwise a 404 or failed load on
  // the new id leaves `patient` populated and the old token keeps rendering
  // under the new URL. Kept separate from the polling effect so a locale
  // switch (which changes `t`/fetchQueueData) never blanks a loaded page.
  useEffect(() => {
    hasLoadedRef.current = false;
    terminalRef.current = false;
    lastAnnouncedRef.current = "";
    setAnnouncement("");
    setPatient(null);
    setStale(false);
    setQueueStatus(null);
    setFailure(null);
    setNotFound(false);
    setMissingToken(false);
    setLastUpdated(null);
    setLoading(true);
    setConfirmingLeave(false);
    setActionError("");
  }, [patientId, patientSession]);

  const fetchQueueData = useCallback(async () => {
    if (!isValidId || inFlight.current) return;

    inFlight.current = true;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const [patientResponse, queueResponse] = await Promise.all([
        patientFetch(`/patients/${patientId}`, { signal: controller.signal, cache: "no-store" }),
        patientFetch(`/patients/${patientId}/queue-status`, {
          signal: controller.signal, cache: "no-store",
        }),
      ]);

      if (controller.signal.aborted) return;
      if ([401, 403].includes(patientResponse.status) || [401, 403].includes(queueResponse.status)) {
        // Not signed in for this number — OTP verification unlocks the dashboard.
        // patientFetch already drops the session on 401, but 403 (a live token
        // for a different number) is only handled here: clear it explicitly so
        // a foreign token is never left in localStorage behind /verify.
        clearPatientSession();
        router.replace(`/verify?next=/queue/${patientId}`);
        return;
      }

      if (patientResponse.status === 404) {
        // Valid-format id that does not exist (incl. >int64, which the API
        // 404s cleanly): same missing-token card as the invalid-id path,
        // not the generic load-error text.
        setNotFound(true);
        return;
      }

      if (!patientResponse.ok) {
        if (hasLoadedRef.current) setStale(true);
        else setFailure(failureFromStatus(patientResponse.status, "queue.errorLoad"));
        return;
      }

      if (!queueResponse.ok) {
        if (hasLoadedRef.current) setStale(true);
        else setFailure(failureFromStatus(queueResponse.status, "queue.errorLoad"));
        return;
      }

      const [patientData, queueData] = await Promise.all([
        patientResponse.json(),
        queueResponse.json(),
      ]);

      if (controller.signal.aborted) return;
      setStale(false);
      if (patientData.id !== Number(patientId) || patientData.phone !== patientSession?.phone) {
        setPatient(null);
        setNotFound(true);
        return;
      }
      try { sessionStorage.setItem("queueless.selectedVisit", String(patientData.id)); } catch { /* private browsing */ }
      setPatient(patientData);
      terminalRef.current = terminalStatuses.has(patientData.status);
      hasLoadedRef.current = true;
      // Announce once per real status change: position/wait move on every poll,
      // and a live region driven by them would talk over the patient.
      const announceKey = `${patientData.status}:${patientData.token_number}`;
      if (announceKey !== lastAnnouncedRef.current) {
        lastAnnouncedRef.current = announceKey;
        const announceStatusKey = VISIT_STATUS_KEYS[patientData.status];
        setAnnouncement(
          announceStatusKey ? t(announceStatusKey) : patientData.status
        );
      }
      // The two requests can straddle a call or a referral. Never pair a
      // stale room countdown with a newer visit, even for one poll.
      const matches = (queueData.patient_id == null || queueData.patient_id === patientData.id)
        && (queueData.status == null || queueData.status === patientData.status)
        && (queueData.your_token == null || queueData.your_token === patientData.token_number)
        && (queueData.department == null || queueData.department === patientData.department);
      // Only use room directions from the authenticated, matching live ticket.
      const roomCode = matches && queueData.patient_id === patientData.id && queueData.status === patientData.status
        && queueData.your_token === patientData.token_number && typeof queueData.room_code === "string" ? queueData.room_code : null;
      setQueueStatus(matches ? { ...queueData, room_code: roomCode, receivedAt: performance.now() } : null);
      setFailure(null);
      setNotFound(false);
      setLastUpdated(new Date());
    } catch (err) {
      const mapped = classifyFailure(err, "queue.errorLoad");
      if (!mapped || controller.signal.aborted) return;

      // Keep a loaded token visible through a transient poll failure; only
      // surface the full error page when nothing has loaded yet.
      if (hasLoadedRef.current) setStale(true);
      else setFailure(mapped);
    } finally {
      // A same-route id change (or unmount) aborts this request and either
      // replaces abortRef with the new id's controller or nulls it. Only the
      // request that still owns abortRef may clear the shared guards: a stale
      // finally otherwise flips `inFlight` back to false and hides the
      // spinner while the new id's fetch is still running (duplicate poll,
      // error-card flash before the first byte arrives).
      if (abortRef.current === controller) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, [patientId, patientSession, isValidId, t, router]);

  // Retry re-runs the same request; the card stays up until it resolves so a
  // second failure replaces it instead of stacking.
  const retryLoad = useCallback(() => {
    if (inFlight.current) return;
    setFailure(null);
    setNotFound(false);
    setLoading(true);
    void fetchQueueData();
  }, [fetchQueueData]);

  // Initial load + polling that pauses while the tab is hidden.
  useEffect(() => {
    if (!isValidId) {
      // A non-numeric id (e.g. the static /queue/active placeholder) is never
      // a token. Wait for the client session read, then either send a signed-in
      // patient to their own active token (or registration) or show the login
      // call to action. Numeric ids keep the fetch/404 behaviour above.
      // The browser pathname only resolves after hydration; until it does, a
      // numeric deep link (served from the prebuilt "active" HTML) must keep
      // the loading state rather than flash the missing-token card.
      if (!hydrated || browserPathname === null) {
        setLoading(true);
        return;
      }
      if (patientSession) {
        let cancelled = false;
        setLoading(true);
        void patientLandingRoute(patientSession.phone).then((route) => {
          if (!cancelled) router.replace(route);
        });
        return () => {
          cancelled = true;
        };
      }
      setLoading(false);
      setMissingToken(true);
      return;
    }
    fetchQueueData();

    let interval: ReturnType<typeof setInterval> | null = null;
    let stream: AbortController | undefined;

    const poll = () => {
      if (terminalRef.current) {
        stop();
        return;
      }
      fetchQueueData();
    };

    const start = () => {
      if (interval === null) {
        interval = setInterval(poll, REFRESH_INTERVAL_MS);
        if (patientSession && !document.hidden) {
          stream = new AbortController();
          void watchTicket(patientId, patientSession.token, stream.signal, poll).catch(() => {
            // Old API, offline or blocked streaming: the existing poll still runs.
          });
        }
      }
    };

    const stop = () => {
      if (interval !== null) {
        stream?.abort();
        clearInterval(interval);
        interval = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else if (!terminalRef.current) {
        fetchQueueData();
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    // Transfer alerts can arrive late. Reload instead of navigating to the event's old target.
    const moved = (event: Event) => {
      if (!document.hidden && (event as CustomEvent).detail?.visit === Number(patientId)) poll();
    };
    window.addEventListener("ql:room-moved", moved);
    window.addEventListener("online", onVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("ql:room-moved", moved);
      window.removeEventListener("online", onVisibilityChange);
      abortRef.current?.abort();
      abortRef.current = null;
      // The aborted request's own finally now sees a different (or null)
      // abortRef and skips the shared guards, so clear them here.
      inFlight.current = false;
    };
  }, [fetchQueueData, isValidId, hydrated, browserPathname, patientSession, patientId, router]);

  const handleCancelVisit = async () => {
    if (!patient || stale || !activeToday(patient)) return;

    setCancelling(true);
    setActionError("");
    focusLeaveAfterFailRef.current = false;

    try {
      const response = await patientFetch(`/patients/${patient.id}/cancel`, {
        method: "PUT",
      });
      if (!response.ok) {
        throw new Error(cancelErrorMessage(response.status, t));
      }

      // Drop any poll that was already in flight (its response predates the
      // cancel) so the terminal state shows immediately instead of after the
      // next 5 s tick, then fetch a fresh snapshot.
      abortRef.current?.abort();
      abortRef.current = null;
      inFlight.current = false;
      focusCancelledRef.current = true;
      await fetchQueueData();
    } catch (err) {
      focusCancelledRef.current = false;
      focusLeaveAfterFailRef.current = true;
      setActionError(
        isNetworkError(err)
          ? t("login.errorUnreachable")
          : isTimeoutError(err)
            ? t("common.errorTimeout")
            : err instanceof Error && err.message
              ? err.message
              : t("queue.cancelFailed")
      );
    } finally {
      setCancelling(false);
      setConfirmingLeave(false);
    }
  };

  useEffect(() => {
    if (!confirmingLeave) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissLeaveConfirm();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmingLeave, dismissLeaveConfirm]);

  if (loading || (patient && (patient.id !== Number(patientId) || patient.phone !== patientSession?.phone))) {
    // Skeleton mirrors the loaded layout (header, token card, summary grid) so
    // the page does not jump when data arrives.
    return (
      <>
        <SkipLink />
        <main id="main" className="min-h-screen bg-canvas px-6 py-10" aria-busy="true">
          <div role="status" aria-live="polite" className="mx-auto max-w-5xl">
            <h1 className="sr-only">{t("queue.title")}</h1>
            <span className="sr-only">{t("queue.loading")}</span>
            <div className="mb-8 space-y-3">
              <div className="h-4 w-24 animate-pulse motion-reduce:animate-none rounded bg-slate-200" />
              <div className="h-9 w-52 animate-pulse motion-reduce:animate-none rounded bg-slate-200" />
              <div className="h-4 w-64 animate-pulse motion-reduce:animate-none rounded bg-slate-200" />
            </div>
            <div className="overflow-hidden rounded-[28px] border border-border bg-surface shadow-xl shadow-slate-200/50">
              <div className="h-44 animate-pulse motion-reduce:animate-none bg-blue-200/70" />
              <div className="grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-24 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
                ))}
              </div>
              <div className="grid gap-4 border-t border-slate-100 p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-28 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
                ))}
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (failure || notFound || missingToken || !patient) {
    const failureCopy = failure ? failureText(failure, t) : null;
    const title = failureCopy?.title ?? t("queue.errorUnavailable");
    const body = failureCopy?.body ?? t("queue.errorPatientMissing");
    // A missing/invalid token has nothing to retry; a real request failure can
    // be retried only while we still have a valid numeric token id.
    const canRetry = failure !== null && isValidId;
    return (
      <>
        <SkipLink />
        <main id="main" className="flex min-h-screen items-center justify-center bg-canvas px-6">
        <div
          className="rounded-2xl border border-rose-200 bg-surface p-8 text-center shadow-lg"
          role={failure ? "alert" : "status"}
          aria-live="polite"
        >
          <div className="mb-3 text-4xl">⚠️</div>

          <h1 className="text-xl font-bold text-ink">
            {title}
          </h1>

          <p className="mt-2 text-sm text-ink-subtle">
            {body}
          </p>

          {missingToken || !isValidId ? (
            <>
              <p className="mt-2 text-sm text-ink-subtle">
                {t("login.patientHint")}
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <Link
                  href="/verify"
                  className="rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("login.patientCta")}
                </Link>
                <button
                  type="button"
                  onClick={() => router.push("/")}
                  className="rounded-xl border border-border bg-surface px-5 py-3 text-sm font-bold text-slate-700 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("common.backHome")}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
                {canRetry && (
                  <button
                    type="button"
                    onClick={retryLoad}
                    className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("common.retry")}
                  </button>
                )}
                <Link
                  href="/check-token"
                  className="rounded-xl border border-border bg-surface px-5 py-3 text-center text-sm font-bold text-slate-700 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("common.checkToken")}
                </Link>
                <button
                  type="button"
                  onClick={() => router.push("/")}
                  className="rounded-xl border border-border bg-surface px-5 py-3 text-sm font-bold text-slate-700 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("common.backHome")}
                </button>
              </div>
            </>
          )}
        </div>
        </main>
      </>
    );
  }

  const departmentKey = DEPARTMENT_KEYS[patient.department];
  const department = departmentKey
    ? t(departmentKey)
    : patient.department
      ? patient.department.charAt(0).toUpperCase() +
        patient.department.slice(1)
      : "—";

  const priorityKey = PRIORITY_KEYS[patient.priority || "regular"];
  const priority = priorityKey ? t(priorityKey) : patient.priority;

  const statusKey = VISIT_STATUS_KEYS[patient.status];
  const family = familyCopy[locale];
  const clinicalPending = patient.visit_step === "clinical_pending" && patient.status === "awaiting_assignment";
  const testing = clinicalPending || (patient.visit_step === "care_pending" && patient.status === "awaiting_assignment");
  const room = testing && queueStatus?.care_target && roomById(queueStatus.care_target);
  const statusLabel = patient.status === "waiting" && queueStatus && !queueStatus.room_code ? t("status.awaitingRoom") : clinicalPending ? {
    vi: "Chờ xét nghiệm", en: "Waiting for tests", es: "En espera de pruebas",
    fr: "En attente d’examens", hi: "जाँच की प्रतीक्षा है", zh: "等待检验",
  }[locale] : testing ? t("journey.title") : statusKey ? t(statusKey) : patient.status;
  const movement = patient.status === "waiting" && (patient.visit_step === "returned" || patient.visit_step === "referred")
    ? (patient.visit_step === "returned" ? family[6] : family[7]) + " · " + department : "";

  const isTerminal = terminalStatuses.has(patient.status);
  // Online tickets are already waiting in the department before placement.
  // Do not mistake department position for permission to enter a room.
  const awaitingRoom = !testing && (patient.status === "awaiting_assignment" ||
    (patient.status === "waiting" && !!queueStatus && !queueStatus.room_code));
  const receptionVisit = awaitingRoom || patient.intake_key != null || patient.visit_step != null;

  const showDirection = !stale && activeToday(patient) && !testing && !isTerminal &&
    (awaitingRoom || ((receptionVisit || queueStatus?.room_code) && ["waiting", "called", "consulting"].includes(patient.status)));
  const canLeaveQueue =
    !stale && activeToday(patient) && (patient.status === "waiting" || patient.status === "called");

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-canvas px-4 py-4 sm:px-6 sm:py-8">
      {/* Printable token slip: only rendered when printing */}
      <div className="hidden print:block text-ink">
        <p className="text-xs font-bold uppercase tracking-[0.3em]">
          {t("queue.slip.kicker")}
        </p>

        <p className="mt-3 text-4xl font-black">
          Token #{patient.token_number}
        </p>
        {receptionVisit && <p>{t("journey.visitIdLabel")}: {patient.id}</p>}

        <p className="mt-1 text-sm font-semibold">
          {t("queue.departmentSuffix", { department })}
        </p>

        <div className="mt-6 space-y-1 border-y border-border-strong py-4 text-sm">
          <p>
            <span className="font-semibold">{t("queue.slip.patient")}:</span>{" "}
            {patient.name}
          </p>
          <p>
            <span className="font-semibold">{t("queue.slip.age")}:</span>{" "}
            {patient.age}
          </p>
          {process.env.NEXT_PUBLIC_EMAIL_ONLY !== "true" && <p>
            <span className="font-semibold">{t("queue.slip.mobile")}:</span>{" "}
            {displayPhone(patient.phone, true)}
          </p>}
          <p>
            <span className="font-semibold">{t("queue.slip.priority")}:</span>{" "}
            {priority}
          </p>
          <p>
            <span className="font-semibold">{t("queue.slip.printed")}:</span>{" "}
            {formatDateTime(new Date())}
          </p>
        </div>

        <p className="mt-4 text-xs">{stale || !activeToday(patient) || patient.status !== "waiting" ? statusLabel : t("queue.slip.note")}</p>
      </div>

      <div className="mx-auto max-w-5xl print:hidden">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => router.push("/")}
            className="inline-flex min-h-6 items-center text-left text-sm font-semibold text-ink-subtle transition hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {t("common.backHome")}
          </button>

          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <button
              onClick={() => router.push("/check-token")}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-600 transition hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("common.checkToken")}
            </button>
          </div>
        </div>

        {patient.status === "completed" && <MyAftercare patientId={patient.id} />}
        <FamilyVisits key={patient.id} current={patient.id} />
        <div className="mb-4">

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {t("queue.title")} · <span className="break-words">{patient.name}</span>
          </h1>

          {!stale && !awaitingRoom && activeToday(patient) && patient.status === "waiting" && <p className="mt-3 text-ink-subtle">{t("queue.subtitle")}</p>}
        </div>

        <div className="overflow-hidden rounded-[28px] border border-border bg-surface shadow-sm">
          <div className="ticket-band px-4 py-5 text-center sm:px-10">
            <p className="text-sm font-semibold uppercase tracking-widest">
              {t("queue.yourToken")}
            </p>

            <h2 className="mt-1 text-5xl sm:text-6xl font-black tabular-nums tracking-tight [overflow-wrap:anywhere]">
              #{patient.token_number}
            </h2>

            <p className="mt-2">
              {t("queue.departmentSuffix", { department })}
            </p>
          </div>
          {showDirection && <TicketDirection patient={patient} code={queueStatus?.room_code} movement={movement} />}
          {!stale && !awaitingRoom && activeToday(patient) && patient.status === "waiting" && (
            <div className="grid grid-cols-2 gap-2 p-3 sm:gap-3 sm:p-5">
              <QueueWait snapshot={queueStatus} />
              <div className="min-w-0 rounded-2xl border border-info-border bg-info-surface p-3 text-info [overflow-wrap:anywhere] sm:p-5">
                <p className="text-xs font-bold">{t("queue.patientsAhead")}</p>
                <p className={`mt-2 font-black tabular-nums ${queueStatus?.patients_ahead == null ? "text-base" : "text-2xl sm:text-3xl"}`} aria-live="off">
                  {queueStatus?.patients_ahead ?? t("live.noEstimate")}
                </p>
              </div>
            </div>
          )}
          {!stale && activeToday(patient) && !isTerminal && <TicketQR id={patient.id} />}
          {!stale && activeToday(patient) && testing && (
            <div role="status" className="grid gap-2 bg-success-surface px-5 py-4 text-ink">
              {room ? <><strong>{family[4]} {room.code}</strong><CarePreview remaining={queueStatus?.care_remaining}/>
                <Link prefetch={false} href={`/clinic-2d?room=${room.id}&visit=${patient.id}`} className="inline-flex min-h-11 items-center font-bold underline">{t("clinic.mapLink")} · {room.code}</Link></> : statusLabel}
            </div>
          )}
          {!showDirection && !stale && !isTerminal && !testing && (
            <p role={activeToday(patient) && patient.status === "called" ? "alert" : "status"}
              className="bg-info-surface px-6 py-4 font-semibold text-ink">
              {movement && activeToday(patient) && <strong className="block">{movement}</strong>}
              {visitGuidance(locale, patient)}
            </p>
          )}

          {(
            <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border px-6 py-2 text-sm">
              <span>{t("journey.visitIdLabel")}: <strong>{patient.id}</strong></span>
              <Link href={`/journey?visit=${patient.id}`} className="inline-flex min-h-11 items-center font-semibold text-blue-700 underline">
                {t("journey.title")}
              </Link>
            </div>
          )}

          {stale && lastUpdated && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 px-6 py-3 text-sm text-ink">
              <p>{t("state.staleBody", { time: formatClock(lastUpdated) })}</p>
              <button type="button" className="min-h-11 font-bold underline" onClick={() => void fetchQueueData()}>
                {t("state.retryRefresh")}
              </button>
            </div>
          )}
          <div className="flex flex-col gap-3 border-b border-slate-100 bg-canvas px-6 py-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-blue-200 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Printer className="mr-2 inline" size={17} aria-hidden />{t("common.print").replace(/^🖨️?\s*/u, "")}
            </button>

            {canLeaveQueue && !confirmingLeave && (
              <button
                ref={leaveTriggerRef}
                type="button"
                onClick={() => setConfirmingLeave(true)}
                className="min-h-11 rounded-xl border border-rose-200 bg-surface px-4 py-2.5 text-sm font-bold text-rose-600 shadow-sm transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("queue.leave")}
              </button>
            )}

            {canLeaveQueue && confirmingLeave && (
              <div
                role="group"
                className="flex min-w-0 flex-wrap items-center justify-end gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2"
              >
                <span className="text-xs font-semibold text-rose-700">
                  {patient.name} · {department} #{patient.token_number} · {t("queue.cancelQuestion")}
                </span>

                <button
                  type="button"
                  onClick={handleCancelVisit}
                  disabled={cancelling}
                  className="min-h-11 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 active:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelling ? t("queue.cancelling") : t("queue.yesLeave")}
                </button>

                <button
                  ref={keepWaitingRef}
                  type="button"
                  onClick={dismissLeaveConfirm}
                  disabled={cancelling}
                  className="min-h-11 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("queue.keepWaiting")}
                </button>
              </div>
            )}
          </div>

          {actionError && (
            <div
              className="border-b border-rose-100 bg-rose-50 px-6 py-3 text-sm font-semibold text-rose-700"
              role="alert"
            >
              {actionError}
            </div>
          )}

          {/* PATIENT SUMMARY */}
          <div className="grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
            <div className="rounded-2xl bg-canvas p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("queue.patient")}
              </p>

              <p className="mt-2 break-words text-lg font-bold text-ink">
                {patient.name}
              </p>
            </div>

            <div className="rounded-2xl bg-canvas p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("queue.status")}
              </p>

              <div className="mt-2 flex items-center gap-2">
                <span className={`size-2.5 shrink-0 rounded-full ${!activeToday(patient) || stale ? "bg-slate-500" : "bg-emerald-600"}`} />

                <p className="font-bold text-ink">{statusLabel}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-canvas p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t("queue.priority")}
              </p>

              <p className="mt-2 font-bold text-ink">{priority}</p>
            </div>
          </div>

          {/* LIVE QUEUE */}
          <div className="border-t border-slate-100 p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="mt-1 text-2xl font-bold text-ink">
                  {!activeToday(patient) || stale || awaitingRoom || patient.status !== "waiting" ? t("queue.status") : t("queue.positionTitle")}
                </h3>
              </div>

              {activeToday(patient) && !stale && (
                <div className="flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />

                  <span className="text-xs font-bold text-emerald-600">
                    {t("queue.live")}
                  </span>
                </div>
              )}
            </div>

            {/* One polite status: fires only when token/status really changes. */}
            <p role="status" className="sr-only">
              {!stale && isTerminal ? `${announcement}. ${visitGuidance(locale, patient)}` : null}
            </p>


            {!stale && !awaitingRoom && activeToday(patient) && patient.status === "waiting" && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-canvas p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {t("queue.currentlyServing")}
                  </p>

                  <p
                    className="mt-2 text-3xl font-black text-ink"
                    aria-live="off"
                  >
                    {queueStatus?.current_token != null
                      ? `#${queueStatus.current_token}`
                      : t("card.noneActive")}
                  </p>
                </div>

                <div className="rounded-2xl bg-canvas p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {t("queue.yourPosition")}
                  </p>

                  <p
                    className="mt-2 text-3xl font-black text-ink"
                    aria-live="off"
                  >
                    {queueStatus?.queue_position
                      ? `#${queueStatus.queue_position}`
                      : t("live.noEstimate")}
                  </p>
                </div>


              </div>
            )}

            {isTerminal && (
              <div
                ref={terminalNoticeRef}
                tabIndex={-1}
                className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <p className="text-sm font-semibold text-warning">
                  {patient.status === "completed"
                    ? t("queue.completedTitle")
                    : patient.status === "cancelled"
                      ? t("queue.cancelledTitle")
                      : patient.status === "absent" ? t("status.absent") : t("queue.skippedTitle")}
                </p>

                <p className="mt-1 text-sm leading-6 text-amber-700">
                  {visitGuidance(locale, patient)}
                </p>

                <Link
                  href="/verify"
                  className="mt-3 inline-block rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-800 active:bg-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("queue.newToken")}
                </Link>
              </div>
            )}

            {activeToday(patient) && !stale && (
              <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-blue-600">
                      {t("queue.liveMessage")}
                    </p>

                    <p className="mt-1 text-sm leading-6 text-ink-muted">
                      {t("queue.autoRefresh")}
                    </p>
                  </div>

                  {lastUpdated && (
                    <p
                      className="text-xs font-semibold text-ink-muted"
                      aria-live="off"
                    >
                      {t("queue.updated", { time: formatClock(lastUpdated) })}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* REGISTRATION DETAILS */}
          <div className="border-t border-slate-100 p-6 sm:p-8">
            <h3 className="text-lg font-bold text-ink">
              {t("queue.registrationDetails")}
            </h3>

            <div className="mt-5 space-y-4">
              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm font-semibold text-ink-muted">
                  {t("register.departmentLabel")}
                </span>
                <span className="min-w-0 break-words text-right text-sm font-bold text-ink">
                  {department}
                </span>
              </div>

              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm font-semibold text-ink-muted">
                  {t("queue.age")}
                </span>
                <span className="text-sm font-bold text-ink">
                  {patient.age}
                </span>
              </div>

              {process.env.NEXT_PUBLIC_EMAIL_ONLY !== "true" && <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm font-semibold text-ink-muted">
                  {t("queue.phone")}
                </span>
                <span className="text-sm font-bold text-ink">
                  {displayPhone(patient.phone, true)}
                </span>
              </div>}

              <div className="flex justify-between">
                <span className="text-sm font-semibold text-ink-muted">
                  {t("queue.priority")}
                </span>
                <span className="text-sm font-bold text-ink">
                  {priority}
                </span>
              </div>
            </div>
          </div>
        </div>

        {process.env.NEXT_PUBLIC_EMAIL_ONLY !== "true" && patientSession?.phone === patient.phone && <EmailVerification key={patient.id} />}
        <div className="mt-5 text-center text-xs font-medium text-ink-subtle">
          {t("queue.security")}
        </div>
      </div>
    </main>
    </>
  );
}

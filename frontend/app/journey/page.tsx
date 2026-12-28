"use client";

/**
 * Patient journey lookup (UC07, thin): shows the current room, room history
 * and milestone events for one reception visit via GET /rooms/visits/{id}/journey.
 * Accepts ?visit=<id> or a manual visit id entry. Access is enforced by the
 * API (patient OTP session or staff): another phone gets 403.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import { VISIT_STATUS_KEYS, useI18n } from "@/lib/i18n";
import { useHydrated, usePatientSession, usePortalSession } from "@/lib/auth";
import {
  classifyFailure,
  failureText,
  httpStatusOf,
  type FailureState,
} from "@/lib/fetch-state";
import { formatClock, formatDateTime } from "@/lib/format";
import { getJourney, type VisitJourney } from "@/lib/rooms";

function parseVisitId(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function visitIdFromLocation(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("visit");
  return raw ? parseVisitId(raw) : null;
}

export default function JourneyPage() {
  const router = useRouter();
  const { t } = useI18n();
  const hydrated = useHydrated();
  const patientSession = usePatientSession();
  const portalSession = usePortalSession();

  const [visitInput, setVisitInput] = useState("");
  const [visitId, setVisitId] = useState<number | null>(null);
  const [journey, setJourney] = useState<VisitJourney | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const inFlight = useRef<{ id: number; seq: number } | null>(null);
  const refreshSeq = useRef(0);

  useEffect(() => {
    const fromUrl = visitIdFromLocation();
    if (fromUrl !== null) {
      setVisitId(fromUrl);
      setVisitInput(String(fromUrl));
    }
  }, []);

  const refresh = useCallback(async (targetId: number) => {
    const pending = inFlight.current;
    if (pending && pending.id === targetId) return;
    const seq = ++refreshSeq.current;
    inFlight.current = { id: targetId, seq };
    setLoading(true);
    try {
      const data = await getJourney(targetId);
      // Ignore responses that arrive after the lookup changed or unmounted.
      if (seq !== refreshSeq.current) return;
      setJourney(data);
      setFailure(null);
      setLastRefreshed(new Date());
    } catch (err) {
      if (seq !== refreshSeq.current) return;
      setJourney(null);
      const status = httpStatusOf(err);
      if (status === 404) {
        setFailure({
          kind: "error",
          titleKey: "state.errorTitle",
          bodyKey: "journey.errorNotFound",
          status,
        });
      } else if (status === 403) {
        setFailure({
          kind: "error",
          titleKey: "state.errorTitle",
          bodyKey: "journey.errorForbidden",
          status,
        });
      } else {
        const mapped = classifyFailure(err, "journey.errorLoad");
        if (mapped) setFailure(mapped);
      }
    } finally {
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || visitId === null) return;
    void refresh(visitId);
    const timer = setInterval(() => void refresh(visitId), 8000);
    const onVisibility = () => {
      if (!document.hidden) void refresh(visitId);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      refreshSeq.current += 1;
      if (inFlight.current?.id === visitId) inFlight.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, visitId, refresh]);

  function handleLookup(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseVisitId(visitInput);
    if (parsed === null) {
      setInputError(t("journey.errorVisitId"));
      return;
    }
    setInputError(null);
    setFailure(null);
    setJourney(null);
    setLastRefreshed(null);
    if (parsed === visitId) {
      void refresh(parsed);
    } else {
      setVisitId(parsed);
    }
    router.replace(`/journey?visit=${parsed}`, { scroll: false });
  }

  const signedInAs = patientSession
    ? `patient ${patientSession.phone}`
    : portalSession
      ? `${portalSession.role} ${portalSession.name}`
      : null;
  const visitStatusKey = journey ? VISIT_STATUS_KEYS[journey.visit.status] : undefined;
  const visitStatusLabel = journey
    ? visitStatusKey
      ? t(visitStatusKey)
      : journey.visit.status
    : "";
  // A finished/cancelled visit has no "current room" by design; saying
  // "no room assigned yet" there would be false. Only show that badge while
  // the visit is still active.
  const visitIsTerminal =
    journey?.visit.status === "completed" || journey?.visit.status === "cancelled";

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen scroll-mt-24 bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-6 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("journey.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("journey.title")}</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-4 text-xs font-semibold text-ink-subtle">
            {signedInAs && <span className="hidden min-w-0 [overflow-wrap:anywhere] sm:inline">{t("journey.signedIn", { who: signedInAs })}</span>}
            <Link href="/reception/twin" className="inline-flex min-h-6 items-center hover:text-blue-600">
              {t("rooms.navTwin")}
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-8 space-y-6" aria-busy={loading}>
        <form
          onSubmit={handleLookup}
          className="rounded-3xl border border-border bg-surface p-6 shadow-sm"
        >
          <label htmlFor="journey-visit" className="text-xs font-bold text-slate-700">
            {t("journey.visitIdLabel")}
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="journey-visit"
              inputMode="numeric"
              aria-describedby="journey-visit-hint"
              value={visitInput}
              onChange={(e) => {
                setVisitInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder={t("journey.visitIdPlaceholder")}
              className="min-h-11 w-40 rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? t("common.loadingEllipsis") : t("journey.showJourney")}
            </button>
          </div>
          <p id="journey-visit-hint" className="mt-2 text-[11px] text-ink-subtle">
            {t("journey.otpHint")}
          </p>
        </form>

        {inputError && (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{inputError}</span>
          </div>
        )}

        {failure && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          >
            <p className="font-bold">{failureText(failure, t).title}</p>
            <p className="mt-1 text-xs text-rose-700">
              {failureText(failure, t).body}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {visitId !== null && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setFailure(null);
                    void refresh(visitId);
                  }}
                  className="min-h-11 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
                >
                  {loading ? t("common.retrying") : t("common.retry")}
                </button>
              )}
              <Link
                href="/check-token"
                className="inline-flex min-h-11 items-center rounded-xl border border-rose-300 bg-surface px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("nav.checkToken")}
              </Link>
            </div>
          </div>
        )}

        {loading && !journey && !failure && visitId !== null && (
          <div role="status" aria-live="polite" aria-busy="true" className="space-y-6">
            <span className="sr-only">{t("common.loadingEllipsis")}</span>
            <div className="min-h-[168px] animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface p-6 shadow-sm" />
            <div className="grid gap-6 md:grid-cols-2">
              <div className="min-h-[180px] animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface p-6 shadow-sm" />
              <div className="min-h-[180px] animate-pulse motion-reduce:animate-none rounded-3xl border border-border bg-surface p-6 shadow-sm" />
            </div>
          </div>
        )}

        {visitId === null && !inputError && !failure && (
          <p className="py-10 text-center text-xs text-ink-subtle">
            {t("journey.emptyPrompt")}
          </p>
        )}

        {journey && (
          <>
            <section className="min-w-0 rounded-3xl border-2 border-blue-600/20 bg-surface p-6 shadow-xl shadow-blue-500/5">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  {journey.current_room_code ? (
                    <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                      {t("journey.atRoom", { code: journey.current_room_code })}
                    </p>
                  ) : visitIsTerminal ? null : (
                    <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                      {t("journey.noRoom")}
                    </p>
                  )}
                  <h2 className="mt-1 min-w-0 text-2xl font-black text-slate-950 [overflow-wrap:anywhere]">
                    {t("journey.tokenHeader", { token: journey.visit.token_number, name: journey.visit.name })}
                  </h2>
                  <p className="mt-1 min-w-0 text-xs font-semibold text-ink-subtle [overflow-wrap:anywhere]">
                    {t("journey.statusLine", {
                      status: visitStatusLabel,
                      time: formatDateTime(journey.visit.created_at) || "—",
                    })}
                    {lastRefreshed ? ` ${t("journey.refreshed", { time: formatClock(lastRefreshed) })}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-black uppercase text-info">
                  {visitStatusLabel}
                </span>
              </div>
              <p className="mt-4 min-w-0 rounded-2xl bg-blue-50/80 p-4 text-sm font-semibold text-blue-900 [overflow-wrap:anywhere]" aria-live="polite">
                {journey.next_step}
              </p>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="min-w-0 rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">{t("journey.roomHistory")}</h3>
                {journey.assignments.length === 0 ? (
                  visitIsTerminal ? null : (
                  <p className="mt-3 text-xs text-ink-subtle">{t("journey.roomHistoryEmpty")}</p>
                  )
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.assignments.map((row, index) => (
                      <li key={`${row.room_code ?? "room"}-${row.assigned_at ?? ""}-${index}`} className="min-w-0 rounded-2xl border border-slate-100 bg-canvas/70 p-3 text-xs [overflow-wrap:anywhere]">
                        <p className="min-w-0 font-black text-ink [overflow-wrap:anywhere]">
                          {row.room_code ?? "—"} {row.room_name ? `· ${row.room_name}` : ""}
                        </p>
                        <p className="mt-1 min-w-0 text-ink-subtle [overflow-wrap:anywhere]">
                          {row.status}
                          {row.reason ? ` · ${row.reason}` : ""}{" "}
                          {t("journey.from", { time: formatDateTime(row.assigned_at) || "—" })}
                          {row.closed_at ? ` ${t("journey.until", { time: formatDateTime(row.closed_at) })}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="min-w-0 rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">{t("journey.milestones")}</h3>
                {journey.events.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-subtle">{t("journey.milestonesEmpty")}</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.events.map((event, index) => (
                      <li key={`${event.type}-${event.at ?? ""}-${index}`} className="flex min-w-0 items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 font-bold capitalize text-slate-800 [overflow-wrap:anywhere]">
                          {event.type}
                          {event.room_code ? ` · ${event.room_code}` : ""}
                        </span>
                        <span className="shrink-0 text-ink-subtle">{formatClock(event.at) || "—"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
      </main>
    </>
  );
}

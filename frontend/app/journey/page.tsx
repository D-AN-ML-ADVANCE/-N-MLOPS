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
import { formatClock, formatDateTime } from "@/lib/format";
import { getJourney, type VisitJourney } from "@/lib/rooms";

function visitIdFromLocation(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("visit");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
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
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    const fromUrl = visitIdFromLocation();
    if (fromUrl !== null) {
      setVisitId(fromUrl);
      setVisitInput(String(fromUrl));
    }
  }, []);

  const refresh = useCallback(async () => {
    if (visitId === null || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      const data = await getJourney(visitId);
      setJourney(data);
      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      setJourney(null);
      setError(err instanceof Error ? err.message : t("journey.errorLoad"));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [visitId, t]);

  useEffect(() => {
    if (!hydrated || visitId === null) return;
    void refresh();
    const timer = setInterval(() => void refresh(), 8000);
    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated, visitId, refresh]);

  function handleLookup(event: React.FormEvent) {
    event.preventDefault();
    const parsed = Number(visitInput);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError(t("journey.errorVisitId"));
      return;
    }
    setError(null);
    setJourney(null);
    setVisitId(parsed);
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

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              {t("journey.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("journey.title")}</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle">
            {signedInAs && <span className="hidden sm:inline">{t("journey.signedIn", { who: signedInAs })}</span>}
            <Link href="/reception/twin" className="hover:text-blue-600">
              {t("rooms.navTwin")}
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-8 space-y-6">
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
              value={visitInput}
              onChange={(e) => setVisitInput(e.target.value)}
              placeholder={t("journey.visitIdPlaceholder")}
              className="w-40 rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? t("common.loadingEllipsis") : t("journey.showJourney")}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-ink-subtle">
            {t("journey.otpHint")}
          </p>
        </form>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
          >
            {error}
          </p>
        )}

        {visitId === null && !error && (
          <p className="py-10 text-center text-xs text-ink-subtle">
            {t("journey.emptyPrompt")}
          </p>
        )}

        {journey && (
          <>
            <section className="rounded-3xl border-2 border-blue-600/20 bg-surface p-6 shadow-xl shadow-blue-500/5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
                    {journey.current_room_code
                      ? t("journey.atRoom", { code: journey.current_room_code })
                      : t("journey.noRoom")}
                  </p>
                  <h2 className="mt-1 text-2xl font-black text-slate-950">
                    {t("journey.tokenHeader", { token: journey.visit.token_number, name: journey.visit.name })}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-ink-subtle">
                    {t("journey.statusLine", {
                      status: visitStatusLabel,
                      time: formatDateTime(journey.visit.created_at) || "—",
                    })}
                    {lastRefreshed ? ` ${t("journey.refreshed", { time: formatClock(lastRefreshed) })}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-black uppercase text-info">
                  {visitStatusLabel}
                </span>
              </div>
              <p className="mt-4 rounded-2xl bg-blue-50/80 p-4 text-sm font-semibold text-blue-900" aria-live="polite">
                {journey.next_step}
              </p>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">{t("journey.roomHistory")}</h3>
                {journey.assignments.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-subtle">{t("journey.roomHistoryEmpty")}</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.assignments.map((row, index) => (
                      <li key={index} className="rounded-2xl border border-slate-100 bg-canvas/70 p-3 text-xs">
                        <p className="font-black text-ink">
                          {row.room_code ?? "—"} {row.room_name ? `· ${row.room_name}` : ""}
                        </p>
                        <p className="mt-1 text-ink-subtle">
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

              <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">{t("journey.milestones")}</h3>
                {journey.events.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-subtle">{t("journey.milestonesEmpty")}</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.events.map((event, index) => (
                      <li key={index} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold capitalize text-slate-800">
                          {event.type}
                          {event.room_code ? ` · ${event.room_code}` : ""}
                        </span>
                        <span className="text-ink-subtle">{formatClock(event.at) || "—"}</span>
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

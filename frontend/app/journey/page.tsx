"use client";

import CarePreview from '@/components/CarePreview';
import { useSnapshotExpiry } from "./useSnapshotExpiry";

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
import { familyCopy } from "@/components/FamilyVisits";
import { DEPARTMENT_KEYS, VISIT_STATUS_KEYS, patientEmailOnly, useI18n } from "@/lib/i18n";
import { useHydrated, usePatientSession, usePortalSession } from "@/lib/auth";
import {
  classifyFailure,
  failureText,
  httpStatusOf,
  type FailureState,
} from "@/lib/fetch-state";
import { formatClock, formatDateTime } from "@/lib/format";
import { activeToday, visitGuidance } from "./visit-guidance";
import { getJourney, type VisitJourney } from "@/lib/rooms";

const emailJourney = {
  vi: ["Nhập mã lượt khám trên phiếu, không phải số thứ tự. Xác minh bằng email đã dùng khi đăng ký.", "Đăng nhập bằng email đã dùng cho lượt khám này để xem thông tin."],
  en: ["Enter the visit ID on your slip, not the token number. Verify the email address used at registration.", "Sign in with the email address used for this visit to see it."],
  es: ["Introduzca el ID de visita del comprobante, no el número de turno. Verifique el correo electrónico usado al registrarse.", "Para ver la visita, inicie sesión con el correo electrónico usado para esta visita."],
  fr: ["Saisissez l’identifiant de visite figurant sur votre reçu, pas le numéro de ticket. Vérifiez l’adresse e-mail utilisée à l’inscription.", "Pour consulter cette visite, connectez-vous avec l’adresse e-mail utilisée pour cette visite."],
  hi: ["पर्ची पर दी गई विज़िट आईडी दर्ज करें, टोकन नंबर नहीं। पंजीकरण के समय इस्तेमाल किए गए ईमेल पते की पुष्टि करें।", "इस विज़िट को देखने के लिए उसी ईमेल पते से साइन इन करें जिसका उपयोग इस विज़िट के लिए किया था।"],
  zh: ["请输入凭条上的就诊编号，而不是排队号。请验证挂号时使用的邮箱地址。", "请使用本次挂号时使用的邮箱地址登录以查看就诊信息。"],
};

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
  const { t, locale } = useI18n();
  const hydrated = useHydrated();
  const patientSession = usePatientSession();
  const portalSession = usePortalSession();

  const [visitInput, setVisitInput] = useState("");
  const [visitId, setVisitId] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<{
    journey: VisitJourney;
    time: Date;
    patient: typeof patientSession;
    portal: typeof portalSession;
  } | null>(null);
  const current = snapshot && snapshot.patient === patientSession && snapshot.portal === portalSession
    ? snapshot : null;
  const journey = current?.journey;
  const lastRefreshed = current?.time;
  const [loading, setLoading] = useState(false);
  const [requestFailure, setFailure] = useState<FailureState | null>(null);
  const expired = useSnapshotExpiry(lastRefreshed);
  const failure = requestFailure ?? expired;
  const [inputError, setInputError] = useState<string | null>(null);
  const inFlight = useRef<{ id: number; seq: number } | null>(null);
  const refreshSeq = useRef(0);

  useEffect(() => {
    const fromUrl = visitIdFromLocation();
    if (fromUrl !== null) {
      setVisitId(fromUrl);
      setVisitInput(String(fromUrl));
    }
  }, []);

  const refresh = useCallback(async (targetId: number, background = false) => {
    const pending = inFlight.current;
    if (pending && pending.id === targetId) return;
    const seq = ++refreshSeq.current;
    inFlight.current = { id: targetId, seq };
    if (!background) setLoading(true);
    try {
      const data = await getJourney(targetId);
      // Ignore responses that arrive after the lookup changed or unmounted.
      if (seq !== refreshSeq.current) return;
      if (data.visit.id !== targetId || (patientSession && data.visit.phone !== patientSession.phone)) {
        setSnapshot(null);
        setFailure({ kind: "error", titleKey: "state.errorTitle", bodyKey: "journey.errorForbidden", status: 403 });
        return;
      }
      setSnapshot({ journey: data, time: new Date(), patient: patientSession, portal: portalSession });
      setFailure(null);
    } catch (err) {
      if (seq !== refreshSeq.current) return;
      const status = httpStatusOf(err);
      if (status !== null && status < 500 && status !== 408 && status !== 429) {
        setSnapshot(null);
      }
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
  }, [patientSession, portalSession]);

  useEffect(() => {
    if (!hydrated || visitId === null) return;
    setSnapshot(null);
    setFailure(null);
    void refresh(visitId);
    const onVisibility = () => {
      if (!document.hidden) void refresh(visitId, true);
    };
    const timer = setInterval(onVisibility, 8000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    return () => {
      refreshSeq.current += 1;
      if (inFlight.current?.id === visitId) inFlight.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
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
    if (parsed === visitId) {
      void refresh(parsed);
    } else {
      refreshSeq.current += 1;
      setSnapshot(null);
      setFailure(null);
      setVisitId(parsed);
    }
    router.replace(`/journey?visit=${parsed}`, { scroll: false });
  }

  const staffPortal = !patientSession && (portalSession?.role === "staff" || portalSession?.role === "admin")
    ? portalSession : null;
  const nav = patientSession && journey
    ? { href: `/queue/${journey.visit.id}`, label: t("queue.title") }
    : staffPortal
      ? { href: "/reception/twin", label: t("rooms.navTwin") }
      : { href: "/check-token", label: t("nav.checkToken") };
  const visitStatusKey = journey ? VISIT_STATUS_KEYS[journey.visit.status] : undefined;
  const copy = familyCopy[locale];
  const label = (code: string) => DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : code.toUpperCase();
  const target = journey?.care_target;
  const latest = journey?.handoffs?.at(-1);
  const visitStatusLabel = target ? label(target) : journey
    ? visitStatusKey
      ? t(visitStatusKey)
      : journey.visit.status
    : "";
  const visitIsTerminal = journey && ["completed", "cancelled", "absent", "skipped"].includes(journey.visit.status);
  const roomCue = !journey || target || failure || !activeToday(journey.visit) ? null
    : journey.visit.status !== "awaiting_assignment" && journey.current_room_code
      ? t("journey.atRoom", { code: journey.current_room_code })
      : journey.visit.status === "awaiting_assignment" ? t("journey.noRoom") : null;

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen scroll-mt-24 bg-canvas text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-6 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("journey.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("journey.title")}</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-4 text-xs font-semibold text-ink-subtle">
            {staffPortal && <span className="hidden min-w-0 [overflow-wrap:anywhere] sm:inline">{t("journey.signedIn", { who: `${staffPortal.role} ${staffPortal.name}` })}</span>}
            <Link href={nav.href} className="inline-flex min-h-6 items-center hover:text-blue-600">
              {nav.label}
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
            {patientEmailOnly ? emailJourney[locale][0] : t("journey.otpHint")}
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
              {journey && lastRefreshed
                ? t("state.staleBody", { time: formatClock(lastRefreshed) })
                : patientEmailOnly && failure.bodyKey === "journey.errorForbidden"
                  ? emailJourney[locale][1]
                  : failureText(failure, t).body}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {visitId !== null && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void refresh(visitId)}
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
            <section className="min-w-0 rounded-3xl border border-info-border bg-surface p-4 shadow-sm sm:p-6">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  {roomCue && (
                    <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                      {roomCue}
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
              {!failure && (
                <p className="mt-4 min-w-0 rounded-2xl bg-info-surface p-4 text-sm font-semibold text-ink [overflow-wrap:anywhere]" aria-live="polite">
                  <span className="sr-only">{visitStatusLabel}. </span>{target && activeToday(journey.visit) ? <>
                    {copy[4]} {label(target)}. <CarePreview remaining={journey.care_remaining}/>
                    <Link prefetch={false} className="mt-2 flex min-h-11 items-center font-bold underline" href={`/clinic-2d?room=${target}&visit=${journey.visit.id}`}>{t("clinic.mapLink")} · {label(target)}</Link>
                  </> : <>{latest && journey.visit.status === "waiting" && activeToday(journey.visit) && <strong className="block">{latest.returned ? copy[6] : copy[7]} · {label(latest.returned ? latest.source : latest.target)}</strong>}{visitGuidance(locale, journey.visit)}</>}
                </p>
              )}
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="min-w-0 rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">{t("journey.roomHistory")}</h3>
                {!!journey.handoffs?.length && <ol className="divide-y divide-border">
                  {journey.handoffs.map(step => <li key={step.at} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <time className="text-ink-subtle" dateTime={step.at}>{formatClock(step.at)}</time>
                    <strong>{label(step.source)} → {label(step.target)}{step.returned && ' ✓'}</strong>
                  </li>)}
                </ol>}
                {journey.assignments.length === 0 ? (
                  visitIsTerminal || journey.handoffs?.length ? null : (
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

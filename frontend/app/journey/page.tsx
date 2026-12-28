"use client";

/**
 * Patient journey lookup (UC07, thin): shows the current room, room history
 * and milestone events for one reception visit via GET /rooms/visits/{id}/journey.
 * Accepts ?visit=<id> or a manual visit id entry. Access is enforced by the
 * API (patient OTP session or staff): another phone gets 403.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { roomById } from "@/lib/clinic2d-data";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import { VISIT_STATUS_KEYS, useI18n } from "@/lib/i18n";
import { patientFetch, useHydrated, usePatientSession, usePortalSession } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import { formatClock, formatDateTime } from "@/lib/format";
import { getJourney, type VisitJourney } from "@/lib/rooms";

/** Maps transport failures to localized copy; real server HTTP messages pass through. */
function describeError(err: unknown, network: string, timeout: string, fallback: string): string {
  if (isNetworkError(err)) return network;
  if (isTimeoutError(err)) return timeout;
  return err instanceof Error ? err.message : fallback;
}

const milestoneLabels: Record<string, string> = {
  assign: "Phân phòng", assigned: "Đã phân phòng", transfer: "Chuyển phòng",
  call: "Gọi số", consult: "Bắt đầu khám", complete: "Hoàn tất khám",
  cancel: "Hủy lượt", skip: "Bỏ qua lượt", absent: "Vắng mặt", intake: "Tiếp nhận",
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
  const { t } = useI18n();
  const hydrated = useHydrated();
  const patientSession = usePatientSession();
  const portalSession = usePortalSession();

  const [cancelling, setCancelling] = useState(false);
  const [visitInput, setVisitInput] = useState("");
  const [visitId, setVisitId] = useState<number | null>(null);
  const [journey, setJourney] = useState<VisitJourney | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      if (seq !== refreshSeq.current) return;
      setJourney(null);
      setError(describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("journey.errorLoad")));
    } finally {
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, [t]);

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
  }, [hydrated, visitId, refresh, patientSession, portalSession]);

  async function cancelOwnVisit(id: number) {
    if (!window.confirm("Hủy lượt khám đang chờ?")) return;
    setCancelling(true);
    try {
      const res = await patientFetch(`/rooms/my-visits/${id}/cancel`, { method: "POST" });
      if (!res.ok) throw new Error();
      inFlight.current = null;
      await refresh(id);
    } catch {
      setError("Không thể hủy lượt. Vui lòng kiểm tra trạng thái hoặc liên hệ quầy.");
    } finally {
      setCancelling(false);
    }
  }

  function handleLookup(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseVisitId(visitInput);
    if (parsed === null) {
      setInputError(t("journey.errorVisitId"));
      return;
    }
    setInputError(null);
    setError(null);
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
    ? patientSession.phone
    : portalSession
      ? `${portalSession.role} ${portalSession.name}`
      : null;
  const instructions: Record<string, string> = {
    awaiting_assignment: "Đang chờ lễ tân phân phòng. Bạn có thể theo dõi tại đây.",
    waiting: "Vui lòng tới khu vực chờ của phòng được phân.",
    called: "Đã đến lượt. Mời bạn vào phòng khám.",
    consulting: "Đang khám.",
    completed: "Đã hoàn tất lượt khám.",
    cancelled: "Lượt khám đã hủy.",
    absent: "Đã ghi nhận vắng mặt. Vui lòng liên hệ lễ tân.",
    skipped: "Đã qua lượt. Vui lòng liên hệ lễ tân.",
  };
  const visitStatusKey = journey ? VISIT_STATUS_KEYS[journey.visit.status] : undefined;
  const visitStatusLabel = journey
    ? visitStatusKey
      ? ({ waiting: "Đang chờ", called: "Đã gọi", consulting: "Đang khám", completed: "Hoàn tất", cancelled: "Đã hủy", skipped: "Qua lượt" } as Record<string, string>)[journey.visit.status] ?? t(visitStatusKey)
      : journey.visit.status === "awaiting_assignment" ? "Chờ phân phòng" : journey.visit.status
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
              QueueLess · Hành trình
            </p>
            <h1 className="text-lg font-black text-slate-950">Lượt khám của tôi</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-4 text-xs font-semibold text-ink-subtle">
            {signedInAs && <span className="hidden min-w-0 [overflow-wrap:anywhere] sm:inline">{t("journey.signedIn", { who: signedInAs })}</span>}
            <Link href="/clinic-2d" className="inline-flex min-h-6 items-center hover:text-blue-600">
              Bản đồ 2D
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-8 space-y-6" aria-busy={loading}>
        {(!patientSession || !journey) && <form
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
        </form>}

        {(inputError || error) && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{inputError ?? error}</span>
            {error && visitId !== null && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void refresh(visitId)}
                className="min-h-11 rounded-xl border border-rose-300 bg-surface px-3 py-2 font-bold text-danger hover:bg-rose-100 disabled:opacity-50"
              >
                {t("common.retry")}
              </button>
            )}
          </div>
        )}

        {loading && !journey && !error && visitId !== null && (
          <p role="status" className="py-10 text-center text-xs text-ink-subtle">
            {t("common.loadingEllipsis")}
          </p>
        )}

        {visitId === null && !inputError && !error && (
          <p className="py-10 text-center text-xs text-ink-subtle">
            {t("journey.emptyPrompt")}
          </p>
        )}

        {journey && (patientSession ? journey.visit.phone === patientSession.phone : portalSession) && (
          <>
            <section className="min-w-0 rounded-3xl border-2 border-blue-600/20 bg-surface p-6 shadow-xl shadow-blue-500/5">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  {journey.current_room_code ? (
                    <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                      Phòng được phân · {journey.current_room_code}
                    </p>
                  ) : visitIsTerminal ? null : (
                    <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                      Chưa phân phòng
                    </p>
                  )}
                  <h2 className="mt-1 min-w-0 text-2xl font-black text-slate-950 [overflow-wrap:anywhere]">
                    Số {journey.visit.token_number} · {journey.visit.name}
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
                {instructions[journey.visit.status] ?? journey.next_step}
                {journey.waiting_ahead != null && <span className="mt-2 block">
                  {journey.waiting_ahead === 0 ? "Bạn đang đứng đầu hàng chờ." : `Có ${journey.waiting_ahead} người xếp hàng trước bạn.`}
                </span>}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {journey.current_room_code && (roomById(journey.current_room_code.toLowerCase()) ?
                  <Link className="rounded-xl bg-teal-700 px-5 py-3 font-bold text-white"
                    href={`/clinic-2d?room=${journey.current_room_code.toLowerCase()}`}>
                    Chỉ đường đến {journey.current_room_code}
                  </Link> : <p>Phòng chưa có trên bản đồ. Vui lòng hỏi quầy tiếp nhận.</p>)}
                {visitIsTerminal && <Link href="/register" className="font-bold text-teal-800">Đăng ký lượt mới</Link>}
                {patientSession && ["awaiting_assignment", "waiting"].includes(journey.visit.status) &&
                  <button type="button" className="min-h-11 rounded-xl border border-rose-300 px-4 text-rose-800"
                    disabled={cancelling} onClick={() => void cancelOwnVisit(journey.visit.id)}>Hủy lượt chờ</button>}
              </div>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="min-w-0 rounded-3xl border border-border bg-surface p-6 shadow-sm">
                <h3 className="text-sm font-black text-slate-950">Lịch sử phòng</h3>
                {journey.assignments.length === 0 ? (
                  visitIsTerminal ? null : (
                  <p className="mt-3 text-xs text-ink-subtle">Chưa từng phân phòng.</p>
                  )
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.assignments.map((row, index) => (
                      <li key={`${row.room_code ?? "room"}-${row.assigned_at ?? ""}-${index}`} className="min-w-0 rounded-2xl border border-slate-100 bg-canvas/70 p-3 text-xs [overflow-wrap:anywhere]">
                        <p className="min-w-0 font-black text-ink [overflow-wrap:anywhere]">
                          {row.room_code ?? "—"} {row.room_name ? `· ${row.room_name}` : ""}
                        </p>
                        <p className="mt-1 min-w-0 text-ink-subtle [overflow-wrap:anywhere]">
                          {row.status === "active" ? "Phòng hiện tại" : "Đã kết thúc"}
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
                <h3 className="text-sm font-black text-slate-950">Các mốc tiếp nhận</h3>
                {journey.events.length === 0 ? (
                  <p className="mt-3 text-xs text-ink-subtle">Chưa có sự kiện.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {journey.events.map((event, index) => (
                      <li key={`${milestoneLabels[event.type] ?? "Cập nhật lượt khám"}-${event.at ?? ""}-${index}`} className="flex min-w-0 items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 font-bold capitalize text-slate-800 [overflow-wrap:anywhere]">
                          {milestoneLabels[event.type] ?? "Cập nhật lượt khám"}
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

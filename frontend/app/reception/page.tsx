"use client";

import PhoneField, { usePhoneCountry } from "@/components/PhoneField";
import AppointmentDesk from "@/components/AppointmentDesk";
import TicketScanner from "@/components/TicketScanner";
import { patientPhone } from "@/lib/phone";
import { useDuty } from "@/lib/DutyGate";
import PortalGuard from "@/lib/PortalGuard";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { DeskTransfer, TransferReceipt, SourceFilter, verifyWaiting, type Reason, type Receipt } from "@/components/DeskTransfer";
import { PRIORITY_KEYS, useI18n } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
import { reviewCopy } from "../doctor/PriorityReview";
import { signOutPortalSession, usePortalSession } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import { classifyFailure, failureText } from "@/lib/fetch-state";
import { formatClock } from "@/lib/format";
import {
  cancelVisit,
  createAssignment,
  createVisit,
  getSnapshot,
  getTransferSuggestions,
  listAwaiting,
  listRooms,
  transferVisit,
  type ReceptionVisit,
  type RoomInfo,
  type RoomSnapshot,
  type RoomSummary,
  type TransferSuggestion,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general", labelKey: "dept.general" },
  { code: "orthopedics", labelKey: "dept.orthopedics" },
  { code: "cardiology", labelKey: "dept.cardiology" },
  { code: "dental", labelKey: "dept.dental" },
  { code: "neurology", labelKey: "dept.neurology" },
  { code: "gastro", labelKey: "dept.gastro" },
] as const;

const PRIORITY_OPTIONS = [
  { code: "regular", labelKey: "priority.regular" },
  { code: "follow_up", labelKey: "priority.follow_up" },
  { code: "elderly", labelKey: "priority.elderly" },
  { code: "pregnant", labelKey: "priority.pregnant" },
  { code: "emergency", labelKey: "priority.emergency" },
] as const;

function isKnownService(code: string | null | undefined): code is string {
  return typeof code === "string" && SERVICE_OPTIONS.some((o) => o.code === code);
}

/** Maps transport failures to localized copy; real server HTTP messages pass through. */
function describeError(err: unknown, network: string, timeout: string, fallback: string): string {
  if (isNetworkError(err)) return network;
  if (isTimeoutError(err)) return timeout;
  return err instanceof Error ? err.message : fallback;
}

const ROOM_STATUS_KEYS: Record<string, TranslationKey> = {
  ready: "rooms.status.ready",
  busy: "rooms.status.busy",
  called: "rooms.status.called",
  paused: "rooms.status.paused",
  unconfirmed: "rooms.status.unconfirmed",
  closed: "rooms.status.closed",
};

type Banner = { text: string; kind: "success" | "error" | "info" };

export default function ReceptionPage() {
  return <PortalGuard access="staff"><Workspace /></PortalGuard>;
}

const familyConsent = {
  en: "Add another family member. I confirmed consent to share visit details with anyone who can verify this phone number.",
  vi: "Thêm thành viên gia đình. Tôi đã xác nhận sự đồng ý chia sẻ thông tin lượt khám với bất kỳ ai có thể xác minh số điện thoại này.",
  hi: "परिवार का एक और सदस्य जोड़ें। मैंने पुष्टि की है कि इस नंबर को सत्यापित करने वाले किसी भी व्यक्ति के साथ विज़िट की जानकारी साझा करने की सहमति मिली है।",
  fr: "Ajouter un autre membre de la famille. J’ai confirmé son accord pour partager les détails de la visite avec toute personne pouvant vérifier ce numéro.",
  es: "Añadir a otro familiar. Confirmé su consentimiento para compartir los datos de la visita con cualquiera que pueda verificar este número.",
  zh: "添加另一位家庭成员。我已确认获得同意，允许任何能验证此手机号的人查看就诊详情。",
};

function Workspace() {
  const duty = useDuty();
  const canIssue = duty?.job === "desk" && !duty.blocked.includes("visits");
  const router = useRouter();
  const { t, locale } = useI18n();
  const clinical = usePortalSession()?.role === "staff";

  const [service, setService] = useState(duty?.department ?? "general");
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [awaiting, setAwaiting] = useState<ReceptionVisit[]>([]);
  const [suggestions, setSuggestions] = useState<TransferSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  // Focus target for action feedback: after an inline-confirm action removes the
  // row (e.g. cancelling a token) the trigger is gone, so focus moves to the banner.
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const focusBannerRef = useRef(false);
  useEffect(() => {
    if (banner && focusBannerRef.current) {
      focusBannerRef.current = false;
      bannerRef.current?.focus();
    }
  }, [banner]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const [name, setName] = useState("");
  const [age, setAge] = useState("40");
  const { country, setCountry } = usePhoneCountry();
  const [phone, setPhone] = useState("");
  const [additionalMember, setAdditionalMember] = useState(false);
  const [priority, setPriority] = useState("regular");
  const [confirmed, setConfirmed] = useState(false);
  const needsReview = priority !== "regular" && (!confirmed || !clinical);
  const [selectedVisitId, setSelectedVisitId] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [suggested, setSuggested] = useState<TransferSuggestion | null>(null);
  function resetMove() {
    setSelectedVisitId(null); setSuggested(null); setTransferVisitRow(null); setTransferFrom(null);
  }
  function focusMove() {
    requestAnimationFrame(() => document.getElementById("desk-move")?.focus());
  }
  const [transferFrom, setTransferFrom] = useState<RoomSummary | null>(null);
  const [transferVisitRow, setTransferVisitRow] = useState<ReceptionVisit | null>(null);

  const inFlight = useRef<{ service: string; seq: number } | null>(null);
  const refreshSeq = useRef(0);
  const busyRef = useRef(false);

  const refresh = useCallback(async (force = false) => {
    const svc = service;
    const pending = inFlight.current;
    // Polls coalesce, but a refresh requested right after an action (issue,
    // assign, cancel, transfer) must not be dropped because a poll that
    // predates the action is still in flight — bump the sequence so the stale
    // response is ignored and fetch a fresh snapshot now.
    if (pending && pending.service === svc && !force) return;
    const seq = ++refreshSeq.current;
    inFlight.current = { service: svc, seq };
    try {
      const [roomList, snap, waitingList, suggestionData] = await Promise.all([
        listRooms(),
        getSnapshot(svc),
        listAwaiting(),
        getTransferSuggestions(svc).catch(() => null),
      ]);
      // A fetch for an older service (or after unmount) must not overwrite state.
      if (seq !== refreshSeq.current) return;
      // The live snapshot covers the entire hospital. Only request patient
      // queues for rooms returned by the authenticated room directory.
      const ids = new Set(roomList.map((room) => room.id));
      const codes = new Set(roomList.map((room) => room.code));
      setRooms(roomList);
      setSnapshot({
        ...snap,
        rooms: snap.rooms.filter((room) => ids.has(room.room_id)),
        eligible_rooms: snap.eligible_rooms.filter((room) => ids.has(room.room_id)),
        recommended_room_code: snap.recommended_room_code && codes.has(snap.recommended_room_code)
          ? snap.recommended_room_code : null,
      });
      setAwaiting(waitingList);
      setSuggestions((suggestionData?.suggestions ?? []).filter(
        (item) => codes.has(item.source_room_code) && codes.has(item.target_room_code),
      ));
      setLoadError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      if (seq === refreshSeq.current) {
        // Keep showing the last good data; loadError only surfaces when there is none.
        const failure = classifyFailure(err, "reception.errorRoomQueues");
        if (failure) setLoadError(failureText(failure, t).body);
      }
    } finally {
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, [service, t]);

  useEffect(() => {
    refreshSeq.current += 1;
    inFlight.current = null;
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    const onVisibility = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      refreshSeq.current += 1;
      inFlight.current = null;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  const selectedVisit =
    awaiting.find((v) => v.id === selectedVisitId) ??
    (transferVisitRow && transferVisitRow.id === selectedVisitId ? transferVisitRow : null);

  async function handleIntake(event: React.FormEvent) {
    event.preventDefault();
    if (!canIssue || busyRef.current || needsReview) return;
    const canonicalPhone = patientPhone(phone, country);
    if (!canonicalPhone) {
      setBanner({ text: t("verify.errorPhone"), kind: "error" });
      return;
    }
    const ageNumber = Number(age);
    if (!Number.isInteger(ageNumber) || ageNumber < 1 || ageNumber > 120) {
      setBanner({ text: t("reception.errorIssue"), kind: "error" });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      const created = await createVisit({
        name: name.trim(),
        age: ageNumber,
        phone: canonicalPhone,
        ...(additionalMember ? { additional_member: true } : {}),
        service,
        priority,
      });
      setBanner({
        text: t("reception.issued", { token: created.token_number, name: created.name }),
        kind: "success",
      });
      resetMove();
      setSelectedVisitId(created.id);
      if (isKnownService(created.service)) setService(created.service);
      setName("");
      setPhone("");
      setAdditionalMember(false);
      setAge("");
      setPriority("regular");
      setConfirmed(false);
      await refresh(true);
    } catch (err) {
      setSelectedVisitId(null);
      setBanner({
        text: describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorIssue")),
        kind: "error",
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleAssign(room: RoomSummary) {
    if (!selectedVisit || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      const result = await createAssignment({
        patient_id: selectedVisit.id,
        room_id: room.room_id,
        expected_room_version: room.room_version,
      });
      setBanner({
        text: t("reception.sentTo", {
          token: String(result.token_number),
          code: String(result.room_code),
        }),
        kind: "success",
      });
      setSelectedVisitId(null);
      await refresh(true);
    } catch (err) {
      setBanner({
        text: describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorAssign")),
        kind: "error",
      });
      await refresh(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCancel(visit: ReceptionVisit) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      const updated = await cancelVisit(visit.id);
      focusBannerRef.current = true;
      setBanner({ text: t("reception.cancelled", { token: updated.token_number }), kind: "success" });
      if (selectedVisitId === visit.id) resetMove();
      await refresh(true);
    } catch (err) {
      focusBannerRef.current = true;
      setBanner({ text: describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorCancel")), kind: "error" });
      await refresh(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function startTransfer(visit: ReceptionVisit) {
    if (!snapshot) return;
    const from = snapshot.rooms.find((r) => r.room_id === visit.room_id) ?? null;
    if (!from || visit.status !== "waiting" || busyRef.current) return;
    setReceipt(null); focusMove();
    setTransferFrom(from);
    setTransferVisitRow(visit);
    setSelectedVisitId(visit.id);
    setBanner({
      text: t("reception.transferring", { token: visit.token_number }),
      kind: "info",
    });
  }

  async function handleTransfer(room: RoomSummary, reason: Reason) {
    if (!transferVisitRow || !transferFrom || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      if (!await verifyWaiting(transferVisitRow.id, transferVisitRow.token_number, transferFrom.code, transferVisitRow.assignment_id)) {
        throw new Error(t("reception.errorTransfer"));
      }
      const result = await transferVisit({
        patient_id: transferVisitRow.id,
        to_room_id: room.room_id,
        expected_from_version: transferFrom.room_version,
        expected_to_version: room.room_version,
        reason,
      });
      setBanner({
        text: t("reception.moved", {
          token: String(result.token_number),
          from: result.from_room_code ?? "",
          to: String(result.room_code),
        }),
        kind: "success",
      });
      setReceipt({ id: transferVisitRow.id, token: transferVisitRow.token_number, assignment: result.assignment_id,
        from: transferFrom.code, to: room.code, reason });
      resetMove(); focusMove();
      await refresh(true);
    } catch (err) {
      resetMove(); focusBannerRef.current = true;
      setBanner({
        text: describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorTransfer")),
        kind: "error",
      });
      await refresh(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function applySuggestion(suggestion: TransferSuggestion) {
    const source = allRooms.find((r) => r.code === suggestion.source_room_code);
    const target = allRooms.find((r) => r.code === suggestion.target_room_code);
    if (!source || !target) return;
    if (busyRef.current) return;
    setSuggested(suggestion); setReceipt(null); focusMove();
    setTransferFrom(null);
    setTransferVisitRow(null);
    setSelectedVisitId(null);
    setBanner({
      text: t("reception.suggestionBanner", {
        source: suggestion.source_room_code,
        target: suggestion.target_room_code,
        mins: suggestion.saved_minutes,
      }),
      kind: "info",
    });
  }

  const eligibleRooms = snapshot?.eligible_rooms ?? [];
  const allRooms = snapshot?.rooms ?? [];

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen scroll-mt-24 bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("reception.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("reception.title")}</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2 text-xs font-semibold text-ink-subtle">
            <span className="hidden sm:inline">
              {t("reception.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
            </span>
            <Link href="/reception/twin" className="inline-flex min-h-6 items-center text-blue-600 hover:text-info font-bold">
              {t("rooms.navTwin")}
            </Link>
            <LanguageSwitcher className="shrink-0" />
            <button
              type="button"
              onClick={() => {
                signOutPortalSession();
                router.replace("/login/staff");
              }}
              className="min-h-11 hover:text-rose-600"
            >
              {t("login.signOut")}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8 space-y-8" aria-busy={busy || loading}>
        {clinical && !duty?.blocked.includes("verify") && <TicketScanner />}
        {duty?.job === "desk" && !duty.blocked.includes("check-in") && <AppointmentDesk />}
        {banner && (
          <div
            ref={bannerRef}
            tabIndex={-1}
            role={banner.kind === "error" ? "alert" : "status"}
            className={`flex items-center justify-between gap-2 rounded-2xl border p-4 text-xs font-semibold focus:outline-none ${
              banner.kind === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : banner.kind === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:text-ink font-bold"
              aria-label={t("common.dismiss")}
            >
              ✕
            </button>
          </div>
        )}

        {loadError && !snapshot && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{loadError}</span>
            <button
              type="button"
              disabled={busy || loading}
              onClick={() => void refresh(true)}
              className="min-h-11 rounded-xl border border-rose-300 bg-surface px-3 py-2 font-bold text-danger hover:bg-rose-100 disabled:opacity-50"
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {loadError && snapshot && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900"
          >
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-bold">{t("state.staleTitle")}</p>
              <p className="mb-1">
                {lastRefreshed
                  ? t("state.staleBody", { time: formatClock(lastRefreshed) })
                  : t("state.staleBodyUnknown")}
              </p>
              <span className="font-medium">{loadError}</span>
            </div>
            <button
              type="button"
              disabled={busy || loading}
              onClick={() => void refresh(true)}
              className="min-h-11 rounded-xl border border-amber-300 bg-surface px-3 py-2 font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              {t("state.retryRefresh")}
            </button>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {canIssue && <section id="reception-intake" tabIndex={-1} className="scroll-mt-24 min-w-0 lg:col-span-4 rounded-3xl border border-border bg-surface p-6 shadow-sm h-fit">
            <h2 className="text-sm font-black text-slate-950">{t("reception.issueToken")}</h2>
            <p className="mt-1 text-xs text-ink-subtle">
              {t("reception.issueHint")}
            </p>
            <form onChange={e => { if (e.target.id !== "confirm-intake-priority") setConfirmed(false); }} onSubmit={handleIntake} className="mt-5 space-y-4">
              <div>
                <label htmlFor="reception-name" className="text-xs font-bold text-slate-700">
                  {t("reception.patientName")}
                </label>
                <input
                  id="reception-name"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reception-age" className="text-xs font-bold text-slate-700">
                    {t("queue.age")}
                  </label>
                  <input
                    id="reception-age"
                    name="age"
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reception-priority" className="text-xs font-bold text-slate-700">
                    {t("queue.priority")}
                  </label>
                  <select
                    id="reception-priority"
                    disabled={!!duty || !clinical || busy}
                    name="priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    {PRIORITY_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {t(o.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <PhoneField
                country={country}
                setCountry={(code) => {
                  setCountry(code);
                  setAdditionalMember(false);
                }}
                value={phone}
                onChange={(value) => {
                  setPhone(value);
                  setAdditionalMember(false);
                }}
                disabled={busy}
              />
              <label className="flex min-h-11 items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  name="additional_member"
                  className="mt-0.5 size-4 shrink-0 accent-blue-700"
                  checked={additionalMember}
                  disabled={busy}
                  onChange={(event) => setAdditionalMember(event.target.checked)}
                />
                {familyConsent[locale]}
              </label>
              <div>
                <label htmlFor="reception-service" className="text-xs font-bold text-slate-700">
                  {t("admin.colService")}
                </label>
                <select
                  id="reception-service"
                  name="service"
                  value={service} disabled={!!duty}
                  onChange={(e) => { resetMove(); setService(e.target.value); }}
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {SERVICE_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {t(o.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              {clinical && priority !== "regular" && <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
                <input id="confirm-intake-priority" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
                {reviewCopy[locale][1]}
              </label>}
              <button
                type="submit"
                disabled={busy || !canIssue || needsReview}
                className="w-full rounded-xl bg-blue-600 py-3 text-xs font-bold text-white shadow-md shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? t("reception.working") : t("reception.issueButton")}
              </button>
            </form>
          </section>}

          <section className={`min-w-0 space-y-6 ${canIssue ? "lg:col-span-8" : "lg:col-span-12"}`}>
            <div className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-950" aria-live="polite">
                    {t("reception.awaitingTitle", { n: awaiting.length })}
                  </h2>
                  <p className="mt-1 text-xs text-ink-subtle">
                    {t("reception.awaitingHint")}
                  </p>
                </div>
                <label className="text-xs font-bold text-slate-700">
                  {t("admin.colService")}{" "}
                  <select
                    aria-label={t("reception.serviceFilterAria")}
                    value={service} disabled={!!duty}
                    onChange={(e) => { resetMove(); setService(e.target.value); }}
                    className="ml-2 min-h-11 rounded-lg border border-border px-2 py-1.5 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                  >
                    {SERVICE_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {t(o.labelKey)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {loading && !snapshot ? (
                <div role="status" aria-busy="true" aria-live="polite" className="py-4 space-y-3">
                  <span className="sr-only">{t("reception.loadingQueue")}</span>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-12 animate-pulse motion-reduce:animate-none rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : loadError && !snapshot ? null : awaiting.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-subtle">
                  {t("reception.awaitingEmpty")}
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {awaiting.map((visit) => {
                    const priorityKey = PRIORITY_KEYS[visit.priority ?? "regular"];
                    const priorityLabel = priorityKey ? t(priorityKey) : visit.priority ?? "regular";
                    return (
                    <li key={visit.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          resetMove();
                          setSelectedVisitId(visit.id);
                          if (isKnownService(visit.service)) setService(visit.service);
                        }}
                        aria-pressed={selectedVisitId === visit.id}
                        className={`min-h-11 min-w-0 max-w-full rounded-xl px-3 py-2 text-left text-sm font-bold [overflow-wrap:anywhere] ${
                          selectedVisitId === visit.id
                            ? "bg-blue-600 text-white"
                            : "bg-canvas text-slate-800 hover:bg-blue-50"
                        }`}
                      >
                        #{visit.token_number} {visit.name}
                        <span className={selectedVisitId === visit.id ? " text-white" : " text-ink-subtle"}>
                          {" "}
                          · {visit.service ?? service}
                        </span>
                      </button>
                      <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-ink-subtle">
                        {t("reception.visitMeta", {
                          priority: priorityLabel,
                          time: formatClock(visit.created_at) || "—",
                        })}
                        <CancelControl visit={visit} busy={busy || !!duty?.blocked.includes("cancel")} onConfirm={(v) => void handleCancel(v)} />
                      </span>
                    </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950">
                {t("reception.chooseRoom")}
              </h2>
              <p className="mt-1 min-w-0 text-xs text-ink-subtle [overflow-wrap:anywhere]">
                {selectedVisit && !transferVisitRow
                  ? t("reception.forToken", { token: selectedVisit.token_number, name: selectedVisit.name })
                  : t("reception.selectVisitFirst")}{" "}
                {snapshot?.recommended_room_code &&
                  t("reception.recommendedNow", { code: snapshot.recommended_room_code })}
              </p>

              {allRooms.length === 0 ? (
                loadError && !snapshot ? null : loading && !snapshot ? (
                  <div role="status" aria-busy="true" aria-live="polite" className="py-4 grid gap-3 sm:grid-cols-2">
                    <span className="sr-only">{t("reception.loadingQueue")}</span>
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-24 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
                    ))}
                  </div>
                ) : (
                <p className="py-8 text-center text-xs text-ink-subtle">
                  {t("reception.noRooms")}
                </p>
                )
              ) : (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {allRooms.map((room) => {
                    const isRecommended = snapshot?.recommended_room_code === room.code;
                    const isSource = transferFrom?.room_id === room.room_id;
                    const statusKey = ROOM_STATUS_KEYS[room.position_status];
                    const statusLabel = statusKey ? t(statusKey) : room.position_status;
                    return (
                      <div
                        key={room.room_id}
                        className={`min-w-0 rounded-2xl border p-4 ${
                          room.eligible
                            ? "border-border bg-surface"
                            : "border-slate-100 bg-canvas"
                        }`}
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <p className="min-w-0 font-black text-ink [overflow-wrap:anywhere]">
                            {room.code}
                            {isRecommended && <span className="ml-2 text-xs font-bold text-blue-600">{t("rooms.recommended")}</span>}
                          </p>
                          <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-black uppercase text-ink-muted">
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 min-w-0 text-xs text-ink-subtle [overflow-wrap:anywhere]">
                          {t("reception.roomMeta", { name: room.name, n: room.waiting_count, mins: room.estimated_wait_minutes })}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy || duty?.blocked.includes("assignments") || !room.eligible || !selectedVisit || !!transferVisitRow || isSource}
                            onClick={() => void handleAssign(room)}
                            className="min-h-11 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-40"
                          >
                            {t("reception.sendHere")}
                          </button>
                          {!room.eligible && (
                            <span className="self-center text-[11px] font-semibold text-ink-subtle">
                              {t("reception.notReady")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {eligibleRooms.length > 0 && rooms.length === 0 && (
                <p className="mt-4 text-[11px] text-ink-subtle">{t("reception.eligibleRooms", { n: eligibleRooms.length })}</p>
              )}
            </div>
          </section>
        </div>

        <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="text-sm font-black text-slate-950">{t("reception.suggestedTransfers")}</h2>
          <p className="mt-1 text-xs text-ink-subtle">
            {t("reception.suggestedHint")}
          </p>
          {loading && !snapshot ? (
            <p className="mt-4 text-xs text-ink-subtle">{t("reception.loadingSuggestions")}</p>
          ) : loadError && !snapshot ? null : suggestions.length === 0 ? (
            <p className="mt-4 text-xs text-ink-subtle">{t("reception.noSuggestion")}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {suggestions.map((s) => {
                const line = t("reception.suggestionLine", {
                  source: s.source_room_code,
                  n: s.source_waiting_count,
                  mins: s.source_estimated_wait_minutes,
                  target: s.target_room_code,
                  tN: s.target_waiting_count,
                  tMins: s.target_estimated_wait_minutes,
                  saved: s.saved_minutes,
                });
                const targetIndex = line.indexOf(s.target_room_code);
                return (
                <li
                  key={`${s.source_room_code}->${s.target_room_code}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs"
                >
                  <span className="min-w-0 font-semibold text-slate-800 [overflow-wrap:anywhere]">
                    {targetIndex < 0 ? (
                      line
                    ) : (
                      <>
                        {line.slice(0, targetIndex)}
                        <span className="font-black">{s.target_room_code}</span>
                        {line.slice(targetIndex + s.target_room_code.length)}
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={duty?.blocked.includes("transfer")}
                    onClick={() => applySuggestion(s)}
                    className="min-h-11 rounded-lg border border-blue-200 bg-surface px-2 py-1 font-bold text-info hover:bg-blue-100"
                  >
                    {t("reception.useSuggestion")}
                  </button>
                </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm">
          <h2 id="desk-move" tabIndex={-1} className="scroll-mt-24 text-sm font-black text-ink">{t("reception.transferWaitingTitle")}</h2>
          <p className="mt-1 text-xs text-ink-subtle">
            {t("reception.transferWaitingHint")}
          </p>
          {receipt && <TransferReceipt key={receipt.assignment} receipt={receipt} />}
          {suggested && <SourceFilter code={suggested.source_room_code} clear={resetMove} />}
          {!duty?.blocked.includes("transfer") && transferFrom && transferVisitRow && <DeskTransfer key={transferVisitRow.id}
            source={transferFrom} visit={transferVisitRow} rooms={allRooms}
            suggested={suggested?.target_room_code} busy={busy}
            confirm={handleTransfer} cancel={resetMove} />}
          <WaitingTransfers
            filter={suggested?.source_room_code}
            snapshot={snapshot}
            loading={loading}
            busy={busy}
            onTransfer={startTransfer}
            onCancel={(v) => void handleCancel(v)}
          />
        </section>
      </div>
      </main>
    </>
  );
}

function WaitingTransfers({
  filter,
  snapshot,
  loading,
  busy,
  onTransfer,
  onCancel,
}: {
  filter?: string;
  snapshot: RoomSnapshot | null;
  loading: boolean;
  busy: boolean;
  onTransfer: (visit: ReceptionVisit) => void;
  onCancel: (visit: ReceptionVisit) => void;
}) {
  const duty = useDuty();
  const { t } = useI18n();
  const [queues, setQueues] = useState<Record<number, ReceptionVisit[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [queuesLoaded, setQueuesLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    (async () => {
      try {
        const results = await Promise.all(
          snapshot.rooms.map(async (room) => {
            try {
              const visits = await fetchRoomQueue(room.room_id);
              return { roomId: room.room_id, ok: true as const, visits };
            } catch {
              return { roomId: room.room_id, ok: false as const, visits: [] as ReceptionVisit[] };
            }
          })
        );
        if (cancelled) return;
        if (results.length > 0 && results.every((r) => !r.ok)) {
          setError(t("reception.errorRoomQueues"));
        } else {
          setError(null);
        }
        setQueues(Object.fromEntries(results.map((r) => [r.roomId, r.visits])));
        setQueuesLoaded(true);
      } catch (err) {
        if (!cancelled) setError(describeError(err, t("login.errorUnreachable"), t("common.errorTimeout"), t("reception.errorRoomQueues")));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshot, t, attempt]);

  if (!snapshot) {
    return (
      <p className="mt-4 text-xs text-ink-subtle">
        {loading ? t("common.loadingEllipsis") : t("reception.errorRoomQueues")}
      </p>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800"
      >
        <span>{error}</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
          className="min-h-11 rounded-xl border border-rose-300 bg-surface px-3 py-2 font-bold text-danger hover:bg-rose-100 disabled:opacity-50"
        >
          {t("common.retry")}
        </button>
      </div>
    );
  }
  if (!queuesLoaded) {
    return (
      <p className="mt-4 text-xs text-ink-subtle" role="status">
        {t("common.loadingEllipsis")}
      </p>
    );
  }

  const withWaiting = snapshot.rooms.filter((room) => (!filter || room.code === filter) && (queues[room.room_id] ?? []).some((v) => v.status === "waiting"));

  if (withWaiting.length === 0) {
    return <p className="mt-4 text-xs text-ink-subtle">{t("reception.noWaitingAnywhere")}</p>;
  }

  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {withWaiting.map((room) => (
        <div key={room.room_id} className="min-w-0 rounded-2xl border border-border p-4">
          <p className="text-xs font-black text-ink">
            {t("reception.roomWaitingHeader", {
              code: room.code,
              n: (queues[room.room_id] ?? []).filter((v) => v.status === "waiting").length,
            })}
          </p>
          <ul className="mt-2 space-y-1.5">
            {(queues[room.room_id] ?? [])
              .filter((v) => v.status === "waiting")
              .map((visit) => (
                <li key={visit.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 font-semibold text-slate-700 [overflow-wrap:anywhere]">
                    #{visit.token_number} {visit.name}
                  </span>
                  <span className="flex shrink-0 gap-1.5">
                    <button type="button" disabled={busy || duty?.blocked.includes("transfer")} onClick={() => onTransfer(visit)}
                      className="min-h-11 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-bold text-info hover:bg-blue-100 disabled:opacity-50">
                      {t("reception.transferAction")}
                    </button>
                    <CancelControl visit={visit} busy={busy || !!duty?.blocked.includes("cancel")} onConfirm={onCancel} />
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function CancelControl({
  visit,
  busy,
  onConfirm,
}: {
  visit: ReceptionVisit;
  busy: boolean;
  onConfirm: (visit: ReceptionVisit) => void;
}) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dismissRef = useRef<HTMLButtonElement | null>(null);

  // The Cancel trigger unmounts while the inline confirmation is shown, so focus
  // would drop to <body>. Move it to the safe option (Keep waiting) on open.
  useEffect(() => {
    if (confirming) dismissRef.current?.focus();
  }, [confirming]);

  function dismiss() {
    setConfirming(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  if (!confirming) {
    return (
      <button
        ref={triggerRef}
        type="button"
        disabled={busy}
        onClick={() => setConfirming(true)}
        className="min-h-11 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-danger hover:bg-rose-100 disabled:opacity-50"
      >
        {t("hospital.cancel")}
      </button>
    );
  }

  return (
    <span
      role="group"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          dismiss();
        }
      }}
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">
        {t("reception.cancelConfirm", { token: visit.token_number, name: visit.name })}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setConfirming(false);
          onConfirm(visit);
        }}
        className="min-h-11 rounded-lg border border-rose-300 bg-rose-100 px-2 py-1 font-bold text-danger hover:bg-rose-200 disabled:opacity-50"
      >
        {t("queue.yesLeave")}
      </button>
      <button
        ref={dismissRef}
        type="button"
        disabled={busy}
        onClick={dismiss}
        className="min-h-11 rounded-lg border border-border bg-surface px-2 py-1 font-bold text-ink-muted hover:bg-canvas disabled:opacity-50"
      >
        {t("queue.keepWaiting")}
      </button>
    </span>
  );
}

async function fetchRoomQueue(roomId: number): Promise<ReceptionVisit[]> {
  const { getRoomQueue } = await import("@/lib/rooms");
  return getRoomQueue(roomId);
}

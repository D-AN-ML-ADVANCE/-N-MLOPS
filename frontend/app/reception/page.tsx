"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DispatchMap from "@/components/DispatchMap";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { PRIORITY_KEYS, useI18n } from "@/lib/i18n";
import { Bell, Plus } from "lucide-react";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import { formatClock } from "@/lib/format";
import {
  cancelVisit,
  createAssignment,
  createVisit,
  getSnapshot,
  getTransferSuggestions,
  listAwaiting,
  transferVisit,
  type ReceptionVisit,
  type RoomSnapshot,
  type RoomSummary,
  type TransferSuggestion,
} from "@/lib/rooms";

const SERVICE_OPTIONS = [
  { code: "general_medicine", labelKey: "dept.general_medicine" },
  { code: "surgery", labelKey: "dept.surgery" },
  { code: "icu", labelKey: "dept.icu" },
  { code: "emergency", labelKey: "dept.emergency" },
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
  return (
    typeof code === "string" && SERVICE_OPTIONS.some((o) => o.code === code)
  );
}

/** Maps transport failures to localized copy; real server HTTP messages pass through. */
function describeError(
  err: unknown,
  network: string,
  timeout: string,
  fallback: string,
): string {
  if (isNetworkError(err)) return network;
  if (isTimeoutError(err)) return timeout;
  return err instanceof Error ? err.message : fallback;
}

function normalizeSearch(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
}

type Banner = { text: string; kind: "success" | "error" | "info" };

export default function ReceptionPage() {
  const router = useRouter();
  const { t } = useI18n();
  const session = usePortalSession();
  const hydrated = useHydrated();

  const [service, setService] = useState("general");
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [awaiting, setAwaiting] = useState<ReceptionVisit[]>([]);
  const [suggestions, setSuggestions] = useState<TransferSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"Tiếp nhận" | "Điều phối" | "Lịch sử">(
    "Điều phối",
  );
  const [history, setHistory] = useState<string[]>([]);
  const [banner, showBanner] = useState<Banner | null>(null);
  function setBanner(next: Banner | null) {
    showBanner(next);
    if (next?.kind === "success") {
      const entry = formatClock(new Date()) + " · " + next.text;
      setHistory((prev) => [entry, ...prev].slice(0, 50));
    }
  }
  function changeService(value: string) {
    setSelectedVisitId(null);
    setTransferFrom(null);
    setTransferVisitRow(null);
    setService(value);
    setBanner(null);
  }
  function dispatch() {
    setQuery("");
    setTab("Điều phối");
    window.scrollTo(0, 0);
  }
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
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [priority, setPriority] = useState("regular");
  const [selectedVisitId, setSelectedVisitId] = useState<number | null>(null);
  const [transferFrom, setTransferFrom] = useState<RoomSummary | null>(null);
  const [transferVisitRow, setTransferVisitRow] =
    useState<ReceptionVisit | null>(null);

  const inFlight = useRef<{ service: string; seq: number } | null>(null);
  const refreshSeq = useRef(0);
  const busyRef = useRef(false);

  const refresh = useCallback(
    async (force = false) => {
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
        const [snap, waitingList, suggestionData] = await Promise.all([
          getSnapshot(svc),
          listAwaiting(),
          getTransferSuggestions(svc).catch(() => null),
        ]);
        // A fetch for an older service (or after unmount) must not overwrite state.
        if (seq !== refreshSeq.current) return;
        setSnapshot(snap);
        setAwaiting(waitingList);

        setSelectedVisitId(
          (id) => id ?? waitingList.find((v) => v.service === svc)?.id ?? null,
        );
        setSuggestions(suggestionData?.suggestions ?? []);
        setLoadError(null);
        setLastRefreshed(new Date());
      } catch (err) {
        if (seq === refreshSeq.current) {
          // Block dispatch until a fresh snapshot arrives.
          setLoadError(
            describeError(
              err,
              t("login.errorUnreachable"),
              t("common.errorTimeout"),
              t("reception.errorRoomQueues"),
            ),
          );
        }
      } finally {
        if (inFlight.current?.seq === seq) inFlight.current = null;
        if (seq === refreshSeq.current) setLoading(false);
      }
    },
    [service, t],
  );

  useEffect(() => {
    if (!hydrated) return;
    if (!session || session.role !== "reception") {
      router.replace("/login/reception");
      return;
    }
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
  }, [hydrated, session, router, refresh]);

  const selectedVisit =
    awaiting.find((v) => v.id === selectedVisitId) ??
    (transferVisitRow && transferVisitRow.id === selectedVisitId
      ? transferVisitRow
      : null);

  async function handleIntake(event: React.FormEvent) {
    event.preventDefault();
    if (busyRef.current) return;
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
        phone: phone.trim(),
        service,
        priority,
      });
      setBanner({
        text: t("reception.issued", {
          token: created.token_number,
          name: created.name,
        }),
        kind: "success",
      });
      setTransferFrom(null);
      setTransferVisitRow(null);
      setSelectedVisitId(created.id);
      dispatch();
      if (isKnownService(created.service)) setService(created.service);
      setName("");
      setAge("");
      setPriority("regular");
      setPhone("");
      await refresh(true);
    } catch (err) {
      setBanner({
        text: describeError(
          err,
          t("login.errorUnreachable"),
          t("common.errorTimeout"),
          t("reception.errorIssue"),
        ),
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
        text: describeError(
          err,
          t("login.errorUnreachable"),
          t("common.errorTimeout"),
          t("reception.errorAssign"),
        ),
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
      setBanner({
        text: t("reception.cancelled", { token: updated.token_number }),
        kind: "success",
      });
      if (selectedVisitId === visit.id) {
        setSelectedVisitId(null);
        setTransferFrom(null);
        setTransferVisitRow(null);
      }
      await refresh(true);
    } catch (err) {
      focusBannerRef.current = true;
      setBanner({
        text: describeError(
          err,
          t("login.errorUnreachable"),
          t("common.errorTimeout"),
          t("reception.errorCancel"),
        ),
        kind: "error",
      });
      await refresh(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function startTransfer(visit: ReceptionVisit) {
    if (!snapshot) return;
    const from =
      snapshot.rooms.find((r) => r.room_id === visit.room_id) ?? null;
    if (!from) return;
    if (isKnownService(visit.service)) setService(visit.service);
    setTransferFrom(from);
    setTransferVisitRow(visit);
    setSelectedVisitId(visit.id);
    dispatch();
    setBanner({
      text: t("reception.transferring", { token: visit.token_number }),
      kind: "info",
    });
  }

  async function handleTransfer(room: RoomSummary) {
    if (!transferVisitRow || !transferFrom || busyRef.current) return;
    const reason = window
      .prompt("Lý do chuyển phòng", "Cân bằng hàng chờ")
      ?.trim();
    if (!reason) return;
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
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
      setTransferFrom(null);
      setTransferVisitRow(null);
      setSelectedVisitId(null);
      await refresh(true);
    } catch (err) {
      setBanner({
        text: describeError(
          err,
          t("login.errorUnreachable"),
          t("common.errorTimeout"),
          t("reception.errorTransfer"),
        ),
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

  const blocked =
    busy ||
    !!loadError ||
    !selectedVisit ||
    !snapshot ||
    snapshot.service !== service ||
    selectedVisit.service !== service ||
    (!!transferVisitRow && transferVisitRow.id !== selectedVisit.id);

  function choose(room: RoomSummary) {
    if (
      blocked ||
      !selectedVisit ||
      !room.eligible ||
      (transferVisitRow && room.room_id === transferFrom?.room_id)
    )
      return;
    const source = transferVisitRow ? transferFrom?.code : "Quầy";
    if (
      !window.confirm(
        `Xác nhận lượt #${selectedVisit.token_number} · ${source} → ${room.code}?`,
      )
    )
      return;
    if (transferVisitRow) void handleTransfer(room);
    else void handleAssign(room);
  }

  if (!hydrated || session?.role !== "reception") return null;
  const allRooms = snapshot?.rooms ?? [];

  const term = normalizeSearch(query);
  const visibleVisits = awaiting.filter(
    (v) =>
      normalizeSearch(v.name).includes(term) ||
      String(v.token_number).padStart(3, "0").includes(term.replace(/^#/, "")),
  );
  const filter = (
    <select
      aria-label="Dịch vụ"
      value={service}
      disabled={busy}
      onChange={(e) => changeService(e.target.value)}
    >
      {SERVICE_OPTIONS.map((o) => (
        <option key={o.code} value={o.code}>
          {t(o.labelKey)}
        </option>
      ))}
    </select>
  );
  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f4f8fc] text-[#102442]">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2 py-2 text-xl sm:py-4 sm:text-2xl font-extrabold tracking-tight">
              <Plus
                className="rounded-xl bg-emerald-600 p-1 text-white"
                size={36}
                strokeWidth={4}
              />
              QueueLess
            </div>
            <nav className="order-last flex w-full justify-between gap-2 text-sm font-bold sm:gap-4 sm:text-base lg:order-none lg:w-auto lg:gap-10">
              {(["Tiếp nhận", "Điều phối", "Lịch sử"] as const).map((item) => (
                <button
                  key={item}
                  aria-current={tab === item ? "page" : undefined}
                  className={
                    "cursor-pointer border-b-[3px] py-3 lg:px-3 lg:py-5 " +
                    (tab === item
                      ? "border-emerald-600 text-emerald-700"
                      : "border-transparent hover:text-emerald-700")
                  }
                  onClick={() => setTab(item)}
                >
                  {item}
                </button>
              ))}
            </nav>
            <div className="flex items-center gap-3">
              <button
                aria-label={
                  "Tiếp nhận, " + awaiting.length + " lượt chờ phân phòng"
                }
                className="relative cursor-pointer p-2.5"
                onClick={() => setTab("Tiếp nhận")}
              >
                <Bell />
                {awaiting.length > 0 && (
                  <span className="absolute top-1 right-2 size-3 rounded-full border-2 border-white bg-emerald-600" />
                )}
              </button>
              <details className="relative">
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
                  <span className="rounded-full bg-slate-100 p-2 text-sm">
                    LT
                  </span>
                  <span className="max-[379px]:sr-only">Lễ tân</span>
                </summary>
                <div className="absolute right-0 z-50 mt-3 grid w-56 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
                  <Link href="/reception/twin">{t("rooms.navTwin")}</Link>
                  <LanguageSwitcher />
                  <button
                    onClick={() => {
                      clearPortalSession();
                      router.replace("/login/reception");
                    }}
                    className="text-left text-rose-700"
                  >
                    {t("login.signOut")}
                  </button>
                </div>
              </details>
            </div>
          </div>
        </header>
        <div
          className="mx-auto max-w-[1500px] space-y-3 px-3 py-3 sm:space-y-5 sm:px-6 sm:py-7 [@media(min-width:961px)_and_(max-height:850px)]:py-3 [@media(min-width:961px)_and_(max-height:850px)]:space-y-3"
          aria-busy={busy || loading}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-extrabold tracking-tight sm:text-[32px]">
              {tab === "Điều phối"
                ? "Điều phối phòng khám"
                : tab === "Lịch sử"
                  ? "Hoạt động trong phiên này"
                  : "Tiếp nhận lượt khám"}
            </h1>
            <span
              className="flex items-center gap-2 text-sm font-medium sm:text-base"
              title={formatClock(lastRefreshed) || undefined}
            >
              <span
                className={
                  "size-3 rounded-full " +
                  (loadError ? "bg-red-500" : "bg-emerald-500")
                }
              />
              {loadError
                ? "Mất kết nối"
                : lastRefreshed
                  ? "Đang cập nhật"
                  : "Đang tải"}
            </span>
          </div>
          {banner && (
            <div
              ref={bannerRef}
              tabIndex={-1}
              role={banner.kind === "error" ? "alert" : "status"}
              className={`flex items-center justify-between gap-2 rounded-2xl border p-4 text-sm font-semibold focus:outline-none ${
                banner.kind === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : banner.kind === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-emerald-200 bg-emerald-50 text-blue-800"
              }`}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {banner.text}
              </span>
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

          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {loadError}
              </span>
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

          {tab === "Điều phối" &&
            (snapshot?.service === service ? (
              <DispatchMap
                key={service + ":" + selectedVisitId}
                snapshot={snapshot}
                visit={selectedVisit}
                filter={filter}
                serviceName={t(
                  SERVICE_OPTIONS.find((o) => o.code === service)?.labelKey ??
                    "reception.serviceFilterAria",
                )}
                blocked={blocked}
                source={transferVisitRow ? transferFrom?.room_id : undefined}
                onChoose={choose}
                onChangeVisit={() => {
                  setQuery("");
                  setTab("Tiếp nhận");
                  window.scrollTo(0, 0);
                }}
              />
            ) : (
              !loadError && <p>Đang tải sơ đồ…</p>
            ))}
          {tab === "Lịch sử" && (
            <ol className="divide-y divide-slate-200 rounded-2xl bg-white px-6 shadow-sm">
              {history.length ? (
                history.map((entry, i) => (
                  <li className="py-4" key={i}>
                    {entry}
                  </li>
                ))
              ) : (
                <li className="py-4">Chưa có thao tác nào trong phiên này.</li>
              )}
            </ol>
          )}
          {tab === "Tiếp nhận" && (
            <>
              <div className="grid gap-4 sm:gap-8 lg:grid-cols-12">
                <section className="min-w-0 lg:col-span-4 rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm h-fit">
                  <h2 className="text-lg font-bold text-slate-950">
                    {t("reception.issueToken")}
                  </h2>
                  <p className="mt-1 text-sm text-ink-subtle">
                    {t("reception.issueHint")}
                  </p>
                  <form onSubmit={handleIntake} className="mt-5 space-y-4">
                    <div>
                      <label
                        htmlFor="reception-name"
                        className="text-sm font-bold text-slate-700"
                      >
                        {t("reception.patientName")}
                      </label>
                      <input
                        id="reception-name"
                        name="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                      <div>
                        <label
                          htmlFor="reception-age"
                          className="text-sm font-bold text-slate-700"
                        >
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
                          className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reception-priority"
                          className="text-sm font-bold text-slate-700"
                        >
                          {t("queue.priority")}
                        </label>
                        <select
                          id="reception-priority"
                          name="priority"
                          value={priority}
                          onChange={(e) => setPriority(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                        >
                          {PRIORITY_OPTIONS.map((o) => (
                            <option key={o.code} value={o.code}>
                              {t(o.labelKey)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="reception-phone"
                        className="text-sm font-bold text-slate-700"
                      >
                        {t("reception.phoneLabel")}
                      </label>
                      <input
                        id="reception-phone"
                        name="phone"
                        inputMode="numeric"
                        pattern="[0-9]{10}"
                        title={t("reception.phoneTitle")}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reception-service"
                        className="text-sm font-bold text-slate-700"
                      >
                        {t("admin.colService")}
                      </label>
                      <select
                        id="reception-service"
                        name="service"
                        value={service}
                        onChange={(e) => changeService(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      >
                        {SERVICE_OPTIONS.map((o) => (
                          <option key={o.code} value={o.code}>
                            {t(o.labelKey)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white shadow-md shadow-emerald-100 transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busy
                        ? t("reception.working")
                        : t("reception.issueButton")}
                    </button>
                  </form>
                </section>

                <section className="min-w-0 lg:col-span-8 space-y-6">
                  <div className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2
                          className="text-lg font-bold text-slate-950"
                          aria-live="polite"
                        >
                          {t("reception.awaitingTitle", {
                            n: visibleVisits.length,
                          })}
                        </h2>
                        <p className="mt-1 text-sm text-ink-subtle">
                          {t("reception.awaitingHint")}
                        </p>
                      </div>
                      <input
                        type="search"
                        aria-label="Tìm lượt khám"
                        placeholder="Tìm số thứ tự hoặc họ tên"
                        className="min-h-11 w-full sm:w-64 rounded-xl border border-slate-300 px-3 text-sm focus:border-emerald-700"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>

                    {loading && !snapshot ? (
                      <p className="py-10 text-center text-sm text-ink-subtle">
                        {t("reception.loadingQueue")}
                      </p>
                    ) : loadError && !snapshot ? null : visibleVisits.length ===
                      0 ? (
                      <p className="py-10 text-center text-sm text-ink-subtle">
                        {awaiting.length
                          ? "Không tìm thấy lượt khám phù hợp."
                          : t("reception.awaitingEmpty")}
                      </p>
                    ) : (
                      <ul className="mt-5 divide-y divide-slate-100">
                        {visibleVisits.map((visit) => {
                          const priorityKey =
                            PRIORITY_KEYS[visit.priority ?? "regular"];
                          const priorityLabel = priorityKey
                            ? t(priorityKey)
                            : (visit.priority ?? "regular");
                          return (
                            <li
                              key={visit.id}
                              className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferFrom(null);
                                  setTransferVisitRow(null);
                                  setSelectedVisitId(visit.id);
                                  setBanner(null);
                                  dispatch();
                                  if (isKnownService(visit.service))
                                    setService(visit.service);
                                }}
                                aria-pressed={selectedVisitId === visit.id}
                                className={`min-h-11 min-w-0 max-w-full rounded-xl px-3 py-2 text-left text-sm font-bold [overflow-wrap:anywhere] ${
                                  selectedVisitId === visit.id
                                    ? "bg-emerald-700 text-white"
                                    : "bg-canvas text-slate-800 hover:bg-emerald-50"
                                }`}
                              >
                                #{visit.token_number} {visit.name}
                                <span
                                  className={
                                    selectedVisitId === visit.id
                                      ? " text-white"
                                      : " text-ink-subtle"
                                  }
                                >
                                  {" "}
                                  ·{" "}
                                  {t(
                                    SERVICE_OPTIONS.find(
                                      (o) =>
                                        o.code === (visit.service ?? service),
                                    )?.labelKey ??
                                      "reception.serviceFilterAria",
                                  )}
                                </span>
                              </button>
                              <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-ink-subtle">
                                {t("reception.visitMeta", {
                                  priority: priorityLabel,
                                  time: formatClock(visit.created_at) || "—",
                                })}
                                <CancelControl
                                  visit={visit}
                                  busy={busy}
                                  onConfirm={(v) => void handleCancel(v)}
                                />
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </section>
              </div>
              <section className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-950">
                  {t("reception.suggestedTransfers")}
                </h2>
                <p className="mt-1 text-sm text-ink-subtle">
                  {t("reception.suggestedHint")}
                </p>
                {loading && !snapshot ? (
                  <p className="mt-4 text-sm text-ink-subtle">
                    {t("reception.loadingSuggestions")}
                  </p>
                ) : loadError && !snapshot ? null : suggestions.length === 0 ? (
                  <p className="mt-4 text-sm text-ink-subtle">
                    {t("reception.noSuggestion")}
                  </p>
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm"
                        >
                          <span className="min-w-0 font-semibold text-slate-800 [overflow-wrap:anywhere]">
                            {targetIndex < 0 ? (
                              line
                            ) : (
                              <>
                                {line.slice(0, targetIndex)}
                                <span className="font-black">
                                  {s.target_room_code}
                                </span>
                                {line.slice(
                                  targetIndex + s.target_room_code.length,
                                )}
                              </>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => applySuggestion(s)}
                            className="min-h-11 rounded-lg border border-emerald-200 bg-surface px-2 py-1 font-bold text-info hover:bg-blue-100"
                          >
                            {t("reception.useSuggestion")}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-950">
                  {t("reception.transferWaitingTitle")}
                </h2>
                <p className="mt-1 text-sm text-ink-subtle">
                  {t("reception.transferWaitingHint")}
                </p>
                <WaitingTransfers
                  snapshot={snapshot}
                  loading={loading}
                  busy={busy}
                  onTransfer={startTransfer}
                  onCancel={(v) => void handleCancel(v)}
                />
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}

function WaitingTransfers({
  snapshot,
  loading,
  busy,
  onTransfer,
  onCancel,
}: {
  snapshot: RoomSnapshot | null;
  loading: boolean;
  busy: boolean;
  onTransfer: (visit: ReceptionVisit) => void;
  onCancel: (visit: ReceptionVisit) => void;
}) {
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
              return {
                roomId: room.room_id,
                ok: false as const,
                visits: [] as ReceptionVisit[],
              };
            }
          }),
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
        if (!cancelled)
          setError(
            describeError(
              err,
              t("login.errorUnreachable"),
              t("common.errorTimeout"),
              t("reception.errorRoomQueues"),
            ),
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [snapshot, t, attempt]);

  if (!snapshot) {
    return (
      <p className="mt-4 text-sm text-ink-subtle">
        {loading ? t("common.loadingEllipsis") : t("reception.errorRoomQueues")}
      </p>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800"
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
      <p className="mt-4 text-sm text-ink-subtle" role="status">
        {t("common.loadingEllipsis")}
      </p>
    );
  }

  const withWaiting = snapshot.rooms.filter((room) =>
    (queues[room.room_id] ?? []).some((v) => v.status === "waiting"),
  );

  if (withWaiting.length === 0) {
    return (
      <p className="mt-4 text-sm text-ink-subtle">
        {t("reception.noWaitingAnywhere")}
      </p>
    );
  }

  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      {withWaiting.map((room) => (
        <div
          key={room.room_id}
          className="min-w-0 rounded-2xl border border-border p-4"
        >
          <p className="text-sm font-black text-ink">
            {t("reception.roomWaitingHeader", {
              code: room.code,
              n: (queues[room.room_id] ?? []).filter(
                (v) => v.status === "waiting",
              ).length,
            })}
          </p>
          <ul className="mt-2 space-y-1.5">
            {(queues[room.room_id] ?? [])
              .filter((v) => v.status === "waiting")
              .map((visit) => (
                <li
                  key={visit.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="min-w-0 font-semibold text-slate-700 [overflow-wrap:anywhere]">
                    #{visit.token_number} {visit.name}
                  </span>
                  <span className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onTransfer(visit)}
                      className="min-h-11 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-bold text-info hover:bg-blue-100 disabled:opacity-50"
                    >
                      {t("reception.transferAction")}
                    </button>
                    <CancelControl
                      visit={visit}
                      busy={busy}
                      onConfirm={onCancel}
                    />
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
        {t("reception.cancelConfirm", {
          token: visit.token_number,
          name: visit.name,
        })}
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

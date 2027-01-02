"use client";

import { rememberRoomFilter } from "@/lib/rooms";

import OperationsDesk from "@/components/OperationsDesk";
import { type OperationContext } from "@/components/OperationContext";

import PhoneField, { usePhoneCountry } from "@/components/PhoneField";
import AppointmentDesk from "@/components/AppointmentDesk";
import TicketScanner from "@/components/TicketScanner";
import { patientPhone } from "@/lib/phone";
import PortalGuard, { PortalNavigation, usePortalOperations } from "@/lib/PortalGuard";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import RoomDutyHint from '@/components/RoomDutyHint';
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { DeskTransfer, TransferReceipt, SourceFilter, verifyWaiting, type Reason, type Receipt } from "@/components/DeskTransfer";
import { PRIORITY_KEYS, useI18n } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
import { reviewCopy } from "../doctor/PriorityReview";
import { signOutPortalSession } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import { classifyFailure, failureText } from "@/lib/fetch-state";
import { formatClock } from "@/lib/format";
import {
  cancelVisit,
  callFromDesk,
  createAssignment,
  createVisit,
  idempotencyKey,
  dispatchBoard,
  type DispatchQueues,
  type DispatchTicket,
  getTransferSuggestions,
  listAwaiting,
  transferVisit,
  type ReceptionVisit,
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
  return <PortalGuard access="staff"><GuardedWorkspace /></PortalGuard>;
}

const emailOnly = process.env.NEXT_PUBLIC_EMAIL_ONLY === 'true';
const emailConsent = {
  vi: 'Thêm người thân. Đã xác nhận đồng ý chia sẻ thông tin lượt khám với người kiểm soát email này.',
  en: 'Add a family member. I confirmed consent to share visit details with the owner of this mailbox.',
  es: 'Añadir familiar con consentimiento para compartir la visita con el titular del correo.',
  fr: 'Ajouter un proche avec accord de partage de la visite avec le titulaire de cette adresse.',
  hi: 'परिवार के सदस्य को जोड़ें। ईमेल स्वामी के साथ जानकारी साझा करने की सहमति मिली है।',
  zh: '添加家庭成员。已确认同意向此邮箱所有人分享就诊详情。',
};
const familyConsent = {
  en: "Add another family member. I confirmed consent to share visit details with anyone who can verify this phone number.",
  vi: "Thêm thành viên gia đình. Tôi đã xác nhận sự đồng ý chia sẻ thông tin lượt khám với bất kỳ ai có thể xác minh số điện thoại này.",
  hi: "परिवार का एक और सदस्य जोड़ें। मैंने पुष्टि की है कि इस नंबर को सत्यापित करने वाले किसी भी व्यक्ति के साथ विज़िट की जानकारी साझा करने की सहमति मिली है।",
  fr: "Ajouter un autre membre de la famille. J’ai confirmé son accord pour partager les détails de la visite avec toute personne pouvant vérifier ce numéro.",
  es: "Añadir a otro familiar. Confirmé su consentimiento para compartir los datos de la visita con cualquiera que pueda verificar este número.",
  zh: "添加另一位家庭成员。我已确认获得同意，允许任何能验证此手机号的人查看就诊详情。",
};

const searchCopy = {
  vi: ["Tìm lượt khám", "Tên, #số vé hoặc ID 123", "Không tìm thấy lượt phù hợp", "Xóa tìm kiếm"],
  en: ["Find a visit", "Name, #ticket or ID 123", "No matching visits", "Clear search"],
  fr: ["Rechercher une visite", "Nom, #ticket ou ID 123", "Aucune visite trouvée", "Effacer"],
  es: ["Buscar visita", "Nombre, #turno o ID 123", "Sin resultados", "Borrar"],
  hi: ["विज़िट खोजें", "नाम, #टोकन या ID 123", "कोई मिलान नहीं", "खोज हटाएँ"],
  zh: ["查找就诊记录", "姓名、#排队号或 ID 123", "未找到匹配记录", "清除搜索"],
};

function normalizeSearch(text: string) {
  return text.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("đ", "d");
}

function GuardedWorkspace() {
  const ops = usePortalOperations();
  return ops ? <Workspace key={[ops.user_id, ops.role, ops.enabled, ops.department_code, ...ops.capabilities].join(":")} ops={ops} /> : null;
}

function Workspace({ ops }: { ops: OperationContext }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const staffCan = (capability: string) => ops.role === "staff" && (!ops.enabled || ops.capabilities.includes(capability));
  const canIntake = !ops.enabled || staffCan("intake");
  const canDispatch = !ops.enabled || staffCan("dispatch");
  const canCall = canDispatch && staffCan('queue');
  const [readyLabel, releasedLabel, callLabel, calledLabel, retryCall] = {
    vi: ['Phòng sẵn sàng', 'Bác sĩ đã khám xong', 'Gọi số', 'Đã gọi', 'Chưa xác nhận lượt gọi. Kiểm tra lại bảng trước khi thử lại.'],
    en: ['Rooms ready', 'Consultation finished', 'Call', 'Called', 'Call not confirmed. Check the board before retrying.'],
    fr: ['Salles disponibles', 'Consultation terminée', 'Appeler', 'Appelé', 'Appel non confirmé. Vérifiez la file.'],
    es: ['Salas disponibles', 'Consulta terminada', 'Llamar', 'Llamado', 'Llamada sin confirmar. Revise la cola.'],
    hi: ['कक्ष तैयार', 'परामर्श पूरा हुआ', 'बुलाएँ', 'बुलाया गया', 'पुष्टि नहीं हुई। कतार जाँचें।'],
    zh: ['空闲诊室', '看诊结束', '叫号', '已叫号', '叫号未确认，请先检查队列。'],
  }[locale];
  const [pendingLabel, nextLabel, assignmentHint, emptyCallHint] = {
    vi: ['Phiếu chờ', 'Gọi số tiếp theo', 'Phân phòng chỉ đưa người bệnh vào hàng chờ, không tự động gọi số.', 'Nút gọi sẽ hiện khi phòng sẵn sàng và có người bệnh đang chờ.'],
    en: ['Pending tickets', 'Call next', 'Assigning a room adds the patient to its queue. It does not call them.', 'The call button appears when a room is ready and a patient is waiting.'],
    fr: ['Tickets en attente', 'Appeler le suivant', 'Attribuer une salle ajoute le patient à la file sans l’appeler.', 'Le bouton d’appel apparaît quand une salle est prête et qu’un patient attend.'],
    es: ['Turnos pendientes', 'Llamar al siguiente', 'Asignar una sala añade al paciente a la cola sin llamarlo.', 'El botón para llamar aparece cuando la sala está lista y hay un paciente esperando.'],
    hi: ['लंबित टिकट', 'अगले को बुलाएँ', 'कक्ष आवंटित करने से मरीज़ कतार में जुड़ता है। उसे अपने आप नहीं बुलाया जाता।', 'कक्ष तैयार होने और मरीज़ के प्रतीक्षा में होने पर बुलाने का बटन दिखेगा।'],
    zh: ['待分配号票', '叫下一位', '分配诊室只会将患者加入候诊队列，不会自动叫号。', '诊室就绪且有患者候诊时，会显示叫号按钮。'],
  }[locale];
  const canPrioritize = staffCan("priority");

  const department = ops.enabled ? ops.department_code ?? '' : null;
  const [service, selectService] = useState(department ?? "general");
  function setService(code: string) {
    if (department === null && isKnownService(code)) rememberRoomFilter(code);
    selectService(code);
  }
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('service');
    if (department === null && requested && isKnownService(requested)) selectService(requested);
  }, [department]);
  // Browsing the dispatch board must not change an unfinished intake.
  const [intakeService, setIntakeService] = useState(department ?? "general");
  const [queues, setQueues] = useState<DispatchQueues>({});
  const canSeeTickets = canDispatch || canIntake;
  const vi = locale === "vi";
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [awaiting, setAwaiting] = useState<ReceptionVisit[]>([]);
  const [suggestions, setSuggestions] = useState<TransferSuggestion[]>([]);
  const [loading, setLoading] = useState(canSeeTickets);
  const [query, setQuery] = useState("");
  const [expired, setExpired] = useState(false);
  const lastGood = useRef(0);
  const intakeRetry = useRef<{ payload: string; key: string } | null>(null);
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
  const needsReview = priority !== "regular" && (!confirmed || !canPrioritize);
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
  const [transferVisitRow, setTransferVisitRow] = useState<DispatchTicket | null>(null);

  const inFlight = useRef<{ service: string; seq: number } | null>(null);
  const refreshSeq = useRef(0);
  const busyRef = useRef(false);

  const refresh = useCallback(async (force = false) => {
    if (!canSeeTickets) return;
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
      // Do not hide a new ticket when the room service or suggestions fail.
      const [tickets, board] = await Promise.allSettled([
        listAwaiting(), canDispatch ? dispatchBoard(svc) : Promise.resolve(null),
      ]);
      if (seq !== refreshSeq.current) return;
      if (tickets.status === "fulfilled") setAwaiting(tickets.value);
      if (board.status === "fulfilled" && board.value) {
        setSnapshot(board.value.snapshot);
        setQueues(board.value.queues);
      }
      if (tickets.status === "rejected") throw tickets.reason;
      if (board.status === "rejected") throw board.reason;
      if (canDispatch) void getTransferSuggestions(svc).then(data => {
        if (seq === refreshSeq.current) setSuggestions(data.suggestions);
      }).catch(() => { if (seq === refreshSeq.current) setSuggestions([]); });
      setLoadError(null);
      lastGood.current = Date.now();
      setExpired(!navigator.onLine);
      setLastRefreshed(new Date());
    } catch (err) {
      if (seq === refreshSeq.current) {
        // Keep the last snapshot readable, never writable after a failed poll.
        setExpired(true);
        const failure = classifyFailure(err, "reception.errorRoomQueues");
        if (failure) setLoadError(failureText(failure, t).body);
      }
    } finally {
      if (inFlight.current?.seq === seq) inFlight.current = null;
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, [canDispatch, canSeeTickets, service, t]);

  useEffect(() => {
    if (!canSeeTickets) return;
    refreshSeq.current += 1;
    inFlight.current = null;
    void refresh();
    const timer = setInterval(() => {
      if (lastGood.current && Date.now() - lastGood.current > 15000) setExpired(true);
      if (!document.hidden) void refresh();
    }, 3000);
    const offline = () => { setExpired(true); };
    const onVisibility = () => {
      if (!document.hidden) {
        if (Date.now() - lastGood.current > 15000) setExpired(true);
        void refresh(true);
      }
    };
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    window.addEventListener("online", onVisibility);
    return () => {
      refreshSeq.current += 1;
      inFlight.current = null;
      clearInterval(timer);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
      window.removeEventListener("online", onVisibility);
    };
  }, [canSeeTickets, refresh]);

  const search = normalizeSearch(query);
  const labels = searchCopy[locale];
  const matches = (visit: DispatchTicket) => {
    if (!search) return true;
    if (/^id\s*\d+$/.test(search)) return visit.id === Number(search.slice(2));
    if (/^#?\d+$/.test(search)) return visit.token_number === Number(search.replace("#", ""));
    return normalizeSearch(visit.name).includes(search);
  };
  const [onlyService, setOnlyService] = useState(false);
  const sameService = awaiting.filter(v => v.service === service);
  const visibleAwaiting = (onlyService ? sameService : awaiting).filter(matches);
  const candidates = sameService.filter(matches);
  const [deskRole, pickTicket, noTicket] = {
    vi: ['Lễ tân · Điều phối', 'Chọn vé cho phòng', 'Không có vé phù hợp đang chờ phân phòng'],
    en: ['Reception · Dispatch', 'Choose ticket for room', 'No matching tickets awaiting assignment'],
    es: ['Recepción · Asignación', 'Elegir turno para la sala', 'No hay turnos coincidentes por asignar'],
    fr: ['Accueil · Affectation', 'Choisir un ticket pour la salle', 'Aucun ticket correspondant à affecter'],
    hi: ['स्वागत · आवंटन', 'कक्ष के लिए टिकट चुनें', 'आवंटन के लिए कोई मिलान वाला टिकट नहीं'],
    zh: ['前台 · 分诊', '选择候诊号分配至诊室', '没有匹配的待分配号票'],
  }[locale];
  const selectedVisit =
    visibleAwaiting.find((v) => v.id === selectedVisitId) ??
    (transferVisitRow && transferVisitRow.id === selectedVisitId ? transferVisitRow : null);

  async function handleIntake(event: React.FormEvent) {
    event.preventDefault();
    if (!canIntake || busyRef.current || needsReview) return;
    const contact = emailOnly ? phone.trim() : patientPhone(phone, country);
    if (!contact || !name.trim()) {
      setBanner({ text: t(!contact && !emailOnly ? "verify.errorPhone" : "reception.errorIssue"), kind: "error" });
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
      const payload = {
        name: name.trim(),
        age: ageNumber,
        ...(emailOnly ? { email: contact } : { phone: contact }),
        ...(additionalMember ? { additional_member: true } : {}),
        service: intakeService,
        priority,
      };
      // A lost response is not proof of failure. Retry the exact same submission
      // with its original key; keep it in this desk session only.
      const serialized = JSON.stringify(payload);
      if (intakeRetry.current?.payload !== serialized) {
        intakeRetry.current = { payload: serialized, key: idempotencyKey("intake") };
      }
      const created = await createVisit(payload, intakeRetry.current.key);
      intakeRetry.current = null;
      setQuery("");
      setBanner({
        text: t("reception.issued", { token: created.token_number, name: created.name }),
        kind: "success",
      });
      resetMove();
      setSelectedVisitId(created.status === "awaiting_assignment" ? created.id : null);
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
    if (!canDispatch || !selectedVisit || selectedVisit.service !== service || busyRef.current || !canWriteBoard() || !room.eligible || transferVisitRow) return;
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

  async function handleCancel(visit: DispatchTicket) {
    if (!canDispatch || busyRef.current || !canWriteBoard()) return;
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      const updated = await cancelVisit(visit.id, visit);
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

  function startTransfer(visit: DispatchTicket) {
    if (!snapshot || !canWriteBoard()) return;
    const from = snapshot.rooms.find((r) => r.room_id === visit.room_id) ?? null;
    if (!from || visit.status !== "waiting" || busyRef.current) return;
    if (visit.service) setService(visit.service);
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
    if (!canDispatch || !transferVisitRow || !transferFrom || busyRef.current || !canWriteBoard() || !transferValid || !room.eligible) return;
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
        expected_assignment_id: transferVisitRow.assignment_id ?? undefined,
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
    if (!source || !target?.eligible || !canWriteBoard()) return;
    if (!canDispatch || busyRef.current) return;
    setQuery(""); setSuggested(suggestion); setReceipt(null); focusMove();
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

  const stale = expired || Boolean(loadError) || snapshot?.service !== service;
  const canWriteBoard = useCallback(() => {
    if (!stale && navigator.onLine && Date.now() - lastGood.current <= 15000) return true;
    setExpired(true);
    void refresh(true);
    return false;
  }, [refresh, stale]);
  const ready = canCall && snapshot?.service === service ? snapshot.rooms.filter(r =>
    r.eligible && r.position_status === 'ready' && !r.called_token && !r.consulting_token &&
    queues[r.room_id]?.[0]?.assignment_id && queues[r.room_id][0].service === service
  ).sort((a, b) => Number(Boolean(b.awaiting_desk)) - Number(Boolean(a.awaiting_desk))) : [];

  async function callNext(room: RoomSummary) {
    if (busyRef.current || !ready.includes(room) || !canWriteBoard()) return;
    const next = queues[room.room_id][0];
    busyRef.current = true;
    setBusy(true);
    setBanner(null);
    try {
      const result = await callFromDesk(room, next);
      if (result.status !== 'called' || result.assignment_id !== next.assignment_id) throw new Error();
      setBanner({ kind: 'success', text: calledLabel + ' #' + result.token_number + ' → ' + room.code });
    } catch {
      setBanner({ kind: 'error', text: retryCall });
    } finally {
      await refresh(true);
      busyRef.current = false;
      setBusy(false);
    }
  }
  const transferValid = transferFrom && transferVisitRow && snapshot?.rooms.some(r =>
    r.room_id === transferFrom.room_id && r.room_version === transferFrom.room_version) &&
    queues[transferFrom.room_id]?.some(v => v.status === "waiting" && v.id === transferVisitRow.id &&
      v.token_number === transferVisitRow.token_number && v.assignment_id === transferVisitRow.assignment_id);
  const allRooms = snapshot?.service === service ? snapshot.rooms : [];
  const steps = [
    { id: 'desk-pending', label: pendingLabel, count: expired || loadError || loading ? null : awaiting.length },
    ...(canDispatch ? [{ id: 'desk-rooms', label: t('reception.chooseRoom'), count: stale ? null : snapshot?.eligible_rooms.length }] : []),
    ...(canCall ? [{ id: 'desk-call', label: nextLabel, count: stale ? null : ready.length }] : []),
  ];

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen scroll-mt-24 bg-[#f8fafc] text-ink">
      <header className="relative top-0 z-50 lg:sticky border-b border-border/80 bg-surface/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              {t("reception.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("reception.title")}</h1>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2 text-xs font-semibold text-ink-subtle">
            {canSeeTickets && !expired && !loadError && lastRefreshed && <span className="hidden sm:inline">
              {t("reception.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
            </span>}
            {canSeeTickets && <button type="button" disabled={busy} onClick={() => void refresh(true)} className="min-h-11 rounded-lg bg-blue-50 px-3 font-bold text-info hover:bg-blue-100 disabled:opacity-50">↻ {t("common.refresh")}</button>}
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

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 space-y-8" aria-busy={busy || loading}>
        <PortalNavigation />
        {canSeeTickets && <nav data-desk-steps aria-label={t('reception.title')} className="rounded-2xl border border-border bg-surface p-3">
          <ol className="flex flex-wrap gap-2">
            {steps.map(({ id, label, count }, index) => (
              <li key={id} className="min-w-0 flex-1 basis-48">
                <a href={`#${id}`} className="focus-ring flex min-h-11 items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-900 hover:bg-blue-100">
                  {steps.length > 1 && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-700 text-xs text-white">{index + 1}</span>}
                  {label}
                  <span className="ml-auto rounded-lg bg-white px-2 tabular-nums">{count ?? '…'}</span>
                </a>
              </li>
            ))}
          </ol>
          {canDispatch && <p className="mt-2 px-1 text-sm text-ink">{assignmentHint}</p>}
        </nav>}
        <OperationsDesk onDutyChange={() => void refresh(true)} />
        {staffCan("intake") && <TicketScanner />}
        {staffCan("intake") && <AppointmentDesk />}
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

        <div role="status" className="sr-only">{!stale && ready.map(r => r.code + ' ' + callLabel + ' #' + queues[r.room_id][0].token_number).join(', ')}</div>
        {canCall && <section id="desk-call" tabIndex={-1} className="scroll-mt-24 rounded-2xl border border-emerald-600 bg-surface p-4">
          <h2 className="mb-2 font-bold text-ink">{nextLabel} · {readyLabel} ({stale ? '…' : ready.length})</h2>
          {stale ? <p className="text-sm text-ink">{loading ? t('common.loadingEllipsis') : t('state.staleTitle')}</p>
            : ready.length === 0 && <p data-desk-call-empty className="text-sm text-ink">{emptyCallHint}</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ready.map(r => <div key={r.room_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted p-3">
              <div><strong>{r.code}</strong>{r.awaiting_desk && <p className="text-xs font-semibold text-success">{releasedLabel}</p>}</div>
              <button type="button" data-desk-call={r.code} disabled={busy || stale}
                aria-label={callLabel + ' #' + queues[r.room_id][0].token_number + ' → ' + r.code}
                onClick={() => void callNext(r)} className="focus-ring min-h-12 rounded-xl bg-emerald-700 px-4 font-bold text-white disabled:opacity-40">
                {callLabel} #{queues[r.room_id][0].token_number}
              </button>
            </div>)}
          </div>
        </section>}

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

        {(loadError || expired) && snapshot && (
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
          {canIntake && <section id="reception-intake" tabIndex={-1} className="scroll-mt-24 min-w-0 lg:col-span-4 rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm h-fit">
            <h2 className="text-sm font-black text-slate-950">{t("reception.issueToken")}</h2>
            <p className="mt-1 text-xs text-ink-subtle">
              {t("reception.issueHint")}
            </p>
            <form onChange={e => { if (e.target.id !== "confirm-intake-priority") setConfirmed(false); }} onSubmit={handleIntake} className="mt-5 space-y-4">
              <fieldset disabled={busy} className="min-w-0 space-y-4">
              <div>
                <label htmlFor="reception-name" className="text-xs font-bold text-slate-700">
                  {t("reception.patientName")}
                </label>
                <input
                  id="reception-name"
                  name="name"
                  value={name}
                  onChange={(e) => { setName(e.target.value); setAdditionalMember(false); }}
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
                    onChange={(e) => { setAge(e.target.value); setAdditionalMember(false); }}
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
                    disabled={!canPrioritize || busy}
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
              {emailOnly ? <label className="block text-sm font-semibold">Email
                <input type="email" required autoComplete="off" value={phone} disabled={busy}
                  onChange={e => { setPhone(e.target.value); setAdditionalMember(false); }}
                  className="mt-2 w-full rounded-xl border border-border bg-surface px-3 py-3 text-base" />
              </label> : <PhoneField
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
              />}
              <label className="flex min-h-11 items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  name="additional_member"
                  className="mt-0.5 size-4 shrink-0 accent-blue-700"
                  checked={additionalMember}
                  disabled={busy}
                  onChange={(event) => setAdditionalMember(event.target.checked)}
                />
                {emailOnly ? emailConsent[locale] : familyConsent[locale]}
              </label>
              <div>
                <label htmlFor="reception-service" className="text-xs font-bold text-slate-700">
                  {t("admin.colService")}
                </label>
                <select
                  id="reception-service"
                  name="service"
                  value={intakeService}
                  onChange={(e) => setIntakeService(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {department !== null ? <option value={department}>{department}</option> : SERVICE_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {t(o.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              {canPrioritize && priority !== "regular" && <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
                <input id="confirm-intake-priority" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
                {reviewCopy[locale][1]}
              </label>}
              </fieldset>
              <button
                type="submit"
                disabled={busy || needsReview || !name.trim()}
                className="w-full rounded-xl bg-blue-600 py-3 text-xs font-bold text-white shadow-md shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? t("reception.working") : t("reception.issueButton")}
              </button>
            </form>
          </section>}

          {canSeeTickets && <section className={canIntake ? "min-w-0 lg:col-span-8 space-y-6" : "min-w-0 lg:col-span-12 space-y-6"}>
            <div id="desk-pending" tabIndex={-1} className="scroll-mt-24 rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-slate-950" aria-live="polite">
                    {t("reception.awaitingTitle", { n: awaiting.length })}
                  </h2>
                  <p className="mt-1 text-xs text-ink-subtle">
                    {canDispatch ? t("reception.awaitingHint") : vi ? "Chỉ xem. Cần quyền điều phối để phân phòng." : "View only. Dispatch permission required to assign rooms."}
                  </p>
                </div>
                <label className="grid w-full min-w-0 gap-1 sm:w-auto text-xs font-bold text-slate-700">
                  {t("admin.colService")}{" "}
                  <select
                    aria-label={t("reception.serviceFilterAria")}
                    value={service}
                    onChange={(e) => { resetMove(); setService(e.target.value); }}
                    className="w-full min-w-0 min-h-11 rounded-lg border border-border px-2 py-1.5 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                  >
                    {department !== null ? <option value={department}>{department}</option> : SERVICE_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {t(o.labelKey)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-2">
                <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
                  {labels[0]}
                  <input type="search" autoComplete="off" maxLength={120} disabled={busy}
                    placeholder={labels[1]} value={query} onChange={e => { setQuery(e.target.value); resetMove(); }}
                    className="min-h-11 min-w-0 rounded-xl border border-border bg-surface px-3 text-ink" />
                </label>
                {query && <button type="button" className="min-h-11 font-semibold text-info" disabled={busy}
                  onClick={() => { setQuery(""); resetMove(); }}>{labels[3]}</button>}
              </div>
              {department === null && <button type="button" data-filter-service aria-pressed={onlyService}
                onClick={() => { resetMove(); setOnlyService(!onlyService); }} disabled={busy}
                className="focus-ring mt-2 min-h-11 rounded-xl border border-border px-3 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-on-primary">
                {({vi:'Chỉ khoa đang chọn',en:'Selected department only',fr:'Service sélectionné uniquement',es:'Solo este servicio',hi:'केवल चुना विभाग',zh:'仅显示当前科室'})[locale]} · {sameService.length}/{awaiting.length}
              </button>}
              {search && <p role="status" className="mt-2 text-sm">{visibleAwaiting.length} / {awaiting.length}</p>}
              {loading && !snapshot ? (
                <div role="status" aria-busy="true" aria-live="polite" className="py-4 space-y-3">
                  <span className="sr-only">{t("reception.loadingQueue")}</span>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-12 animate-pulse motion-reduce:animate-none rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : loadError && !awaiting.length ? null : visibleAwaiting.length === 0 ? (
                <p className="py-10 text-center text-xs text-ink-subtle">
                  {search ? labels[2] : t("reception.awaitingEmpty")}
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-slate-100">
                  {visibleAwaiting.map((visit) => {
                    const priorityKey = PRIORITY_KEYS[visit.priority ?? "regular"];
                    const priorityLabel = priorityKey ? t(priorityKey) : visit.priority ?? "regular";
                    return (
                    <li key={visit.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          resetMove();
                          setSelectedVisitId(visit.id);
                          if (visit.service) setService(visit.service);
                        }}
                        disabled={!canDispatch || busy || stale}
                        data-ticket-id={visit.id}
                        aria-pressed={selectedVisitId === visit.id}
                        className={`min-h-11 min-w-0 w-full sm:w-auto max-w-full focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-xl px-3 py-2 text-left text-sm font-bold [overflow-wrap:anywhere] ${
                          selectedVisitId === visit.id
                            ? "bg-blue-600 text-white"
                            : "bg-canvas text-ink hover:bg-surface-muted"
                        }`}
                      >
                        #{visit.token_number} {visit.name}
                        <span className={selectedVisitId === visit.id ? " text-white" : " text-ink-subtle"}>
                          {" "}
                          · {visit.service ?? service} · ID {visit.id}
                        </span>
                      </button>
                      <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-ink-subtle">
                        {t("reception.visitMeta", {
                          priority: priorityLabel,
                          time: visit.created_at ? formatClock(/[zZ]|[+-]\d\d:\d\d$/.test(visit.created_at) ? visit.created_at : visit.created_at + "Z") + " ICT" : "—",
                        })}
                        {canDispatch && visit.status === "awaiting_assignment" && (!ops.enabled || staffCan("queue")) && <CancelControl key={String(stale)} visit={visit} busy={busy || stale} onConfirm={(v) => void handleCancel(v)} />}
                      </span>
                    </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {canDispatch && <div id="desk-rooms" tabIndex={-1} className="scroll-mt-24 rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
              <h2 className="text-sm font-black text-slate-950">
                {deskRole} · {t("reception.chooseRoom")}
              </h2>
              {!stale && !transferVisitRow && <p className="mt-2 text-sm font-semibold" role="status">
                {pendingLabel}: {candidates.length} · {allRooms.filter(r => r.eligible).length}/{allRooms.length} {t('rooms.status.ready')}
                {search && <button type="button" className="ml-3 min-h-11 underline" onClick={() => { setQuery(''); resetMove(); }}>{labels[3]}</button>}
              </p>}
              <p className="mt-1 min-w-0 text-xs text-ink-subtle [overflow-wrap:anywhere]">
                {selectedVisit && !transferVisitRow
                  ? t("reception.forToken", { token: selectedVisit.token_number, name: selectedVisit.name })
                  : transferVisitRow ? t("reception.selectVisitFirst") : candidates.length ? pickTicket : noTicket}{" "}
                {!stale && snapshot?.recommended_room_code &&
                  t("reception.recommendedNow", { code: snapshot.recommended_room_code })}
              </p>

              {!stale && snapshot && !snapshot.eligible_rooms.length && (
                <p role="status" data-no-ready-room className="mt-3 rounded-xl border border-border bg-canvas p-3 text-sm text-ink">
                  {vi ? "Chưa có phòng nhận lượt cho dịch vụ này. Kiểm tra khoa, dịch vụ, ca đang mở và xác nhận người trực. Không cần cấp vé mới." : "No room is accepting this service. Check department, service, open shift and staff check-in. Keep the existing ticket."}
                </p>
              )}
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
                    const isRecommended = !stale && snapshot?.recommended_room_code === room.code;
                    const isSource = transferFrom?.room_id === room.room_id;
                    const statusKey = ROOM_STATUS_KEYS[room.position_status];
                    const statusLabel = statusKey ? t(statusKey) : room.position_status;
                    return (
                      <div
                        key={room.room_id} data-dispatch-room={room.code}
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
                        <p className="mt-2 text-xs font-semibold tabular-nums">{vi ? "Đang gọi" : "Called"}: {room.called_token ? "#" + room.called_token : "—"} · {vi ? "Đang khám" : "Consulting"}: {room.consulting_token ? "#" + room.consulting_token : "—"}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {room.eligible && !transferVisitRow && candidates.length > 0 && (
                            <select data-room-ticket={room.code} aria-label={pickTicket + ' ' + room.code}
                              disabled={busy || stale} value={selectedVisit?.id ?? ''}
                              onChange={e => {
                                const id = Number(e.target.value);
                                resetMove();
                                if (candidates.some(v => v.id === id)) setSelectedVisitId(id);
                              }}
                              className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-emerald-700 px-3 text-sm font-bold text-white disabled:opacity-40">
                              <option value="">{pickTicket} {room.code} ({candidates.length})</option>
                              {candidates.map(v => <option key={v.id} value={v.id}>
                                #{v.token_number} · {v.name} · {t(PRIORITY_KEYS[v.priority ?? 'regular'] ?? PRIORITY_KEYS.regular)}
                              </option>)}
                            </select>
                          )}
                          {(!room.eligible || selectedVisit || !candidates.length) && <button
                            type="button"
                            disabled={busy || stale || !room.eligible || !selectedVisit || selectedVisit.service !== service || !!transferVisitRow || isSource}
                            onClick={() => void handleAssign(room)}
                            className="min-h-11 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:bg-surface-muted disabled:text-ink-muted"
                          >
                            {t("reception.sendHere")}{selectedVisit && !transferVisitRow && ' #' + selectedVisit.token_number + ' → ' + room.code}
                          </button>}
                          {!!queues[room.room_id]?.length && <a href="#desk-move" className="self-center text-xs font-bold underline">{vi ? "Xem lượt để chuyển" : "View transfers"}</a>}
                          {!room.eligible && <RoomDutyHint room={room} serviceFilter />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>}
          </section>}
        </div>

        {canDispatch && <section className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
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
                    disabled={busy || stale}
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
        </section>}

        {canDispatch && <section className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
          <h2 id="desk-move" tabIndex={-1} className="scroll-mt-24 text-sm font-black text-ink">{t("reception.transferWaitingTitle")}</h2>
          <p className="mt-1 text-xs text-ink-subtle">
            {t("reception.transferWaitingHint")}
          </p>
          {receipt && <TransferReceipt key={receipt.assignment} receipt={receipt} />}
          {suggested && <SourceFilter code={suggested.source_room_code} clear={resetMove} />}
          {transferFrom && transferVisitRow && <DeskTransfer key={transferVisitRow.id}
            source={transferFrom} visit={transferVisitRow} rooms={allRooms}
            suggested={suggested?.target_room_code} busy={busy || stale || !transferValid}
            confirm={handleTransfer} cancel={resetMove} />}
          {transferVisitRow && !transferValid && <p role="alert">{t("reception.errorTransfer")} <button type="button" onClick={resetMove}>{t("common.dismiss")}</button></p>}
          <WaitingTransfers
            key={String(stale)}
            queues={queues}
            matches={matches}
            searchEmpty={search ? labels[2] : undefined}
            filter={suggested?.source_room_code}
            snapshot={snapshot}
            loading={loading}
            busy={busy || stale}
            onTransfer={startTransfer}
            onCancel={ops.enabled ? undefined : (v) => void handleCancel(v)}
          />
        </section>}
      </div>
      </main>
    </>
  );
}

function WaitingTransfers({
  matches,
  searchEmpty,
  queues,
  filter,
  snapshot,
  loading,
  busy,
  onTransfer,
  onCancel,
}: {
  matches: (visit: DispatchTicket) => boolean;
  searchEmpty?: string;
  queues: DispatchQueues;
  filter?: string;
  snapshot: RoomSnapshot | null;
  loading: boolean;
  busy: boolean;
  onTransfer: (visit: DispatchTicket) => void;
  onCancel?: (visit: DispatchTicket) => void;
}) {
  const { t } = useI18n();
  if (!snapshot) return <p>{loading ? t("common.loadingEllipsis") : t("reception.errorRoomQueues")}</p>;
  const withWaiting = snapshot.rooms.filter((room) => (!filter || room.code === filter) && (queues[room.room_id] ?? []).some((v) => v.status === "waiting" && matches(v)));

  if (withWaiting.length === 0) {
    return <p className="mt-4 text-xs text-ink-subtle">{searchEmpty ?? t("reception.noWaitingAnywhere")}</p>;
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
              .filter((v) => v.status === "waiting" && matches(v))
              .map((visit) => (
                <li key={visit.assignment_id ?? visit.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">
                    #{visit.token_number} {visit.name} · ID {visit.id}
                  </span>
                  <span className="flex min-w-0 flex-wrap gap-1.5">
                    <button type="button" disabled={busy} onClick={() => onTransfer(visit)}
                      className="min-h-11 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-bold text-info hover:bg-blue-100 disabled:opacity-50">
                      {t("reception.transferAction")}
                    </button>
                    {onCancel && <CancelControl visit={visit} busy={busy} onConfirm={onCancel} />}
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
  visit: DispatchTicket;
  busy: boolean;
  onConfirm: (visit: DispatchTicket) => void;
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
      className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3"
    >
      <span className="min-w-0 basis-full font-semibold text-ink [overflow-wrap:anywhere]">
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

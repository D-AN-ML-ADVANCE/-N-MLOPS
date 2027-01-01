"use client";

import OperationsDesk from "@/components/OperationsDesk";
import { operationCopy, type OperationContext } from "@/components/OperationContext";

import PortalGuard, { PortalNavigation, usePortalOperations } from "@/lib/PortalGuard";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiUrl, fetchWithTimeout, isAbortError, isTimeoutError } from "@/lib/api";
import { classifyFailure } from "@/lib/fetch-state";
import { formatClock } from "@/lib/format";
import { signOutPortalSession, portalFetch, usePortalSession } from "@/lib/auth";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { DEPARTMENT_KEYS, patientEmailOnly, useI18n } from "@/lib/i18n";

import { PriorityReview, reviewCopy } from "./PriorityReview";
import { Aftercare, Pharmacy, type Save } from "./Aftercare";
import { CareSend, CareWorklist, useCareLabels, type Visit } from "./Care";

type Patient = {
  id: number;
  name: string;
  age: number;
  phone: string;
  department: string;
  token_number: number;
  status: "waiting" | "called" | "consulting" | "completed" | "skipped" | "cancelled" | string;
  assigned_room_code?: string | null;
  symptoms: string | null;
  priority: "emergency" | "elderly" | "pregnant" | "follow_up" | "regular" | string;
};

const DEPARTMENTS = [
  { id: "cardiology", name: "Cardiology", doctor: "Dr. Sharma", room: "Room 204" },
  { id: "general", name: "General Medicine", doctor: "Dr. Singh", room: "Room 101" },
  { id: "orthopedics", name: "Orthopedics", doctor: "Dr. Kapoor", room: "Room 302" },
  { id: "dental", name: "Dental", doctor: "Dr. Mehta", room: "Room 108" },
  { id: "neurology", name: "Neurology", doctor: "Dr. Verma", room: "Room 401" },
  { id: "gastro", name: "Gastroenterology", doctor: "Dr. Malhotra", room: "Room 205" },
];

const DEPARTMENTS_FALLBACK_PLACEHOLDER = "—";

// Display one capitalised status label everywhere in the console instead of
// mixing raw lowercase (badges/history) with toUpperCase().
function formatStatus(status: string): string {
  if (!status) return DEPARTMENTS_FALLBACK_PLACEHOLDER;
  return status.charAt(0).toUpperCase() + status.slice(1);
}

// Employee identity + on-duty doctor share one slot; when both are the same
// person (or the session name is absent) show the doctor once.
function identityLabel(primary: string | undefined, fallback: string): string {
  const p = (primary || "").trim();
  const f = (fallback || "").trim();
  if (!p) return f || DEPARTMENTS_FALLBACK_PLACEHOLDER;
  if (!f || p === f) return p;
  return `${p} • ${f}`;
}

type DoctorData = {
  id: number;
  name: string;
  specialization: string | null;
  room_number: string;
  is_available: boolean;
  availability_version: number;
  department_id: number;
  department_name: string;
  department_code: string;
};

type DepartmentData = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
};

function showPatientPhone(phone: string) {
  return !patientEmailOnly && !!phone && !/^\s*em_/i.test(phone);
}

export default function DoctorPortalPage() {
  return <PortalGuard access="staff"><GuardedWorkspace /></PortalGuard>;
}

function GuardedWorkspace() {
  const ops = usePortalOperations();
  return ops ? <Workspace ops={ops} /> : null;
}

function Workspace({ ops }: { ops: OperationContext }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  // Localized department label: known department codes come from the shared
  // DEPARTMENT_KEYS map; unknown codes keep the API-provided name.
  const deptLabel = (code: string | null | undefined, fallback: string) =>
    code && DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : fallback;
  const session = usePortalSession();
  const staffCan = (capability: string) => ops.role === "staff" && (!ops.enabled || ops.capabilities.includes(capability));
  const canQueue = !ops.enabled || staffCan("queue");
  const canConsult = staffCan("doctor");
  const canComplete = staffCan("doctor");
  const canReadPatients = canQueue || canConsult || staffCan("priority") || staffCan("dispatch") || staffCan("intake");
  const [chosenDept, setSelectedDept] = useState("cardiology");
  const [departments, setDepartments] = useState<DepartmentData[]>([]);
  const selectedDept = ops.enabled
    ? departments.find(d => d.id === ops.department_id && d.is_active)?.code ?? ""
    : chosenDept;
  const [doctors, setDoctors] = useState<DoctorData[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  // Inline confirmation for the one-way queue transitions (skip/complete),
  // replacing the native browser confirm dialog. One open at a time, focus returns to
  // the trigger button on cancel.
  const [confirmTarget, setConfirmTarget] = useState<{
    patientId: number;
    action: "skip" | "complete";
  } | null>(null);
  const confirmTriggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmDismissRef = useRef<HTMLButtonElement | null>(null);
  // The trigger unmounts while the inline confirmation is shown, so focus moves to
  // the safe option (Cancel) on open instead of dropping to <body>.
  useEffect(() => {
    if (confirmTarget) confirmDismissRef.current?.focus();
  }, [confirmTarget]);
  // Synchronous single-flight guard: `actionLoading` is React state and stays
  // stale until the next render, so a fast double click / Enter could fire two
  // queue mutations (e.g. Call Next calls two patients). The ref flips in the
  // same tick as the click, before any await.
  const actionInFlightRef = useRef(false);
  // Single polite announcement for the Call Next transition; empty otherwise so
  // nothing is announced on ordinary re-renders/polls.
  const [callAnnouncement, setCallAnnouncement] = useState("");
  // Submit failures move focus to the feedback banner (role=alert + id).
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" | "info"; code?: "refresh" } | null>(null);
  const [activeTab, setActiveTab] = useState<"waiting" | "history">("waiting");
  // Starts empty: rendering `new Date()` during SSR guarantees a mismatch.
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  // Load departments and doctors on mount
  useEffect(() => {
    if (!canReadPatients) return;
    const fetchMeta = async () => {
      try {
        const [deptRes, docRes] = await Promise.all([
          fetchWithTimeout(apiUrl("/departments")),
          canConsult ? fetchWithTimeout(apiUrl("/doctors")) : null,
        ]);
        if (deptRes.ok) {
          const deptData: DepartmentData[] = await deptRes.json();
          if (deptData.length > 0) setDepartments(deptData);
        }
        if (docRes?.ok) {
          const docData: DoctorData[] = await docRes.json();
          setDoctors(docData);
        }
      } catch (err) {
        // Unmount/navigation aborts are expected; do not surface an error.
        if (isAbortError(err)) return;
        console.error("Meta fetch error:", err);
        if (isTimeoutError(err)) {
          setMessage({
            text: t("doctor.errorMetaTimeout"),
            type: "error",
          });
        }
      }
    };
    fetchMeta();
  }, [canReadPatients, canConsult, t]);

  const deptList = ops.enabled ? departments.filter(d => d.id === ops.department_id && d.is_active).map(d => ({ id: d.code, name: d.name })) : departments.length > 0
    ? departments.map(d => ({ id: d.code, name: d.name }))
    : DEPARTMENTS.map(d => ({ id: d.id, name: d.name }));

  const departmentDoctor = doctors.find(
    (d) => d.department_code === selectedDept && (!ops.enabled || (canConsult && d.id === ops.doctor_id && d.department_id === ops.department_id))
  );

  const currentOpd = {
    id: selectedDept,
    name: (() => {
      const fromApi = departments.find(d => d.code === selectedDept);
      if (fromApi) return deptLabel(fromApi.code, fromApi.name);
      const fallbackDept = DEPARTMENTS.find(d => d.id === selectedDept);
      return fallbackDept
        ? deptLabel(fallbackDept.id, fallbackDept.name)
        : DEPARTMENTS_FALLBACK_PLACEHOLDER;
    })(),
    // Doctor and room come only from the database. While the department list
    // is loading (or a department has no doctor assigned) the header shows a
    // neutral placeholder instead of the sample constants' names, which read
    // as if "Dr. Sharma, Room 204" ran every department.
    doctor: departmentDoctor ? `${departmentDoctor.name} · #${departmentDoctor.id}` : t("doctor.fallbackDoctor"),
    room: departmentDoctor?.room_number || t("doctor.fallbackRoom"),
  };

  const assignedDoctor = departmentDoctor;
  const canSetAvailability = canConsult;
  const isDoctorAvailable = assignedDoctor ? assignedDoctor.is_available : true;

  const handleToggleAvailability = async (): Promise<boolean> => {
    if (!canSetAvailability || !assignedDoctor || actionLoading || actionInFlightRef.current) return false;
    actionInFlightRef.current = true;
    setActionLoading(true);
    try {
      const res = await portalFetch(`/doctors/${assignedDoctor.id}/availability`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !assignedDoctor.is_available, expected_version: assignedDoctor.availability_version }),
      });
      if (res.status === 409) {
        setRetryAction(null);
        const refreshDoctors = async (): Promise<boolean> => {
          try {
            const response = await portalFetch("/doctors");
            if (!response.ok) throw new Error();
            setDoctors(await response.json());
            setMessage({ text: operationCopy[locale].conflict, type: "error" });
            setRetryAction(null);
            return true;
          } catch {
            setDoctors([]);
            setMessage({ text: t("doctor.errorAvailabilityUnreachable"), type: "error" });
            setRetryAction(() => refreshDoctors);
            return false;
          }
        };
        return await refreshDoctors();
      }
      if (res.ok) {
        const updated = await res.json().catch(() => null);
        if (updated?.id !== assignedDoctor.id || !Number.isInteger(updated.availability_version) || typeof updated.is_available !== "boolean") {
          setMessage({ text: t("doctor.errorAvailabilityUnconfirmed"), type: "error" });
          setRetryAction(() => handleToggleAvailability);
          return false;
        }
        setDoctors((prev) =>
          prev.map((d) => (d.id === updated.id ? { ...d, is_available: updated.is_available, availability_version: updated.availability_version } : d))
        );
        const statusLabel = updated.is_available
          ? t("doctor.statusAvailable")
          : t("doctor.statusOnBreak");
        setMessage({
          text: t("doctor.availabilitySet", {
            name: assignedDoctor.name,
            status: statusLabel,
          }),
          type: "info",
        });
        return true;
      } else {
        setMessage({
          text: t("doctor.errorAvailability"),
          type: "error",
        });
        setRetryAction(() => handleToggleAvailability);
        return false;
      }
    } catch (err) {
      console.error(err);
      setMessage({ text: t("doctor.errorAvailabilityUnreachable"), type: "error" });
      setRetryAction(() => handleToggleAvailability);
      return false;
    } finally {
      actionInFlightRef.current = false;
      setActionLoading(false);
    }
  };

  // --------------------------------------------------
  // FETCH PATIENTS FOR DEPARTMENT
  // --------------------------------------------------
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  // Patient count read inside fetchDepartmentPatients without adding
  // `patients` to its deps, which would restart the poll effect every poll.
  const patientCountRef = useRef(0);
  // Error recovery: the banner's Retry button re-runs the fetch/action that failed.
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryAction, setRetryAction] = useState<(() => Promise<boolean>) | null>(null);
  const retryInFlight = useRef(false);
  const recoveryFocusRef = useRef<HTMLHeadingElement | null>(null);

  const fetchDepartmentPatients = useCallback(async function fetchDepartmentPatientsImpl(): Promise<boolean> {
    if (!selectedDept || !canReadPatients || inFlight.current) return false;

    inFlight.current = true;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await portalFetch(`/patients?department=${encodeURIComponent(selectedDept)}&today=true`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Error ${response.status}`);
      }
      const data: Patient[] = await response.json();
      if (controller.signal.aborted) return false;
      setPatients(data);
      patientCountRef.current = data.length;
      setLastRefreshed(new Date());
      setMessage((prev) => (prev?.code === "refresh" ? null : prev));
      return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return false;
      console.error("Failed to fetch department patients:", err);
      const failure = classifyFailure(err, "doctor.errorRefresh");
      if (!failure) return false;
      // Surface a mid-operation API failure instead of silently keeping the
      // last good list, which staff would read as the current queue.
      setMessage({
        // Timeout gets the plain "taking too long" copy on first load; once a
        // list is on screen the stale banner (code: "refresh") carries it.
        text:
          failure.kind === "timeout" && patientCountRef.current === 0
            ? t("state.timeoutBody")
            : t("doctor.errorRefresh"),
        type: "error",
        code: "refresh",
      });
      setRetryAction(() => fetchDepartmentPatientsImpl);
      return false;
    } finally {
      if (abortRef.current === controller) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, [selectedDept, canReadPatients, t]);

  // Staff console is gated: employees sign in with their code + PIN.
  useEffect(() => {
    if (!canReadPatients || !selectedDept) return;
    fetchDepartmentPatients();

    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer === null) {
        timer = setInterval(fetchDepartmentPatients, 4000);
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
        fetchDepartmentPatients();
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
      // next effect run (StrictMode remount / department switch) is skipped
      // and the console shows stale data until the next poll.
      inFlight.current = false;
    };
  }, [fetchDepartmentPatients, canReadPatients, selectedDept]);

  // Action feedback moves focus to the banner (success and error) so the outcome
  // is announced and focus is not lost when the trigger unmounts; repeated
  // poll-refresh errors do not steal focus every 4 s.
  useEffect(() => {
    if (message && message.code !== "refresh") {
      feedbackRef.current?.focus();
    }
  }, [message]);

  // Single-flight retry: a double click while the first retry is pending must
  // not issue a second request. Focus returns to the queue heading on success
  // (preventScroll keeps the viewport where it was).
  async function retryLastError(): Promise<void> {
    if (retryInFlight.current) return;
    const actionToRetry = retryAction;
    if (!actionToRetry) return;
    retryInFlight.current = true;
    setRetryBusy(true);
    try {
      const ok = await actionToRetry();
      if (ok) recoveryFocusRef.current?.focus({ preventScroll: true });
    } finally {
      retryInFlight.current = false;
      setRetryBusy(false);
    }
  }

  // Derive Patient Subsets
  const [roomLabel, roomLink, handoff, callLock] = {
    en: ["Assigned to rooms (waiting or active)", "Open room queue", "Ask a staff doctor to complete this visit from their account.", "Resolve the current visit before calling another patient."],
    vi: ["Đã phân phòng (đang chờ hoặc đang xử lý)", "Mở hàng đợi phòng khám", "Nhờ bác sĩ dùng tài khoản nhân viên để hoàn tất lượt khám này.", "Xử lý xong lượt hiện tại trước khi gọi bệnh nhân khác."],
    hi: ["कक्ष आवंटित (प्रतीक्षारत या सक्रिय)", "कक्ष की कतार खोलें", "डॉक्टर से अपने स्टाफ खाते से यह परामर्श पूरा करने को कहें।", "दूसरे मरीज़ को बुलाने से पहले मौजूदा विज़िट निपटाएँ।"],
    fr: ["En salle attribuée (en attente ou en cours)", "Ouvrir la file de la salle", "Demandez à un médecin de clôturer cette visite avec son compte du personnel.", "Clôturez la visite en cours avant d’appeler un autre patient."],
    es: ["Con sala asignada (en espera o en curso)", "Abrir la cola de la sala", "Pida a un médico que cierre esta visita con su cuenta de personal.", "Resuelva la visita actual antes de llamar a otro paciente."],
    zh: ["已分配诊室（候诊或进行中）", "打开诊室队列", "请医生使用员工账号完成本次就诊。", "请先处理当前就诊，再叫下一位患者。"],
  }[locale];
  const assignedCount = patients.filter(p => p.assigned_room_code != null &&
    ["waiting", "called", "consulting"].includes(p.status)).length;
  const unassigned = patients.filter(p => p.assigned_room_code == null);
  const activePatient = unassigned.find(
    (p) => p.status === "called" || p.status === "consulting"
  );

  const waitingPatients = unassigned
    .filter((p) => p.status === "waiting")
    .sort((a, b) => {
      const order: Record<string, number> = {
        emergency: 1,
        elderly: 2,
        pregnant: 2,
        follow_up: 3,
        regular: 4,
      };
      const pA = order[a.priority] || 4;
      const pB = order[b.priority] || 4;
      if (pA !== pB) return pA - pB;
      return a.token_number - b.token_number;
    });

  // "Treated" counts finished consultations only — skipped and cancelled
  // visits are resolved, not treated, and must not inflate the metric.
  const completedPatients = patients.filter((p) => p.status === "completed");

  const resolvedPatients = patients.filter(
    (p) => p.status === "completed" || p.status === "skipped" || p.status === "cancelled"
  );

  const emergencyCount = waitingPatients.filter(
    (p) => p.priority === "emergency" || p.priority === "elderly" || p.priority === "pregnant"
  ).length;

  // --------------------------------------------------
  // QUEUE ACTIONS
  // --------------------------------------------------
  const handleCallNext = async (): Promise<boolean> => {
    if (!selectedDept || !canQueue || activePatient || !waitingPatients.length || actionInFlightRef.current) return false;
    actionInFlightRef.current = true;
    setActionLoading(true);
    setMessage(null);
    setCallAnnouncement(t("doctor.announceCalling"));
    try {
      const res = await portalFetch(`/patients/call-next?department=${encodeURIComponent(selectedDept)}`, {
        method: "PUT",
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        // 429/5xx are transient transport failures: make them retryable.
        // A normal server refusal (e.g. 409) stays informational.
        const transient = res.status === 429 || res.status >= 500;
        setMessage({
          text: t("doctor.errorCallNext"),
          type: transient ? "error" : "info",
        });
        if (transient) setRetryAction(() => fetchDepartmentPatients);
        await fetchDepartmentPatients();
        return false;
      } else if (data?.message === "No waiting patients") {
        setMessage({ text: t("doctor.noWaiting"), type: "info" });
        return true;
      } else {
        setMessage({
          text: t("doctor.msgCalled", {
            n: data.token_number,
            name: data.name,
            room: currentOpd.room,
          }),
          type: "success",
        });
        await fetchDepartmentPatients();
        return true;
      }
    } catch (err) {
      console.error(err);
      setMessage({ text: t("doctor.errorCallNextUnreachable"), type: "error" });
      setRetryAction(() => fetchDepartmentPatients);
      return false;
    } finally {
      actionInFlightRef.current = false;
      setActionLoading(false);
      setCallAnnouncement("");
    }
  };

  const handleUpdateStatus = async (
    patientId: number,
    action: "consult" | "complete" | "skip" | "call" | "requeue"
  ): Promise<boolean> => {
    const allowed = action === "complete" ? canComplete : action === "consult" ? canConsult : canQueue;
    if (!allowed || actionInFlightRef.current) return false;
    if (action === "call" && (activePatient || !waitingPatients.some(p => p.id === patientId))) return false;
    actionInFlightRef.current = true;
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await portalFetch(`/patients/${patientId}/${action}`, {
        method: "PUT",
      });
      const updated = await res.json().catch(() => null);

      if (!res.ok) {
        setMessage({
          text: t("doctor.errorUpdateStatus", { action }),
          type: "error",
        });
        setRetryAction(() => fetchDepartmentPatients);
        await fetchDepartmentPatients();
        return false;
      }

      const actionLabels: Record<string, string> = {
        consult: t("doctor.msgConsultStarted"),
        complete: t("doctor.msgCompleted"),
        skip: t("doctor.msgSkipped"),
        call: t("doctor.msgCalledSpecific"),
        requeue: t("doctor.msgRequeued"),
      };

      setMessage({
        text: t("doctor.msgTokenResult", {
          label: actionLabels[action],
          n: updated.token_number,
          name: updated.name,
        }),
        type: "success",
      });
      await fetchDepartmentPatients();
      return true;
    } catch (err) {
      console.error(err);
      setMessage({ text: t("doctor.errorUpdateStatus", { action }), type: "error" });
      setRetryAction(() => fetchDepartmentPatients);
      return false;
    } finally {
      actionInFlightRef.current = false;
      setActionLoading(false);
    }
  };

  // Runs the skip/complete action the operator already confirmed inline, then
  // closes the inline confirmation (unless a different confirm was opened).
  const handleConfirmedUpdate = async (): Promise<void> => {
    const pending = confirmTarget;
    if (!pending) return;
    if (await handleUpdateStatus(pending.patientId, pending.action)) setCareRevision(n => n + 1);
    setConfirmTarget((current) =>
      current && current.patientId === pending.patientId && current.action === pending.action
        ? null
        : current
    );
  };

  const care = useCareLabels();
  const [careRevision, setCareRevision] = useState(0);
  function refreshCare() {
    setCareRevision(n => n + 1);
    abortRef.current?.abort();
    inFlight.current = false;
    return fetchDepartmentPatients();
  }

  const saveAftercare: Save = async (id, body, success, failure) => {
    if (!staffCan("expected_token" in body ? "doctor" : "pharmacy") || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    setActionLoading(true);
    setMessage(null);
    setRetryAction(null);
    try {
      const suffix = "expected_token" in body ? "" : "/dispense";
      const response = await portalFetch(`/aftercare/visits/${id}${suffix}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error();
      setMessage({type: "success", text: `${success} · ID ${id}`});
    } catch {
      setMessage({type: "error", text: failure});
      setRetryAction(() => refreshCare);
    } finally {
      try { await refreshCare(); } finally {
        actionInFlightRef.current = false;
        setActionLoading(false);
      }
    }
  };

  async function submitCare(visit: Visit, target: string, step?: number, next_targets: string[] = []) {
    if (!staffCan(step === undefined ? "doctor" : "clinical") || actionInFlightRef.current) return;
    actionInFlightRef.current = true;
    setActionLoading(true);
    setMessage(null);
    setConfirmTarget(null);
    try {
      const response = step === undefined
        ? await portalFetch(`/care/${visit.id}/send`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ target, next_targets, expected_department: visit.department, expected_token: visit.token_number }),
          })
        : await portalFetch(`/care/steps/${step}/return`, { method: "POST" });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (result.id !== visit.id) throw new Error();
      let destination = care.label(result.care_target ?? visit.department);
      if (step === undefined) {
        destination = care.label(target);
        if (result.department === target) destination += ` #${result.token_number}`;
      }
      setMessage({ type: "success", text: `${care.saved}: ${visit.name} → ${destination}` });
    } catch {
      setMessage({ type: "error", text: care.stale });
    } finally {
      setRetryAction(() => refreshCare);
      await refreshCare();
      actionInFlightRef.current = false;
      setActionLoading(false);
    }
  }

  async function confirmPriority(patient: Patient, priority: string) {
    if (!staffCan("priority") || actionInFlightRef.current || patient.status !== "waiting") return;
    actionInFlightRef.current = true;
    setActionLoading(true);
    setMessage(null);
    const [, , , success, conflict, failure] = reviewCopy[locale];
    let result: string = failure;
    try {
      const response = await portalFetch(`/patients/${patient.id}/priority`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priority, expected_priority: patient.priority }),
      });
      if (response.status === 409) result = conflict;
      else if (response.ok && (await response.json())?.priority === priority) result = success;
    } catch {
      result = failure;
    } finally {
      // Never replay a verification via Retry. Read back even after an ambiguous timeout.
      setRetryAction(() => fetchDepartmentPatients);
      setMessage({ text: `#${patient.token_number}: ${result}`, type: result === success ? "success" : "error" });
      abortRef.current?.abort();
      inFlight.current = false;
      await fetchDepartmentPatients();
      actionInFlightRef.current = false;
      setActionLoading(false);
    }
  }

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "emergency":
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-black text-rose-700 uppercase tracking-wider">
            {t("doctor.priorityEmergency")}
          </span>
        );
      case "elderly":
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-warning">
            {t("doctor.priorityElderly")}
          </span>
        );
      case "pregnant":
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-bold text-pink-700">
            {t("doctor.priorityPregnant")}
          </span>
        );
      case "follow_up":
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            {t("doctor.priorityFollowUp")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-muted">
            {t("doctor.priorityRegular")}
          </span>
        );
    }
  };

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      {/* STAFF CONSOLE HEADER */}
      <header className="relative top-0 z-50 lg:sticky border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 font-black text-white shadow-sm">
                Q
              </div>
              <div>
                <p className="font-extrabold tracking-tight text-ink leading-tight">
                  QueueLess
                </p>
                <h1 className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                  {t("doctor.subtitle")}
                </h1>
              </div>
            </Link>

            <span className="hidden h-6 w-px bg-slate-200 sm:block" />

            {/* Current Department Badge: signed-in employee identity first,
                then the department's on-duty doctor and room from the DB. */}
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-1 text-xs font-semibold text-slate-700">
              <span>🩺 {identityLabel(session?.name, currentOpd.doctor)}</span>
              {currentOpd.room !== t("doctor.fallbackRoom") && (
                <>
                  <span className="text-ink-subtle">•</span>
                  <span>{currentOpd.room}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-4">
            <LanguageSwitcher />
            {/* Live Polling Status */}
            {canReadPatients && <div className="flex items-center gap-2 text-xs font-medium text-ink-subtle">
              <span
                className={`h-2 w-2 rounded-full ${message?.type === "error" ? "bg-rose-500" : "bg-emerald-500"}`}
              />
              <span aria-live="off" className="hidden md:inline">
                {t("doctor.liveRefreshed", { time: formatClock(lastRefreshed) || "—" })}
              </span>
            </div>}

            {/* Doctor Availability Toggle */}
            {ops.enabled && canSetAvailability && departments.length > 0 && !assignedDoctor && (
              <span className="text-xs text-warning">{operationCopy[locale].link}</span>
            )}
            {canSetAvailability && assignedDoctor && <button type="button"
              onClick={handleToggleAvailability}
              disabled={actionLoading || !Number.isInteger(assignedDoctor.availability_version)}
              className={`flex min-h-11 max-w-full [overflow-wrap:anywhere] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isDoctorAvailable
                  ? "bg-emerald-50 text-success border border-emerald-200"
                  : "bg-amber-50 text-warning border border-amber-200"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isDoctorAvailable ? "bg-emerald-500" : "bg-amber-500"}`} />
              {assignedDoctor.name} · #{assignedDoctor.id} ·{" "}
              {isDoctorAvailable ? t("doctor.doctorAvailable") : t("doctor.doctorOnBreak")}
            </button>}

            <button type="button"
              onClick={() => {
                signOutPortalSession();
                router.replace("/login/staff");
              }}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-ink-subtle hover:text-rose-600 transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("login.signOut")}
            </button>

            <Link
              href="/"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-ink-muted hover:text-blue-600 transition motion-reduce:transition-none"
            >
              {t("common.publicView")}
            </Link>
          </div>
        </div>
      </header>
      <PortalNavigation />

      {/* MAIN CONSOLE BODY */}
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
        <OperationsDesk />
        {/* DEPARTMENT SELECTOR TABS */}
        {canReadPatients && <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-border pb-4">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 mr-2">
            {t("doctor.selectDepartment")}
          </span>
          {deptList.map((dept) => {
            const isSelected = dept.id === selectedDept;
            return (
              <button type="button"
                key={dept.id}
                onClick={() => {
                  setLoading(true);
                  setSelectedDept(dept.id);
                  setMessage(null);
                  setConfirmTarget(null);
                }}
                disabled={actionLoading || isSelected}
                className={`min-w-0 max-w-full whitespace-normal break-words rounded-xl px-4 py-2 text-left text-xs font-bold transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSelected
                    ? "bg-blue-600 text-white shadow-md shadow-blue-200"
                    : "bg-surface text-ink-muted border border-border hover:border-blue-300 hover:bg-canvas"
                }`}
              >
                {deptLabel(dept.id, dept.name)}
              </button>
            );
          })}
        </div>}

        {/* FEEDBACK BANNER */}
        {message && (
          <div
            ref={feedbackRef}
            id="doctor-feedback"
            tabIndex={-1}
            role={
              message.type === "error" && !(message.code === "refresh" && patients.length > 0)
                ? "alert"
                : "status"
            }
            aria-live="polite"
            aria-busy={retryBusy}
            className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold ${
              message.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : message.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-blue-200 bg-blue-50 text-blue-800"
            }`}
          >
            <div className="min-w-0">
              {message.code === "refresh" && patients.length > 0 && (
                <>
                  <p className="font-bold">{t("state.staleTitle")}</p>
                  <p className="mb-1">
                    {lastRefreshed
                      ? t("state.staleBody", { time: formatClock(lastRefreshed) })
                      : t("state.staleBodyUnknown")}
                  </p>
                </>
              )}
              <span>{message.text}</span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {message.type === "error" && (
                <button
                  type="button"
                  onClick={retryLastError}
                  disabled={retryBusy}
                  className="rounded-lg border border-rose-300 bg-surface px-3 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  {retryBusy
                    ? t("common.retrying")
                    : message.code === "refresh" && patients.length > 0
                      ? t("state.retryRefresh")
                      : t("common.retry")}
                </button>
              )}
              <button type="button"
                onClick={() => setMessage(null)}
                aria-label={t("doctor.closeBanner")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-subtle hover:text-ink-muted font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {canReadPatients && assignedCount > 0 && (
          <p className="mb-4 rounded-xl border border-border bg-surface p-4 text-sm text-ink">
            {roomLabel}: {assignedCount.toLocaleString(locale)}{" "}
            <Link href={'/doctor/room?service=' + encodeURIComponent(selectedDept)} className="font-semibold text-blue-700 underline">{roomLink}</Link>
          </p>
        )}
        {canReadPatients && activePatient && !canComplete && (
          <p className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{handoff}</p>
        )}

        {/* LIVE METRICS ROW */}
        {canReadPatients && <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("doctor.statWaiting")}
            </p>
            <p className="mt-2 text-3xl font-black text-ink">
              {waitingPatients.length.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-ink-muted font-medium">{t("doctor.statWaitingHint", { dept: currentOpd.name })}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("doctor.statPriority")}
            </p>
            <p className="mt-2 text-3xl font-black text-rose-600">
              {emergencyCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-rose-600 font-semibold">{t("doctor.statPriorityHint")}</p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("doctor.statServing")}
            </p>
            <p className="mt-2 text-3xl font-black text-blue-600">
              {activePatient
                ? t("doctor.tokenPrefix", { n: activePatient.token_number })
                : t("doctor.none")}
            </p>
            <p className="mt-1 text-xs text-ink-muted font-medium">
              {activePatient ? formatStatus(activePatient.status) : t("doctor.waitingToCall")}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t("doctor.statTreated")}
            </p>
            <p className="mt-2 text-3xl font-black text-emerald-600">
              {completedPatients.length.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-ink-muted font-medium">{t("doctor.statTreatedHint")}</p>
          </div>
        </div>}

        {staffCan("pharmacy") && <Pharmacy revision={careRevision} busy={actionLoading} refresh={refreshCare} save={saveAftercare} />}
        {staffCan("clinical") && <CareWorklist
          revision={careRevision} busy={actionLoading} submit={submitCare} refresh={refreshCare}
        />}

        {/* GRID: LEFT ACTIVE SERVING CARD, RIGHT QUEUE LIST */}
        {canReadPatients && <div className="grid gap-8 lg:grid-cols-12">
          {/* LEFT: ACTIVE PATIENT CONSOLE (5 COLS) */}
          <div className="lg:col-span-5 space-y-6">
            {/* CURRENT ACTIVE PATIENT BOX */}
            <div className="rounded-3xl border-2 border-blue-600/20 bg-surface p-4 sm:p-6 shadow-xl shadow-blue-500/5 relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                    {t("doctor.activeConsultation")}
                  </p>
                  <h2
                    ref={recoveryFocusRef}
                    tabIndex={-1}
                    className="mt-0.5 text-lg font-black text-slate-950 focus-visible:outline-none"
                  >
                    {t("doctor.currentlyInRoom")}
                  </h2>
                </div>

                {activePatient && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider ${
                      activePatient.status === "consulting"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-warning"
                    }`}
                  >
                    ● {formatStatus(activePatient.status)}
                  </span>
                )}
              </div>

              {activePatient ? (
                <div className="mt-5 space-y-5">
                  {/* Token & Patient Name Banner */}
                  <div className="rounded-2xl bg-blue-50/80 p-5 border border-blue-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                      {t("doctor.tokenNumber")}
                    </p>
                    <p className="text-4xl font-black text-blue-700 mt-1">
                      #{activePatient.token_number}
                    </p>

                    <div className="mt-3 pt-3 border-t border-blue-200/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="min-w-0 break-words text-base font-black text-ink">
                          {activePatient.name}
                        </p>
                        <p className="text-xs text-ink-subtle font-medium">
                          {showPatientPhone(activePatient.phone) ? t("doctor.ageMobile", {
                            age: activePatient.age,
                            phone: activePatient.phone,
                          }) : `${t("queue.age")}: ${activePatient.age}`}
                        </p>
                      </div>
                      <div>{getPriorityBadge(activePatient.priority)}</div>
                    </div>
                  </div>

                  {/* Symptoms / Notes */}
                  <div className="rounded-xl bg-canvas p-4 border border-slate-100">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      {t("doctor.symptomsLabel")}
                    </p>
                    <p className="mt-1 min-w-0 break-words text-xs font-semibold text-slate-800 italic">
                      {activePatient.symptoms || t("doctor.noSymptoms")}
                    </p>
                  </div>

                  {/* ACTION BUTTONS FOR ACTIVE PATIENT */}
                  <div className="space-y-2.5 pt-2">
                    {canConsult && activePatient.status === "called" && (
                      <button type="button"
                        onClick={() => handleUpdateStatus(activePatient.id, "consult")}
                        disabled={actionLoading}
                        className="w-full rounded-xl bg-primary py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t("doctor.btnStartConsult")}
                      </button>
                    )}

                    {staffCan("doctor") && activePatient.status === "consulting" &&
                      activePatient.department === selectedDept && !confirmTarget && <Aftercare
                        key={`${activePatient.id}:${activePatient.department}:${activePatient.token_number}:${careRevision}`}
                        visit={activePatient} departments={departments} busy={actionLoading} refresh={refreshCare} save={saveAftercare}
                      >
                        <CareSend visit={activePatient} departments={departments} busy={actionLoading} submit={submitCare} />
                      </Aftercare>}
                    {canComplete && activePatient.status === "consulting" && (
                      <button type="button"
                        onClick={(e) => {
                          confirmTriggerRef.current = e.currentTarget;
                          setConfirmTarget({ patientId: activePatient.id, action: "complete" });
                        }}
                        disabled={actionLoading}
                        className="w-full rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t("doctor.btnComplete")}
                      </button>
                    )}

                    {canQueue && <div className="flex gap-2">
                      <button type="button"
                        onClick={(e) => {
                          confirmTriggerRef.current = e.currentTarget;
                          setConfirmTarget({ patientId: activePatient.id, action: "skip" });
                        }}
                        disabled={actionLoading}
                        className="min-h-11 disabled:opacity-50 flex-1 rounded-xl border border-border bg-surface py-2.5 text-xs font-bold text-ink-muted hover:bg-canvas transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t("doctor.btnSkip")}
                      </button>
                    </div>}

                    {confirmTarget && confirmTarget.patientId === activePatient.id &&
                      (confirmTarget.action === "complete" ? canComplete : canQueue) && (
                      <div
                        role="group"
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            event.stopPropagation();
                            setConfirmTarget(null);
                            requestAnimationFrame(() => confirmTriggerRef.current?.focus());
                          }
                        }}
                        className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3"
                      >
                        <span className="min-w-0 basis-full break-words text-xs font-semibold text-amber-900">
                          {confirmTarget.action === "skip"
                            ? t("doctor.confirmSkip")
                            : t("doctor.confirmComplete")}
                        </span>
                        <button type="button"
                          disabled={actionLoading}
                          onClick={() => void handleConfirmedUpdate()}
                          className="min-h-11 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("common.confirm")}
                        </button>
                        <button type="button"
                          ref={confirmDismissRef}
                          disabled={actionLoading}
                          onClick={() => {
                            setConfirmTarget(null);
                            requestAnimationFrame(() => confirmTriggerRef.current?.focus());
                          }}
                          className="min-h-11 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted transition hover:border-border-strong disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("common.cancelAction")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-2xl text-ink-subtle">
                    🚪
                  </div>
                  <h3 className="font-bold text-ink text-sm">{t("doctor.roomEmptyTitle")}</h3>
                  <p className="text-xs text-ink-subtle mt-1 max-w-xs mx-auto">
                    {t("doctor.roomEmptyDesc")}
                  </p>
                </div>
              )}
            </div>

            {/* CALL NEXT PATIENT BANNER */}
            <div className="rounded-3xl border border-border bg-surface p-4 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-ink text-sm">{t("doctor.dispatchTitle")}</h3>
                  <p className="text-xs text-ink-subtle">
                    {activePatient ? callLock : t("doctor.dispatchDesc")}
                  </p>
                </div>
                <span className="text-xs font-black rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700">
                  {t("doctor.waitingCount", { n: waitingPatients.length.toLocaleString() })}
                </span>
              </div>

              {canQueue && <button type="button"
                onClick={handleCallNext}
                disabled={actionLoading || !!activePatient || waitingPatients.length === 0}
                aria-busy={actionLoading}
                className="mt-4 w-full rounded-2xl bg-blue-600 py-4 text-sm font-black text-white shadow-xl shadow-blue-200 transition hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {actionLoading ? t("doctor.btnCalling") : t("doctor.btnCallNext")}
              </button>}
              <span role="status" className="sr-only">{callAnnouncement}</span>
            </div>
          </div>

          {/* RIGHT: WAITING QUEUE LIST & HISTORY (7 COLS) */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-border bg-surface shadow-sm overflow-hidden">
              {/* TABS HEADER */}
              <div className="flex border-b border-border bg-slate-50/70 px-6 pt-4">
                <button type="button"
                  onClick={() => setActiveTab("waiting")}
                  aria-pressed={activeTab === "waiting"}
                  className={`min-h-11 pb-3.5 text-xs font-bold transition border-b-2 mr-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    activeTab === "waiting"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-ink-subtle hover:text-slate-800"
                  }`}
                >
                  {t("doctor.tabWaiting", { n: waitingPatients.length.toLocaleString() })}
                </button>
                <button type="button"
                  onClick={() => setActiveTab("history")}
                  aria-pressed={activeTab === "history"}
                  className={`min-h-11 pb-3.5 text-xs font-bold transition border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    activeTab === "history"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-ink-subtle hover:text-slate-800"
                  }`}
                >
                  {t("doctor.tabResolved", { n: resolvedPatients.length.toLocaleString() })}
                </button>
              </div>

              {/* TAB CONTENT: WAITING QUEUE */}
              {activeTab === "waiting" && (
                <div className="p-6">
                  {loading ? (
                    <div role="status" aria-busy="true" aria-live="polite">
                      <span className="sr-only">{t("doctor.loadingQueue")}</span>
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div
                          key={i}
                          className="my-3 h-16 animate-pulse motion-reduce:animate-none rounded-xl bg-slate-100"
                        />
                      ))}
                    </div>
                  ) : waitingPatients.length === 0 ? (
                    <div className="py-16 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-2xl text-emerald-600">
                        ✓
                      </div>
                      <h4 className="font-bold text-ink text-sm">{t("doctor.queueClearTitle")}</h4>
                      <p className="text-xs text-ink-subtle mt-1">
                        {t("doctor.queueClearDesc", { dept: currentOpd.name })}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {waitingPatients.map((patient, index) => (
                        <div
                          key={patient.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition hover:bg-slate-50/50 rounded-xl px-2"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted font-bold text-ink-muted text-xs">
                              #{index + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="font-black text-ink text-sm">
                                  {t("doctor.tokenPrefix", { n: patient.token_number })}
                                </span>
                                <span className="text-ink-subtle">•</span>
                                <span className="min-w-0 break-words font-bold text-slate-800 text-sm">
                                  {patient.name}
                                </span>
                                <span className="text-xs text-ink-subtle">
                                  {t("doctor.ageShort", { age: patient.age })}
                                </span>
                              </div>

                              <div className="mt-1 flex flex-wrap items-center gap-2">
                                {getPriorityBadge(patient.priority)}
                                {patient.symptoms && (
                                  <span className="min-w-0 text-xs text-ink-muted [overflow-wrap:anywhere]">
                                    &ldquo;{patient.symptoms}&rdquo;
                                  </span>
                                )}
                              </div>
                              {staffCan("priority") && <PriorityReview
                                key={patient.priority}
                                current={patient.priority}
                                identity={`#${patient.token_number} ${patient.name}`}
                                busy={actionLoading}
                                save={(priority) => confirmPriority(patient, priority)}
                              />}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {canQueue && <button type="button"
                              onClick={() => handleUpdateStatus(patient.id, "call")}
                              disabled={actionLoading || !!activePatient}
                              className="min-h-11 w-full sm:w-auto disabled:opacity-50 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {t("doctor.btnCallNow")}
                            </button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: RESOLVED HISTORY */}
              {activeTab === "history" && (
                <div className="p-6">
                  {resolvedPatients.length === 0 ? (
                    <div className="py-12 text-center text-xs text-ink-subtle">
                      {t("doctor.noTreated")}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {resolvedPatients.map((patient) => (
                        <div
                          key={patient.id}
                          className="py-3.5 flex items-center justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-bold text-ink text-sm">
                                {t("doctor.tokenPrefix", { n: patient.token_number })}
                              </span>
                              <span className="text-ink-subtle">•</span>
                              <span className="min-w-0 break-words text-sm font-semibold text-slate-700">
                                {patient.name}
                              </span>
                            </div>
                            <p className="text-xs text-ink-subtle mt-0.5">
                              {showPatientPhone(patient.phone) ? t("doctor.historyMeta", {
                                phone: patient.phone,
                                priority: patient.priority,
                              }) : getPriorityBadge(patient.priority)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                                patient.status === "completed"
                                  ? "bg-emerald-50 text-success border border-emerald-200"
                                  : "bg-surface-muted text-ink-muted"
                              }`}
                            >
                              {formatStatus(patient.status)}
                            </span>

                            {canQueue && (patient.status === "skipped" ||
                              patient.status === "cancelled") && (
                              <button type="button"
                                onClick={() => handleUpdateStatus(patient.id, "requeue")}
                                disabled={actionLoading}
                                className="min-h-11 rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1 text-xs font-bold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                title={t("doctor.requeueTitle")}
                              >
                                {t("doctor.btnRequeue")}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>}
      </div>
      </main>
    </>
  );
}

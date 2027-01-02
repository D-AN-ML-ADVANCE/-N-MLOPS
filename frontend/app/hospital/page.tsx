"use client";

import OperationsDesk from "@/components/OperationsDesk";
import { operationCopy, type OperationContext } from "@/components/OperationContext";

import PortalGuard, { PortalNavigation, usePortalOperations } from "@/lib/PortalGuard";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import { classifyFailure } from "@/lib/fetch-state";
import {
  signOutPortalSession,
  portalFetch,
  usePortalSession,
} from "@/lib/auth";

type Doctor = {
  id: number;
  name: string;
  specialization: string | null;
  room_number: string;
  is_available: boolean;
  availability_version: number;
};

type DepartmentRow = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  timing: string | null;
  doctors: Doctor[];
};

export default function HospitalPage() {
  return <PortalGuard access="hospital"><GuardedWorkspace /></PortalGuard>;
}

function GuardedWorkspace() {
  const ops = usePortalOperations();
  return ops ? <Workspace ops={ops} /> : null;
}

function Workspace({ ops }: { ops: OperationContext }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const canManage = !ops.enabled || ops.role === "hospital";
  // Localized department label: known department codes come from the shared
  // DEPARTMENT_KEYS map; unknown codes keep the API-provided name.
  const deptLabel = (code: string | null | undefined, fallback: string) =>
    code && DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : fallback;
  const allowed = usePortalSession();

  const [data, setData] = useState<DepartmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  // Per-action single-flight guard. A shared busyKey alone lets a click on a
  // different action re-enable the first action's button while its request is
  // still pending (and the shared key has no early-return), which allows the
  // same POST/PUT to be submitted twice.
  const inFlightActions = useRef<Record<string, boolean>>({});
  // Submit/load failures move focus to the alert banner (role=alert + id).
  const errorBannerRef = useRef<HTMLDivElement | null>(null);
  // Error recovery: the banner's Retry button re-runs the fetch/action that failed.
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryAction, setRetryAction] = useState<(() => Promise<boolean>) | null>(null);
  const retryInFlight = useRef(false);
  const recoveryFocusRef = useRef<HTMLHeadingElement | null>(null);
  // Focus management for the three inline panels: remember the opener and move
  // focus to the first field on open, back to the opener on close.
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  // Stable ref callback for triggers that unmount while their panel is open (the
  // Add department button). An inline callback would re-run on every render and
  // overwrite panelTriggerRef back to this button, breaking focus return for the
  // other panels whose triggers are set by onClick.
  const registerAddDeptTrigger = useCallback((el: HTMLButtonElement | null) => {
    if (el) panelTriggerRef.current = el;
  }, []);
  // Previous open-state values so the focus effects run only on real transitions
  // (never on first mount, which would steal focus to a trigger button).
  const wasAddDeptOpen = useRef(false);
  const prevAddDoctorFor = useRef<number | null>(null);
  const prevEditingDoctorId = useRef<number | null>(null);
  const addDeptFirstField = useRef<HTMLInputElement | null>(null);
  const addDoctorFirstField = useRef<HTMLInputElement | null>(null);
  const editDoctorFirstField = useRef<HTMLInputElement | null>(null);
  const editDoctorDialogRef = useRef<HTMLDivElement | null>(null);
  // Save failures while the edit dialog is open are shown inside the dialog
  // (the page banner sits behind the modal backdrop and cannot be reached).
  const editDialogErrorRef = useRef<HTMLDivElement | null>(null);
  // Inline deactivate confirmation (no native browser confirm dialog): one open at a
  // time per department id, and focus returns to the opener on cancel.
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<number | null>(null);
  const deactivateTriggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);
  const prevConfirmDeactivateId = useRef<number | null>(null);
  // Stable ref callback: the trigger unmounts while the confirmation is shown, so
  // the ref must point at the live button that remounts when the confirmation closes.
  const registerDeactivateTrigger = useCallback((el: HTMLButtonElement | null) => {
    if (el) deactivateTriggerRef.current = el;
  }, []);
  // Move focus to the safe option on open, and back to the trigger on close
  // (cancel, Escape, or a completed deactivate/activate).
  useEffect(() => {
    if (prevConfirmDeactivateId.current === confirmDeactivateId) return;
    prevConfirmDeactivateId.current = confirmDeactivateId;
    if (confirmDeactivateId !== null) confirmCancelRef.current?.focus();
    else if (deactivateTriggerRef.current?.isConnected) deactivateTriggerRef.current.focus();
  }, [confirmDeactivateId]);

  const [showAddDept, setShowAddDept] = useState(false);
  const [newDept, setNewDept] = useState({ code: "", name: "", description: "" });

  const [timingDrafts, setTimingDrafts] = useState<Record<number, string>>({});

  const [addDoctorFor, setAddDoctorFor] = useState<number | null>(null);
  const [newDoctor, setNewDoctor] = useState({
    name: "",
    specialization: "",
    room_number: "",
  });

  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [doctorDraft, setDoctorDraft] = useState({
    name: "",
    specialization: "",
    room_number: "",
  });


  const load = useCallback(async (): Promise<boolean> => {
    try {
      const response = await portalFetch("/hospital/overview");
      if (!response.ok) throw new Error();
      const rows: DepartmentRow[] = await response.json();
      setData(rows);
      setError("");
      setTimingDrafts((drafts) => {
        const next = { ...drafts };
        for (const row of rows) {
          if (next[row.id] === undefined && row.timing) next[row.id] = row.timing;
        }
        return next;
      });
      return true;
    } catch (err) {
      // A hung/timeout request gets the distinct "taking too long" copy; any
      // other failure keeps the generic load-error message.
      const failure = classifyFailure(err, "hospital.errorLoad");
      setError(t(failure ? failure.bodyKey : "hospital.errorLoad"));
      setRetryAction(() => load);
      return false;
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  // Escape closes the open editor panel without submitting anything. One document
  // listener covers the add-department, add-doctor and edit-doctor panels; it is
  // removed on cleanup and only closes (never triggers action()).
  // The edit-doctor dialog is aria-modal, so Tab/Shift+Tab are trapped inside it:
  // at the last focusable it wraps to the first, at the first it wraps to the last,
  // and if focus escaped to the page (e.g. a mouse click) the next Tab re-enters.
  useEffect(() => {
    if (!showAddDept && addDoctorFor === null && !editingDoctor && confirmDeactivateId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (editingDoctor) setEditingDoctor(null);
        else if (addDoctorFor !== null) setAddDoctorFor(null);
        else if (showAddDept) setShowAddDept(false);
        else if (confirmDeactivateId !== null) setConfirmDeactivateId(null);
        return;
      }
      if (event.key !== "Tab" || !editingDoctor) return;
      const dialog = editDoctorDialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active !== null && dialog.contains(active);
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey) {
        if (active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showAddDept, addDoctorFor, editingDoctor, confirmDeactivateId]);

  useEffect(() => {
    if (wasAddDeptOpen.current === showAddDept) return;
    wasAddDeptOpen.current = showAddDept;
    if (showAddDept) addDeptFirstField.current?.focus();
    else if (panelTriggerRef.current?.isConnected) panelTriggerRef.current.focus();
  }, [showAddDept]);

  useEffect(() => {
    if (prevAddDoctorFor.current === addDoctorFor) return;
    prevAddDoctorFor.current = addDoctorFor;
    if (addDoctorFor !== null) addDoctorFirstField.current?.focus();
    else if (panelTriggerRef.current?.isConnected) panelTriggerRef.current.focus();
  }, [addDoctorFor]);

  useEffect(() => {
    const editingId = editingDoctor ? editingDoctor.id : null;
    if (prevEditingDoctorId.current === editingId) return;
    prevEditingDoctorId.current = editingId;
    if (editingDoctor) editDoctorFirstField.current?.focus();
    else if (panelTriggerRef.current?.isConnected) panelTriggerRef.current.focus();
  }, [editingDoctor]);

  // Move focus to the alert when a load/save fails: the in-dialog alert while
  // the modal is open, otherwise the page-level banner.
  useEffect(() => {
    if (!error) return;
    if (editingDoctor) editDialogErrorRef.current?.focus();
    else errorBannerRef.current?.focus();
  }, [error, editingDoctor]);

  // Single-flight retry: a double click while the first retry is pending must
  // not issue a second request. Focus returns to the page heading on success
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

  async function action(
    key: string,
    path: string,
    method: "POST" | "PUT" | "PATCH",
    body?: unknown,
    onSuccess?: () => void | Promise<void>
  ): Promise<boolean> {
    if (!canManage || inFlightActions.current[key]) return false;
    inFlightActions.current[key] = true;
    setBusyKey(key);
    try {
      const response = await portalFetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) {
        if (response.status === 409 && path.endsWith("/availability")) {
          if (await load()) {
            setError(operationCopy[locale].conflict);
            setRetryAction(() => load);
          }
          return false;
        }
        setError(t("hospital.errorSave"));
        // Retry re-runs the request AND its success follow-up (reload/close
        // panel): without the reload the UI stayed stale after a successful
        // retry (e.g. old timing/status still rendered, Save still enabled).
        setRetryAction(() => () => action(key, path, method, body, onSuccess));
        return false;
      }
      setError("");
      if (onSuccess) await onSuccess();
      return true;
    } catch {
      setError(t("hospital.errorSave"));
      setRetryAction(() => () => action(key, path, method, body, onSuccess));
      return false;
    } finally {
      delete inFlightActions.current[key];
      setBusyKey("");
    }
  }

  function signOut() {
    signOutPortalSession();
    router.replace("/login/hospital");
  }

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f6f9fc] px-3 py-5 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        {/* HEADER */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
              {t("login.kicker")}
            </p>
            <h1
              ref={recoveryFocusRef}
              tabIndex={-1}
              className="mt-1 text-3xl font-extrabold tracking-tight text-slate-950 focus-visible:outline-none"
            >
              {t("hospital.title")}
            </h1>
            <p className="mt-2 text-ink-subtle">{t("hospital.subtitle")}</p>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            {allowed && (
              <span className="min-w-0 break-words text-sm font-semibold text-ink-subtle">
                {allowed.name}
              </span>
            )}
            <Link
              href="/"
              className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-blue-300 hover:text-blue-600"
            >
              {t("common.backHome")}
            </Link>
            <button type="button"
              onClick={signOut}
              className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-rose-300 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("login.signOut")}
            </button>
          </div>
        </div>

        <PortalNavigation />
        {ops.enabled && (
          <nav aria-label={t("hospital.title")} className="my-4 grid grid-cols-2 gap-2 text-sm font-semibold text-info">
            <a href="#operations" className="focus-ring flex min-h-11 items-center justify-center rounded-xl bg-info-surface px-3 py-2 text-center hover:underline">{t("rooms.title")}</a>
            <a href="#departments" className="focus-ring flex min-h-11 items-center justify-center rounded-xl bg-info-surface px-3 py-2 text-center hover:underline">{t("hospital.departments")}</a>
          </nav>
        )}
        <div id="operations" tabIndex={-1} className="scroll-mt-4">
          <OperationsDesk />
        </div>
        {error && !editingDoctor && (
          <div
            ref={errorBannerRef}
            id="hospital-error"
            tabIndex={-1}
            role="alert"
            aria-busy={retryBusy}
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={retryLastError}
              disabled={retryBusy}
              className="shrink-0 rounded-lg border border-rose-300 bg-surface px-3 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              {retryBusy ? `${t("common.retry")}…` : t("common.retry")}
            </button>
          </div>
        )}

        <h2 id="departments" tabIndex={-1} className="mb-3 mt-8 scroll-mt-4 border-t border-border pt-5 text-lg font-bold text-ink">
          {t("hospital.departments")}
        </h2>
        {/* ADD DEPARTMENT */}
        {canManage && (!ops.enabled || ops.department_id === null) && <div className="mb-6 rounded-2xl border border-border bg-surface p-5 shadow-sm">
          {!showAddDept ? (
            <button type="button"
              // The trigger unmounts while the panel is open, so a stable ref callback keeps
              // panelTriggerRef pointing at the live button when it remounts on close.
              ref={registerAddDeptTrigger}
              onClick={(e) => {
                panelTriggerRef.current = e.currentTarget;
                setShowAddDept(true);
              }}
              className="inline-flex min-h-11 items-center text-sm font-bold text-blue-600 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              + {t("hospital.addDepartment")}
            </button>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                ref={addDeptFirstField}
                name="dept_code"
                aria-label={t("hospital.codePlaceholder")}
                aria-required="true"
                placeholder={t("hospital.codePlaceholder")}
                value={newDept.code}
                onChange={(e) =>
                  setNewDept({ ...newDept, code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })
                }
                className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
              <input
                name="dept_name"
                aria-label={t("hospital.name")}
                aria-required="true"
                placeholder={t("hospital.name")}
                value={newDept.name}
                onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
              <input
                name="dept_description"
                aria-label={t("hospital.description")}
                placeholder={t("hospital.description")}
                value={newDept.description}
                onChange={(e) => setNewDept({ ...newDept, description: e.target.value })}
                className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
              <div className="flex gap-2 sm:col-span-3">
                <button type="button"
                  disabled={busyKey === "add-dept" || !newDept.code || !newDept.name}
                  onClick={async () => {
                    await action(
                      "add-dept",
                      "/hospital/departments",
                      "POST",
                      newDept,
                      () => {
                        setNewDept({ code: "", name: "", description: "" });
                        setShowAddDept(false);
                        void load();
                      }
                    );
                  }}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("hospital.save")}
                </button>
                <button type="button"
                  onClick={() => setShowAddDept(false)}
                  className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-ink-muted transition hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("hospital.cancel")}
                </button>
              </div>
            </div>
          )}
        </div>}

        {/* DEPARTMENTS */}

        {loading ? (
          <div role="status" aria-busy="true" aria-live="polite" className="space-y-4">
            <span className="sr-only">{t("common.loading")}</span>
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse motion-reduce:animate-none rounded-2xl border border-border bg-surface shadow-sm"
              />
            ))}
          </div>
        ) : data.length === 0 ? (
          <div role="status" aria-live="polite" className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-ink-subtle">
            {error ? t("hospital.errorLoad") : t("hospital.emptyDept")}
          </div>
        ) : (
          <div className="space-y-4">
            {data.map((dept) => (
              <div
                key={dept.id}
                className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                    <h2 className="min-w-0 break-words text-lg font-bold text-ink">{deptLabel(dept.code, dept.name)}</h2>
                    <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      {dept.code}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        dept.is_active
                          ? "bg-emerald-50 text-success"
                          : "bg-surface-muted text-ink-muted"
                      }`}
                    >
                      {dept.is_active ? t("hospital.active") : t("hospital.inactive")}
                    </span>
                  </div>

                  {canManage && <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {confirmDeactivateId === dept.id ? (
                      <span role="group" className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="min-w-0 break-words text-xs font-semibold text-ink">
                          {t("hospital.confirmDeactivate", { name: deptLabel(dept.code, dept.name) })}
                        </span>
                        <button type="button"
                          disabled={busyKey === `dept-${dept.id}`}
                          onClick={async () => {
                            await action(
                              `dept-${dept.id}`,
                              `/hospital/departments/${dept.id}`,
                              "PUT",
                              { is_active: !dept.is_active },
                              () => void load()
                            );
                            setConfirmDeactivateId(null);
                          }}
                          className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("common.confirm")}
                        </button>
                        <button type="button"
                          ref={confirmCancelRef}
                          disabled={busyKey === `dept-${dept.id}`}
                          onClick={() => setConfirmDeactivateId(null)}
                          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink-muted transition hover:border-border-strong disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("common.cancelAction")}
                        </button>
                      </span>
                    ) : (
                      <button type="button"
                        ref={registerDeactivateTrigger}
                        disabled={busyKey === `dept-${dept.id}`}
                        onClick={async () => {
                          // Deactivating is one-way enough to confirm inline;
                          // activating stays a single click.
                          if (dept.is_active) {
                            setConfirmDeactivateId(dept.id);
                            return;
                          }
                          await action(
                            `dept-${dept.id}`,
                            `/hospital/departments/${dept.id}`,
                            "PUT",
                            { is_active: !dept.is_active },
                            () => void load()
                          );
                        }}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-ink-muted transition hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {dept.is_active ? t("hospital.deactivate") : t("hospital.activate")}
                      </button>
                    )}
                  </div>}
                </div>

                {dept.description && (
                  <p className="mt-1 break-words text-sm text-ink-subtle">{dept.description}</p>
                )}

                {/* OPD HOURS */}
                <div className="mt-4 flex min-w-0 flex-wrap items-end gap-3 rounded-xl bg-canvas p-4">
                  <div className="min-w-0">
                    <label
                      htmlFor={`timing-${dept.id}`}
                      className="block text-xs font-bold uppercase tracking-wider text-ink-subtle"
                    >
                      {t("hospital.timing")}
                    </label>
                    <input
                      id={`timing-${dept.id}`}
                      name={`dept_timing_${dept.id}`}
                      aria-required="true"
                      value={timingDrafts[dept.id] ?? ""}
                      disabled={!canManage || dept.doctors.length === 0}
                      onChange={(e) =>
                        setTimingDrafts({ ...timingDrafts, [dept.id]: e.target.value })
                      }
                      placeholder={t("hospital.timingPlaceholder")}
                      className="mt-1.5 w-full max-w-56 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-50"
                    />
                  </div>
                  {canManage && <button type="button"
                    disabled={
                      busyKey === `timing-${dept.id}` ||
                      !timingDrafts[dept.id] ||
                      timingDrafts[dept.id] === dept.timing ||
                      dept.doctors.length === 0
                    }
                    onClick={async () => {
                      await action(
                        `timing-${dept.id}`,
                        `/hospital/departments/${dept.id}/schedule`,
                        "PUT",
                        { timing: timingDrafts[dept.id] },
                        () => void load()
                      );
                    }}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("hospital.save")}
                  </button>}
                  {dept.doctors.length === 0 && (
                    <span className="text-xs font-medium text-warning">
                      {t("hospital.needDoctorForTiming")}
                    </span>
                  )}
                </div>

                {/* DOCTORS */}
                <div className="mt-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
                      {t("hospital.doctors")}
                    </p>
                    {canManage && <button type="button"
                      onClick={(e) => {
                        panelTriggerRef.current = e.currentTarget;
                        setAddDoctorFor(addDoctorFor === dept.id ? null : dept.id);
                        setNewDoctor({ name: "", specialization: "", room_number: "" });
                      }}
                      disabled={Boolean(busyKey)}
                      className="inline-flex min-h-11 items-center text-xs font-bold text-blue-600 hover:text-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      + {t("hospital.addDoctor")}
                    </button>}
                  </div>

                  {dept.doctors.length === 0 ? (
                    <p className="mt-2 text-sm text-ink-subtle">{t("hospital.noDoctors")}</p>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {dept.doctors.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-4"
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-bold text-ink">{doc.name} · #{doc.id}</p>
                            <p className="break-words text-xs text-ink-subtle">
                              {doc.specialization || "—"} ·{" "}
                              {/* Seeded rooms already carry the "Room" prefix; only add it when missing. */}
                              {doc.room_number.toLowerCase().startsWith("room")
                                ? doc.room_number
                                : `${t("hospital.room")} ${doc.room_number}`}
                            </p>
                            <span
                              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                doc.is_available
                                  ? "bg-emerald-50 text-success"
                                  : "bg-amber-50 text-warning"
                              }`}
                            >
                              {doc.is_available ? t("hospital.available") : t("status.onBreak")}
                            </span>
                          </div>
                          {canManage && <div className="flex flex-col gap-1.5">
                            <button type="button"
                              disabled={Boolean(busyKey) || !Number.isInteger(doc.availability_version)}
                              onClick={async () => {
                                await action(
                                  `toggle-${doc.id}`,
                                  `/doctors/${doc.id}/availability`,
                                  "PUT",
                                  { is_available: !doc.is_available, expected_version: doc.availability_version },
                                  async () => { await load(); }
                                );
                              }}
                              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 py-1 text-[11px] font-bold text-ink-muted transition hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {doc.is_available ? t("hospital.markBreak") : t("hospital.markAvailable")}
                            </button>
                            <button type="button"
                              onClick={(e) => {
                                panelTriggerRef.current = e.currentTarget;
                                setError("");
                                setRetryAction(null);
                                setEditingDoctor(doc);
                                setDoctorDraft({
                                  name: doc.name,
                                  specialization: doc.specialization ?? "",
                                  room_number: doc.room_number,
                                });
                              }}
                              disabled={Boolean(busyKey)}
                              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 py-1 text-[11px] font-bold text-ink-muted transition hover:border-blue-300 hover:text-blue-600 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {t("hospital.edit")}
                            </button>
                          </div>}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* ADD DOCTOR FORM */}
                  {addDoctorFor === dept.id && (
                    <div className="mt-3 grid gap-3 rounded-xl bg-canvas p-4 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        ref={addDoctorFirstField}
                        name="doctor_name"
                        aria-label={t("hospital.doctorName")}
                        aria-required="true"
                        placeholder={t("hospital.doctorName")}
                        value={newDoctor.name}
                        onChange={(e) => setNewDoctor({ ...newDoctor, name: e.target.value })}
                        className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                      <input
                        name="doctor_specialization"
                        aria-label={t("hospital.specialization")}
                        placeholder={t("hospital.specialization")}
                        value={newDoctor.specialization}
                        onChange={(e) =>
                          setNewDoctor({ ...newDoctor, specialization: e.target.value })
                        }
                        className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                      <input
                        name="doctor_room"
                        aria-label={t("hospital.room")}
                        aria-required="true"
                        placeholder={t("hospital.room")}
                        value={newDoctor.room_number}
                        onChange={(e) =>
                          setNewDoctor({ ...newDoctor, room_number: e.target.value })
                        }
                        className="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                      <button type="button"
                        disabled={busyKey === `doctor-${dept.id}` || !newDoctor.name || !newDoctor.room_number}
                        onClick={async () => {
                          await action(
                            `doctor-${dept.id}`,
                            "/hospital/doctors",
                            "POST",
                            { ...newDoctor, department_id: dept.id },
                            () => {
                              setAddDoctorFor(null);
                              void load();
                            }
                          );
                        }}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t("hospital.save")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* EDIT DOCTOR INLINE */}
        {editingDoctor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-6">
            <div
              ref={editDoctorDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-doctor-title"
              className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl"
            >
              <h3 id="edit-doctor-title" className="text-lg font-bold text-ink">{t("hospital.editDoctor")}</h3>
              {error && (
                <div
                  ref={editDialogErrorRef}
                  id="hospital-dialog-error"
                  tabIndex={-1}
                  role="alert"
                  aria-busy={retryBusy}
                  className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={retryLastError}
                    disabled={retryBusy}
                    className="shrink-0 rounded-lg border border-rose-300 bg-surface px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    {retryBusy ? `${t("common.retry")}…` : t("common.retry")}
                  </button>
                </div>
              )}
              <div className="mt-4 space-y-3">
                <input
                  ref={editDoctorFirstField}
                  name="edit_doctor_name"
                  aria-label={t("hospital.doctorName")}
                  aria-required="true"
                  value={doctorDraft.name}
                  onChange={(e) => setDoctorDraft({ ...doctorDraft, name: e.target.value })}
                  placeholder={t("hospital.doctorName")}
                  className="w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
                <input
                  name="edit_doctor_specialization"
                  aria-label={t("hospital.specialization")}
                  value={doctorDraft.specialization}
                  onChange={(e) =>
                    setDoctorDraft({ ...doctorDraft, specialization: e.target.value })
                  }
                  placeholder={t("hospital.specialization")}
                  className="w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
                <input
                  name="edit_doctor_room"
                  aria-label={t("hospital.room")}
                  aria-required="true"
                  value={doctorDraft.room_number}
                  onChange={(e) =>
                    setDoctorDraft({ ...doctorDraft, room_number: e.target.value })
                  }
                  placeholder={t("hospital.room")}
                  className="w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
              <div className="mt-5 flex gap-2">
                <button type="button"
                  disabled={busyKey === `edit-doc-${editingDoctor.id}` || !doctorDraft.name || !doctorDraft.room_number}
                  onClick={async () => {
                    await action(
                      `edit-doc-${editingDoctor.id}`,
                      `/hospital/doctors/${editingDoctor.id}`,
                      "PUT",
                      doctorDraft,
                      () => {
                        setEditingDoctor(null);
                        void load();
                      }
                    );
                  }}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("hospital.save")}
                </button>
                <button type="button"
                  onClick={() => setEditingDoctor(null)}
                  className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-ink-muted transition hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("hospital.cancel")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      </main>
    </>
  );
}

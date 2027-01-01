"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import EmailOnlyVerify from "@/components/EmailOnlyVerify";
import { familyCopy } from "@/components/FamilyVisits";
import { getPatientSession, patientFetch, usePatientSession, type PatientSession } from "@/lib/auth";
import { DEPARTMENT_KEYS, VISIT_STATUS_KEYS, useI18n } from "@/lib/i18n";

export const MapTicketContext = createContext<(() => void) | null>(null);

export function MapTicketButton({ className, children }: { className: string; children?: ReactNode }) {
  const open = useContext(MapTicketContext);
  const { t } = useI18n();
  return <button type="button" aria-haspopup="dialog" className={className} onClick={open ?? undefined}>
    {children ?? t("nav.checkToken")}
  </button>;
}

export function MapTicketDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useI18n();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} data-map-ticket aria-labelledby="map-ticket-title" onCancel={event => { event.preventDefault(); close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[min(24rem,calc(100%-2rem))] overflow-auto overscroll-contain rounded-2xl bg-surface p-5 text-sm text-ink backdrop:bg-slate-950/50">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id="map-ticket-title" className="text-xl font-extrabold">{t("nav.checkToken")}</h2>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border" aria-label={t("doctor.closeBanner")} onClick={close}><X size={20} /></button>
    </div>
    <TicketLookup started action="w-full min-h-11 rounded-xl bg-primary px-3 py-2 font-bold text-on-primary hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus" />
  </dialog>;
}

type Ticket = { id: number; token_number: number; department: string; status: string };

export function TicketLookup({ action, started = false }: { action: string; started?: boolean }) {
  const { locale, t } = useI18n();
  const owner = usePatientSession();
  const [attempt, setAttempt] = useState(started ? 1 : 0);
  const [result, setResult] = useState<{ owner: PatientSession; attempt: number; rows: Ticket[] | null }>();
  const lookup = () => setAttempt(n => n + 1);

  useEffect(() => {
    if (!attempt || !owner) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(session: PatientSession) {
      if (getPatientSession() !== session) return;
      let rows: Ticket[] | null = null;
      try {
        const response = await patientFetch("/patients/mine/active", { cache: "no-store", signal });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (Array.isArray(data) && data.every(row => Number.isSafeInteger(row?.id) &&
          Number.isSafeInteger(row.token_number) && typeof row.department === "string" &&
          typeof row.status === "string")) rows = data;
      } catch { /* Keep failed reads distinct from an empty ticket list. */ }
      if (!signal.aborted && getPatientSession() === session) setResult({ owner: session, attempt, rows });
    }
    void load(owner);
    return () => controller.abort();
  }, [attempt, owner]);

  if (!attempt) return <button type="button" className={action} onClick={lookup}>{t("nav.checkToken")}</button>;
  if (!owner) return <EmailOnlyVerify embedded onVerified={() => { /* usePatientSession refreshes the list */ }} />;
  if (result?.owner !== owner || result.attempt !== attempt) return <p role="status">{t("common.loading")}</p>;
  if (!result.rows) return <>
    <p role="alert">{t("verify.errorUnreachable")}</p>
    <button type="button" className={action} onClick={lookup}>{t("common.retry")}</button>
  </>;
  return <section aria-live="polite" className="grid gap-2">
    <h3 className="font-bold">{familyCopy[locale][result.rows.length ? 0 : 8]}</h3>
    {result.rows.map(row => <div key={row.id} className="rounded-xl bg-surface-muted p-3">
      <strong>#{row.token_number} · {Object.hasOwn(DEPARTMENT_KEYS, row.department) ? t(DEPARTMENT_KEYS[row.department]) : row.department}</strong>
      <p>{Object.hasOwn(VISIT_STATUS_KEYS, row.status) ? t(VISIT_STATUS_KEYS[row.status]) : null}</p>
    </div>)}
    <button type="button" className={action} onClick={lookup}>{t("common.refresh")}</button>
  </section>;
}

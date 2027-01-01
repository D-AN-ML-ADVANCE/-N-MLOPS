import { useEffect, useRef, useState } from "react";
import Locker from './Locker';
import TransferRide from './TransferRide';
import {actions,isBed,canRest} from './interactions';
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { X } from "lucide-react";
import MyAftercare from "@/components/MyAftercare";
import EmailOnlyVerify from "@/components/EmailOnlyVerify";
import { familyCopy } from "@/components/FamilyVisits";
import { getPatientSession, patientFetch, usePatientSession, type PatientSession } from "@/lib/auth";
import { DEPARTMENT_KEYS, VISIT_STATUS_KEYS, useI18n } from "@/lib/i18n";
import { CLINIC_ROOMS, roomById } from "@/lib/clinic2d-data";
import { roomNameFor, servicesFor, textFor } from "@/lib/clinic2d-i18n";
import type { FurnitureObject } from "./clinic3d/furnitureSpec";

export const lockLabels = {
  vi: ["Khóa góc nhìn", "Mở khóa"], en: ["Lock view", "Unlock view"],
  es: ["Fijar vista", "Liberar vista"], fr: ["Verrouiller", "Déverrouiller"],
  zh: ["锁定视角", "解锁视角"], hi: ["दृश्य लॉक करें", "लॉक हटाएँ"],
};

export const lookLabels = {
  vi: ["Theo chuột", "Kéo để xoay"], en: ["Mouse look", "Drag to look"],
  es: ["Seguir ratón", "Arrastrar"], fr: ["Suivre la souris", "Faire glisser"],
  zh: ["跟随鼠标", "拖动视角"], hi: ["माउस से देखें", "खींचकर देखें"],
};

type Props = {
  item: FurnitureObject;
  boardState: "loading" | "failed" | "ready";
  calls: readonly { code: string; token: number }[];
  bookingPath: string;
  rest():void;
  canReach:boolean;
  wheelchair:boolean;
  seated:boolean;
  toggleWheel():void;
  onClose(): void;
  locate(id: string): void;
};

export default function AssetDialog({item, calls, boardState, bookingPath, onClose, locate,rest,canReach,seated,wheelchair,toggleWheel}: Props) {
  const {t, locale} = useI18n();
  const [failed, empty, live] = {
    en: ["Queue unavailable", "No numbers are being called", "Now calling"],
    vi: ["Không tải được hàng chờ", "Chưa gọi số", "Đang gọi số"],
    es: ["Cola no disponible", "No se está llamando a nadie", "Turnos actuales"],
    fr: ["File indisponible", "Aucun appel en cours", "Numéros appelés"],
    zh: ["排队信息暂不可用", "暂无叫号", "正在叫号"],
    hi: ["कतार की जानकारी उपलब्ध नहीं है", "अभी कोई टोकन नहीं बुलाया जा रहा है", "अभी बुलाए जा रहे टोकन"],
  }[locale];
  const scan = {
    en: "Scan to start on your phone. This is not a visit ticket.",
    vi: "Quét để lấy số trên điện thoại. Đây không phải vé khám.",
    fr: "Scannez pour commencer sur mobile. Ce code n’est pas un ticket.",
    es: "Escanea para empezar en tu móvil. Este código no es un turno.",
    zh: "扫码在手机上开始办理。此码不是就诊凭证。",
    hi: "फ़ोन पर शुरू करने के लिए स्कैन करें। यह आपका टोकन नहीं है।",
  }[locale];
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const waiting = ["calls", "waiting_chair", "seat_bank", "bench_stone"].includes(item.kind);
  const desk = item.kind === "checkin" || item.kind === "ticket";
  const room = roomById(item.kind === "ambulance" ? "p604" : item.kind === "wheelchair" ? "p203" : item.roomId);
  const a=actions[locale];
  const ride=item.kind==='ambulance';
  const locker=item.kind==='personal_locker'||item.kind==='bedside_table';
  const title = ride?a[1]:locker?a[2]:isBed(item.kind)?a[3]:item.kind==='wheelchair'?a[9]:waiting ? t("clinic.waitingView") : desk ? t(item.kind === "ticket" ? "clinic.kioskView" : "clinic.counterView") : room && roomNameFor(room, locale);
  const action = "flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 text-center font-bold text-white hover:bg-emerald-800";
  return (
    <dialog ref={ref} data-asset={item.kind} aria-labelledby="asset-title" onCancel={e => { e.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(24rem,calc(100%-2rem))] overflow-auto overscroll-contain rounded-2xl border border-border bg-surface p-5 text-sm text-ink backdrop:bg-slate-950/50">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="asset-title" className="text-xl font-extrabold">{title}{item.station ? " · " + String(item.station).padStart(2, "0") : ""}</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border" aria-label={t("doctor.closeBanner")} onClick={onClose}><X size={20} /></button>
      </div>
      <div className="grid gap-3">
        {ride && <TransferRide onClose={onClose}/>}
        {locker && <Locker item={item}/>}
        {canRest(item.kind) && !wheelchair && <button type="button" data-rest disabled={!seated&&!canReach} className={action+' disabled:opacity-60'} onClick={rest}>
          {seated?a[6]:!canReach?a[7]:isBed(item.kind)?a[4]:a[5]}
        </button>}
        {(item.kind==='wheelchair'||(wheelchair&&canRest(item.kind))) && !seated && <button type="button" aria-pressed={wheelchair} className={action} onClick={toggleWheel}>{wheelchair?a[6]:a[9]}</button>}
        {waiting && <>
          <p>{t("clinic.waitHelp")}</p>
          <p role="status" className="font-bold">
            {boardState === "loading" ? t("common.loading") : boardState === "failed" ? failed : calls.length ? live : empty}
          </p>
          {boardState === "ready" && calls.map(({code, token}) => {
            const target = CLINIC_ROOMS.find(r => r.code === code);
            return (
              <button key={code} type="button" disabled={!target} onClick={() => target && locate(target.id)}
                className="flex min-h-11 items-center justify-between rounded-lg bg-surface-muted p-3 font-bold enabled:underline enabled:hover:bg-emerald-700 enabled:hover:text-white">
                <span>{code}</span><span>#{token}</span>
              </button>
            );
          })}
          <Link className={action} href="/opds">{t("clinic.opdQueue")}</Link>
        </>}
        {desk && <>
          <TicketLookup action={action} />
          {!bookingPath.startsWith("/queue/") && <Link className="grid min-h-11 place-items-center underline" href={bookingPath}>{t("landing.primaryCta")}</Link>}
        </>}
        {item.kind === "ticket" && <figure className="grid justify-items-center gap-2 border-t border-border pt-3 text-center">
          <QRCodeSVG size={185} marginSize={4} level="M" value={new URL("/verify", window.location.origin).href} title={scan} />
          <figcaption className="text-ink-muted">{scan}</figcaption>
        </figure>}
        {room && !waiting && !desk && !locker && !ride && <>
          <p className="font-bold">{room.code} · {textFor(room.hours, locale)}</p>
          <ul className="list-disc space-y-1 pl-5">{servicesFor(room.services, locale).map(s => <li key={s}>{s}</li>)}</ul>
          {room.id === "p405" && (bookingPath === "/verify" ? <Link className="py-3 underline" href="/verify">{t("nav.checkToken")}</Link> : <MyAftercare />)}
        </>}
        {room && !waiting && <button type="button" className="min-h-11 rounded-xl border border-border font-bold" onClick={() => locate(room.id)}>{t("clinic.viewDetails", {code: room.code})}</button>}
      </div>
    </dialog>
  );
}

type Ticket = { id: number; token_number: number; department: string; status: string };

function TicketLookup({ action }: { action: string }) {
  const { locale, t } = useI18n();
  const owner = usePatientSession();
  const [attempt, setAttempt] = useState(0);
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
  if (!owner) return process.env.NEXT_PUBLIC_EMAIL_ONLY === "true"
    ? <EmailOnlyVerify embedded onVerified={() => { /* usePatientSession refreshes the list */ }} />
    : <Link href="/verify" className={action}>{t("login.patientCta")}</Link>;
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

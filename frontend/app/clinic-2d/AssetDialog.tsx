import { useEffect, useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import MyAftercare from "@/components/MyAftercare";
import { useI18n } from "@/lib/i18n";
import { roomById } from "@/lib/clinic2d-data";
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
  calls: readonly { code: string; token: number }[];
  bookingPath: string;
  onClose(): void;
  locate(id: string): void;
};

export default function AssetDialog({item, calls, bookingPath, onClose, locate}: Props) {
  const {t, locale} = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const waiting = ["calls", "waiting_chair", "seat_bank", "bench_stone"].includes(item.kind);
  const desk = item.kind === "checkin" || item.kind === "ticket";
  const room = roomById(item.kind === "ambulance" ? "p604" : item.kind === "wheelchair" ? "p203" : item.roomId);
  const title = waiting ? t("clinic.waitingView") : desk ? t(item.kind === "ticket" ? "clinic.kioskView" : "clinic.counterView") : room && roomNameFor(room, locale);
  const action = "flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 text-center font-bold text-white hover:bg-emerald-800";
  return (
    <dialog ref={ref} data-asset={item.kind} aria-labelledby="asset-title" onCancel={e => { e.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(24rem,calc(100%-2rem))] overflow-auto overscroll-contain rounded-2xl border border-border bg-surface p-5 text-sm text-ink backdrop:bg-slate-950/50">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="asset-title" className="text-xl font-extrabold">{title}{item.station ? " · " + String(item.station).padStart(2, "0") : ""}</h2>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border" aria-label={t("doctor.closeBanner")} onClick={onClose}><X size={20} /></button>
      </div>
      <div className="grid gap-3">
        {waiting && <>
          <p>{t("clinic.waitHelp")}</p>
          {calls.map(({code, token}) => <div key={code} className="flex justify-between rounded-lg bg-surface-muted p-3 font-bold"><span>{code}</span><span>#{token}</span></div>)}
          <Link className={action} href="/opds">{t("clinic.opdQueue")}</Link>
        </>}
        {desk && <>
          <Link className={action} href={bookingPath}>{t(bookingPath.startsWith("/queue/") ? "nav.checkToken" : "landing.primaryCta")}</Link>
          <Link className="grid min-h-11 place-items-center underline" href="/check-token">{t("nav.checkToken")}</Link>
        </>}
        {room && !waiting && !desk && <>
          <p className="font-bold">{room.code} · {textFor(room.hours, locale)}</p>
          <ul className="list-disc space-y-1 pl-5">{servicesFor(room.services, locale).map(s => <li key={s}>{s}</li>)}</ul>
          {room.id === "p405" && (bookingPath === "/verify" ? <Link className="py-3 underline" href="/verify">{t("nav.checkToken")}</Link> : <MyAftercare />)}
        </>}
        {room && !waiting && <button type="button" className="min-h-11 rounded-xl border border-border font-bold" onClick={() => locate(room.id)}>{t("clinic.viewDetails", {code: room.code})}</button>}
      </div>
    </dialog>
  );
}

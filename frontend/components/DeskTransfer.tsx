"use client";

import { useEffect, useRef, useState } from "react";
import { portalFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import type { DispatchTicket, RoomSummary, VisitJourney } from "@/lib/rooms";

const reasons = ["overload", "closed", "request", "other"] as const;
export type Reason = typeof reasons[number];
export type Receipt = { id: number; token: number; from: string; to: string; assignment: number; reason: Reason };
const copy = {
  en: ["en-US", "Reason", "Overload", "Room closed", "Patient request", "Other", "Confirm transfer", "Waiting before → after", "All rooms", "Transfer receipt", "Announce", "Read aloud", "Cannot verify current queue. Do not announce.", "Token", "room"],
  vi: ["vi-VN", "Lý do", "Quá tải", "Đóng phòng", "Người bệnh yêu cầu", "Khác", "Xác nhận chuyển", "Chờ trước → sau", "Tất cả phòng", "Phiếu chuyển", "Phát loa", "Đọc to", "Không xác minh được hàng chờ. Không phát loa.", "Số", "phòng"],
  hi: ["hi-IN", "कारण", "अधिक भीड़", "कमरा बंद", "मरीज़ का अनुरोध", "अन्य", "स्थानांतरण की पुष्टि करें", "प्रतीक्षा पहले → बाद में", "सभी कमरे", "स्थानांतरण रसीद", "घोषणा करें", "ज़ोर से पढ़ें", "कतार सत्यापित नहीं हुई। घोषणा न करें।", "टोकन", "कमरा"],
  fr: ["fr-FR", "Motif", "Surcharge", "Salle fermée", "Demande du patient", "Autre", "Confirmer le transfert", "En attente avant → après", "Toutes les salles", "Reçu de transfert", "Annoncer", "Lire à voix haute", "File non vérifiée. Ne pas annoncer.", "Numéro", "salle"],
  es: ["es-ES", "Motivo", "Sobrecarga", "Sala cerrada", "Solicitud del paciente", "Otro", "Confirmar traslado", "En espera antes → después", "Todas las salas", "Recibo de traslado", "Anunciar", "Leer en voz alta", "Cola sin verificar. No anunciar.", "Número", "sala"],
  zh: ["zh-CN", "原因", "超负荷", "诊室关闭", "患者要求", "其他", "确认转诊", "等候人数 转前 → 转后", "所有诊室", "转诊回执", "播报", "请朗读", "无法核实排队状态，请勿播报。", "号码", "诊室"],
};

export async function verifyWaiting(id: number, token: number, room: string, assignment: number | null) {
  const response = await portalFetch(`/rooms/visits/${id}/journey`, { cache: "no-store" });
  if (!response.ok) return false;
  const { visit, current_room_code }: VisitJourney = await response.json();
  return current_room_code === room && visit.status === "waiting" && visit.id === id &&
    visit.token_number === token && visit.assignment_id === assignment;
}

export function WaitingDelta({ source, target, before, after }: {
  source: string; target: string; before: number; after: number;
}) {
  const { locale } = useI18n();
  return <div className="font-semibold">{copy[locale][7]}
    <div className="mt-1 flex flex-wrap gap-x-4 tabular-nums"><span>{source}: {before} → {Math.max(0, before - 1)}</span><span>{target}: {after} → {after + 1}</span></div>
  </div>;
}

export function SourceFilter({ code, clear }: { code: string; clear: () => void }) {
  const { locale } = useI18n();
  return <button type="button" className="min-h-11 font-bold text-info" onClick={clear}>{code} × · {copy[locale][8]}</button>;
}

export function DeskTransfer({ visit, source, rooms, suggested, busy, confirm, cancel }: {
  visit: DispatchTicket; source: RoomSummary; rooms: RoomSummary[]; suggested?: string; busy: boolean;
  confirm: (room: RoomSummary, reason: Reason) => void; cancel: () => void;
}) {
  const { locale, t } = useI18n();
  const labels = copy[locale];
  const [reason, setReason] = useState<Reason>("overload");
  const [code, setCode] = useState(suggested ?? "");
  const options = rooms.filter(r => r.eligible && r.room_id !== source.room_id);
  const target = options.find(r => r.code === code);
  return <fieldset disabled={busy} className="my-3 grid min-w-0 gap-3 rounded-xl border border-blue-400 bg-surface-muted text-ink p-4 text-sm [overflow-wrap:anywhere]">
    <strong>{visit.name} · #{visit.token_number} · {source.code} → {target?.code ?? "?"}</strong>
    <label className="min-w-0">{t("reception.chooseDestRoom")}
      <select className="block min-h-11 min-w-0 w-full max-w-full rounded-lg border border-border-strong bg-surface text-ink" value={target?.code ?? ""} onChange={e => setCode(e.target.value)}>
        <option value="">{t("reception.chooseRoom")}</option>
        {options.map(r => <option key={r.room_id} value={r.code}>{r.code} · {t("reception.roomMeta", { name: r.name, n: r.waiting_count, mins: r.estimated_wait_minutes })}</option>)}
      </select>
    </label>
    <label>{labels[1]}
      <select className="block min-h-11 min-w-0 w-full max-w-full rounded-lg border border-border-strong bg-surface text-ink" value={reason} onChange={e => setReason(e.target.value as Reason)}>
        {reasons.map((value, i) => <option key={value} value={value}>{labels[i + 2]}</option>)}
      </select>
    </label>
    {target && <>
      <WaitingDelta source={source.code} target={target.code} before={source.waiting_count} after={target.waiting_count} />
      <button type="button" className="min-h-11 rounded-lg bg-blue-700 p-2 font-bold text-white" onClick={() => confirm(target, reason)}>
        {labels[6]} #{visit.token_number} · {source.code} → {target.code}
      </button>
    </>}
    <button type="button" className="min-h-11" onClick={cancel}>{t("queue.keepWaiting")}</button>
  </fieldset>;
}

export function TransferReceipt({ receipt }: { receipt: Receipt }) {
  const { locale } = useI18n();
  const labels = copy[locale];
  const { id, token, from, to, assignment, reason } = receipt;
  const [state, setState] = useState<"idle" | "busy" | "read" | "blocked">("idle");
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  const script = locale === "vi" ? `Mời số ${token} chuyển từ phòng ${from} đến phòng ${to}. Xin cảm ơn.` : `${labels[13]} ${token}, ${labels[14]} ${to}.`;
  async function announce() {
    const attempt = ++generation.current;
    setState("busy");
    try {
      if (!Number.isSafeInteger(token) || !/^[A-Za-z0-9_-]{1,20}$/.test(from) || !/^[A-Za-z0-9_-]{1,20}$/.test(to) ||
          !await verifyWaiting(id, token, to, assignment)) throw new Error();
    } catch {
      if (attempt === generation.current) setState("blocked");
      return;
    }
    if (attempt !== generation.current) return;
    try {
      const engine = window.speechSynthesis;
      if (!engine || engine.speaking || engine.pending) return setState("read");
      const voice = engine.getVoices().find(v => v.lang.split(/[-_]/)[0] === locale);
      if (!voice) return setState("read");
      const utterance = new SpeechSynthesisUtterance(script);
      utterance.lang = labels[0];
      utterance.voice = voice;
      utterance.onend = () => { if (attempt === generation.current) setState("idle"); };
      utterance.onerror = () => { if (attempt === generation.current) setState("read"); };
      engine.speak(utterance);
    } catch { setState("read"); }
  }
  return <div className="my-3 rounded-xl border border-emerald-600 bg-surface text-ink p-4 text-sm [overflow-wrap:anywhere]" role="status">
    <strong>{labels[9]} · #{token} · {from} → {to} · {labels[2 + reasons.indexOf(reason)]}</strong>
    <button type="button" disabled={state === "busy"} onClick={announce} className="mt-2 block min-h-11 rounded-lg bg-emerald-800 px-4 font-bold text-white disabled:opacity-50">{labels[10]}</button>
    {state === "read" && <p>{labels[11]}: {script}</p>}
    {state === "blocked" && <p>{labels[12]}</p>}
  </div>;
}

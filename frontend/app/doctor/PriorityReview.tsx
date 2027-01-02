import { useState } from "react";
import { useI18n } from "@/lib/i18n";

const labels = {
  emergency: "doctor.priorityEmergency",
  elderly: "doctor.priorityElderly",
  pregnant: "doctor.priorityPregnant",
  follow_up: "doctor.priorityFollowUp",
  regular: "doctor.priorityRegular",
} as const;

export const reviewCopy = {
  en: ["Priority", "I verified this priority", "Confirm priority", "Priority confirmed", "Queue changed. Review again.", "Could not confirm. Refresh and check again."],
  vi: ["Ưu tiên", "Tôi đã kiểm tra mức ưu tiên này", "Xác nhận ưu tiên", "Đã xác nhận ưu tiên", "Hàng đợi đã thay đổi. Hãy kiểm tra lại.", "Không thể xác nhận. Hãy tải lại và kiểm tra."],
  hi: ["प्राथमिकता", "मैंने इस प्राथमिकता की जाँच की है", "प्राथमिकता की पुष्टि करें", "प्राथमिकता की पुष्टि हुई", "कतार बदल गई है। फिर जाँचें।", "पुष्टि नहीं हुई। रीफ़्रेश करके फिर जाँचें।"],
  fr: ["Priorité", "J’ai vérifié cette priorité", "Confirmer la priorité", "Priorité confirmée", "La file a changé. Vérifiez à nouveau.", "Confirmation impossible. Actualisez et vérifiez."],
  es: ["Prioridad", "He verificado esta prioridad", "Confirmar prioridad", "Prioridad confirmada", "La cola cambió. Revise de nuevo.", "No se pudo confirmar. Actualice y verifique."],
  zh: ["优先级", "我已核实此优先级", "确认优先级", "已确认优先级", "队列已更改，请重新核实。", "无法确认，请刷新后重新核实。"],
} as const;

export function PriorityReview({ current, identity, busy, save }: {
  current: string;
  identity: string;
  busy: boolean;
  save: (priority: string) => void;
}) {
  const { locale, t } = useI18n();
  const [title, verify, confirm] = reviewCopy[locale];
  const [priority, setPriority] = useState(current);
  const [verified, setVerified] = useState(false);
  if (!Object.hasOwn(labels, current)) return null;
  const control = "min-h-11 rounded-lg border border-slate-300 px-2 focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50";
  return (
    <fieldset disabled={busy} className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-ink">
      <legend className="sr-only">{identity}</legend>
      <label className="flex max-w-full flex-wrap items-center gap-2">{title}
        <select className={`${control} max-w-full bg-surface`} value={priority} onChange={(event) => {
          setPriority(event.target.value);
          setVerified(false);
        }}>
          {Object.entries(labels).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="size-4 shrink-0 accent-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
        {verify}
      </label>
      <button type="button" disabled={!verified || busy} className={`${control} text-info enabled:hover:bg-canvas`} onClick={() => {
        if (!verified || busy) return;
        setVerified(false);
        save(priority);
      }}>{confirm}<span className="sr-only"> {identity}</span></button>
    </fieldset>
  );
}

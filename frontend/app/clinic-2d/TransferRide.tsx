"use client";

import { useEffect, useState } from "react";
import { Ambulance, Hospital } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const labels = {
  vi: {
    note: "Chỉ mô phỏng. Không điều xe thật, không dùng dữ liệu người bệnh, không tư vấn y tế.",
    destination: "Bệnh viện tiếp nhận giả định", hospitals: ["Bệnh viện A", "Bệnh viện B"],
    stages: ["Nhân viên đã duyệt chuyển viện trong mô phỏng.", "Đã lên xe cấp cứu.", "Đang trên đường chuyển viện…", "Đã đến nơi. Đội tiếp nhận đang chờ.", "Đã bàn giao cho đội tiếp nhận."],
    actions: ["Lên xe", "Khởi hành", "Bỏ qua hành trình", "Bàn giao", "Đóng"],
    cancel: "Hủy mô phỏng", restart: "Làm lại",
  },
  en: {
    note: "Simulation only. No real dispatch, patient data or medical advice.",
    destination: "Mock receiving hospital", hospitals: ["Hospital A", "Hospital B"],
    stages: ["Staff approved the simulated referral.", "On board the ambulance.", "Transfer in progress…", "Arrived. The receiving team is waiting.", "Handoff to the receiving team complete."],
    actions: ["Board ambulance", "Depart", "Skip journey", "Complete handoff", "Close"],
    cancel: "Cancel simulation", restart: "Restart",
  },
  es: {
    note: "Solo simulación. Sin envío real de ambulancias, datos de pacientes ni consejos médicos.",
    destination: "Hospital receptor ficticio", hospitals: ["Hospital A", "Hospital B"],
    stages: ["El personal aprobó el traslado simulado.", "A bordo de la ambulancia.", "Traslado en curso…", "Llegada al hospital. El equipo receptor espera.", "Entrega al equipo receptor completada."],
    actions: ["Subir a la ambulancia", "Salir", "Omitir trayecto", "Completar entrega", "Cerrar"],
    cancel: "Cancelar simulación", restart: "Reiniciar",
  },
  fr: {
    note: "Simulation uniquement. Aucun envoi réel, aucune donnée patient ni aucun conseil médical.",
    destination: "Hôpital d’accueil fictif", hospitals: ["Hôpital A", "Hôpital B"],
    stages: ["Le personnel a validé le transfert simulé.", "À bord de l’ambulance.", "Transfert en cours…", "Arrivée à l’hôpital. L’équipe attend.", "L’équipe d’accueil a pris le relais."],
    actions: ["Monter à bord", "Partir", "Passer le trajet", "Passer le relais", "Fermer"],
    cancel: "Annuler la simulation", restart: "Recommencer",
  },
  zh: {
    note: "仅供模拟。不实际派车，不使用患者数据，不提供医疗建议。",
    destination: "模拟接收医院", hospitals: ["甲医院", "乙医院"],
    stages: ["工作人员已批准模拟转院。", "已登上救护车。", "转院途中…", "已到达，接收团队正在等候。", "已与接收团队完成交接。"],
    actions: ["登上救护车", "出发", "跳过路程", "完成交接", "关闭"],
    cancel: "取消模拟", restart: "重新开始",
  },
  hi: {
    note: "केवल सिमुलेशन। कोई वास्तविक एम्बुलेंस नहीं भेजी जाती। न मरीज का डेटा, न चिकित्सा सलाह।",
    destination: "काल्पनिक गंतव्य अस्पताल", hospitals: ["अस्पताल ए", "अस्पताल बी"],
    stages: ["स्टाफ ने काल्पनिक रेफ़रल मंज़ूर किया है।", "एम्बुलेंस में सवार हैं।", "अस्पताल के रास्ते में…", "अस्पताल पहुँच गए। टीम इंतज़ार कर रही है।", "नई टीम ने ज़िम्मेदारी ले ली है।"],
    actions: ["एम्बुलेंस में चढ़ें", "रवाना हों", "यात्रा छोड़ें", "ज़िम्मेदारी सौंपें", "बंद करें"],
    cancel: "सिमुलेशन रद्द करें", restart: "फिर शुरू करें",
  },
};

const travelMs = 4000;

export default function TransferRide({ onClose }: { onClose: () => void }) {
  const { locale } = useI18n();
  const copy = labels[locale];
  const [stage, setStage] = useState(0);
  const [destination, setDestination] = useState(0);
  const done = stage === 4;

  useEffect(() => {
    if (stage !== 2) return;
    const timer = window.setTimeout(() => setStage(3), travelMs);
    return () => window.clearTimeout(timer);
  }, [stage]);

  return (
    <section className="grid gap-3" data-ride-stage={stage}>
      <p className="rounded-lg bg-surface-muted p-3 text-sm">{copy.note}</p>
      <label className="grid gap-1 font-bold">
        {copy.destination}
        <select className="min-h-11 rounded-lg border border-border bg-surface px-2 text-ink disabled:opacity-100"
          disabled={stage !== 0} value={destination} onChange={e => setDestination(Number(e.target.value))}>
          {copy.hospitals.map((name, index) => <option key={index} value={index}>{name}</option>)}
        </select>
      </label>
      <div aria-hidden="true" className="relative h-24 overflow-hidden rounded-xl bg-sky-100">
        <Hospital className="absolute bottom-7 left-2 text-slate-500" size={36} />
        <Hospital className="absolute bottom-7 right-2 text-teal-800" size={44} />
        <div className="absolute inset-x-0 bottom-0 h-7 bg-slate-600 pt-4"><div className="border-t-2 border-dashed border-white" /></div>
        <Ambulance size={42} fill="white" className="absolute bottom-3 text-rose-700 motion-reduce:transition-none motion-safe:transition-[left] motion-safe:ease-linear"
          style={{ left: stage < 2 ? 8 : "calc(100% - 50px)", transitionDuration: stage === 2 ? `${travelMs}ms` : "0ms" }} />
      </div>
      <p role="status" className="font-bold">{stage + 1}/5 · {copy.stages[stage]}</p>
      <button type="button" data-ride-next className="min-h-11 rounded-xl bg-emerald-700 px-3 font-bold text-white hover:bg-emerald-800"
        onClick={() => done ? onClose() : setStage(stage + 1)}>{copy.actions[stage]}</button>
      <div className="flex flex-wrap justify-between gap-2">
        {!done && <button type="button" className="min-h-11 px-2 underline" onClick={onClose}>{copy.cancel}</button>}
        {stage > 0 && <button type="button" className="min-h-11 px-2 underline" onClick={() => { setStage(0); setDestination(0); }}>{copy.restart}</button>}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { Bed, BookOpen, Monitor, Sun, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { roomNameFor } from "@/lib/clinic2d-i18n";

type Props = {
  code: string;
  items: string[];
  active: string;
  setActive: (id: string) => void;
  values: Record<string, boolean>;
  toggle: (id: string) => void;
};

const icons = { bed: Bed, bed2: Bed, window: Sun, computer: Monitor, book: BookOpen };
type Item = keyof typeof icons;
const isItem = (id: string): id is Item => Object.hasOwn(icons, id);

// Each row contains the title, then the action and description for each state.
const copy = {
  en: {
    close: "Close",
    bed: ["Bed", "Lie down", "Standing", "Stand up", "Lying down"],
    window: ["Window", "Open blinds", "Blinds closed", "Close blinds", "Blinds open"],
    computer: ["Computer", "Power on", "Offline", "Power off", "Simulated directory · Floor 1"],
    book: ["Visitor guide", "Next page", "Use the computer to find a clinic on the first floor.", "Previous page", "Open the blinds for daylight or close them for privacy."],
  },
  vi: {
    close: "Đóng",
    bed: ["Giường", "Nằm xuống", "Đang đứng", "Đứng dậy", "Đang nằm"],
    window: ["Cửa sổ", "Mở rèm", "Rèm đang đóng", "Đóng rèm", "Rèm đang mở"],
    computer: ["Máy tính", "Bật máy", "Đã tắt", "Tắt máy", "Danh bạ mô phỏng · Tầng 1"],
    book: ["Sổ tay khách thăm", "Trang sau", "Dùng máy tính để tìm phòng khám ở tầng 1.", "Trang trước", "Mở rèm để đón ánh sáng hoặc đóng rèm để giữ riêng tư."],
  },
  es: {
    close: "Cerrar",
    bed: ["Cama", "Acostarse", "De pie", "Levantarse", "En la cama"],
    window: ["Ventana", "Abrir persianas", "Persianas cerradas", "Cerrar persianas", "Persianas abiertas"],
    computer: ["Computadora", "Encender", "Apagada", "Apagar", "Directorio simulado · Piso 1"],
    book: ["Guía de visitas", "Página siguiente", "Usa la computadora para buscar un consultorio en el piso 1.", "Página anterior", "Abre las persianas para dejar entrar luz o ciérralas para tener privacidad."],
  },
  fr: {
    close: "Fermer",
    bed: ["Lit", "S’allonger", "Debout", "Se lever", "Position allongée"],
    window: ["Fenêtre", "Ouvrir les stores", "Stores fermés", "Fermer les stores", "Stores ouverts"],
    computer: ["Ordinateur", "Allumer", "Éteint", "Éteindre", "Annuaire simulé · Niveau 1"],
    book: ["Guide de visite", "Page suivante", "Utilisez l’ordinateur pour trouver une salle de consultation au niveau 1.", "Page précédente", "Ouvrez les stores pour laisser entrer la lumière ou fermez-les pour plus d’intimité."],
  },
  zh: {
    close: "关闭",
    bed: ["病床", "躺下", "站立中", "起身", "已躺下"],
    window: ["窗户", "打开百叶窗", "百叶窗已关闭", "关闭百叶窗", "百叶窗已打开"],
    computer: ["电脑", "开机", "已关机", "关机", "模拟科室目录 · 一楼"],
    book: ["访客指南", "下一页", "使用电脑查找一楼的诊室。", "上一页", "打开百叶窗采光，或关闭百叶窗保护隐私。"],
  },
  hi: {
    close: "बंद करें",
    bed: ["बिस्तर", "लेटें", "खड़े हैं", "खड़े हों", "लेटे हैं"],
    window: ["खिड़की", "परदे खोलें", "परदे बंद हैं", "परदे बंद करें", "परदे खुले हैं"],
    computer: ["कंप्यूटर", "चालू करें", "बंद है", "बंद करें", "सिम्युलेटेड निर्देशिका · तल 1"],
    book: ["आगंतुक मार्गदर्शिका", "अगला पन्ना", "तल 1 पर क्लिनिक खोजने के लिए कंप्यूटर का उपयोग करें।", "पिछला पन्ना", "रोशनी के लिए परदे खोलें या निजता के लिए बंद करें।"],
  },
} as const;

export default function WardObjects({ code, items, active, setActive, values, toggle }: Props) {
  const { locale } = useI18n();
  const labels = { ...copy[locale], bed2: copy[locale].bed };
  const title = (id: Item) => labels[id][0] + (items.includes('bed2') && id.startsWith('bed') ? id === 'bed2' ? ' 02' : ' 01' : '');
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = items.includes(active) && isItem(active) ? active : null;
  const on = !!values[active];

  useEffect(() => {
    const node = dialog.current;
    if (!node || !selected) return;
    node.showModal();
    return () => node.close();
  }, [selected, code]);

  return <>
    <div className="flex flex-wrap gap-2">
      {items.filter(isItem).map(id => {
        const Icon = icons[id];
        return <button key={id} type="button" data-ward-item={id} aria-haspopup="dialog"
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${values[id] ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-slate-300 bg-white text-slate-800'}`}
          onClick={() => setActive(id)}>
          <Icon size={17} aria-hidden />{title(id)}
        </button>;
      })}
    </div>
    <dialog ref={dialog} aria-label={selected ? title(selected) : undefined}
      onCancel={() => setActive("")} onKeyDown={event => event.stopPropagation()}
      className="m-auto w-[min(92vw,24rem)] rounded-2xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
      {selected && <>
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title(selected)}</h2>
          <button type="button" aria-label={labels.close} className="rounded-lg p-3 hover:bg-slate-100" onClick={() => setActive("")}><X size={20} aria-hidden /></button>
        </header>
        <div className={`my-4 rounded-xl p-4 ${selected === 'computer' ? 'bg-slate-950 font-mono text-sm text-emerald-200' : selected === 'book' ? 'border-l-4 border-amber-300 bg-amber-50 font-serif' : 'bg-slate-100'}`}>
          <p role="status">{selected === 'book' && <small className="mb-2 block">{on ? 2 : 1} / 2</small>}{labels[selected][on ? 4 : 2]}</p>
          {selected === 'computer' && on && <ul tabIndex={0} aria-label={labels.computer[4]} className="mt-3 max-h-[32vh] space-y-2 overflow-auto border-t border-emerald-800 pt-3">
            {CLINIC_ROOMS.map(room => <li key={room.id}>{room.id} · {roomNameFor(room, locale)}</li>)}
          </ul>}
        </div>
        <button type="button" data-ward-toggle={selected} onClick={() => toggle(selected)} className="min-h-11 w-full rounded-xl bg-teal-800 px-4 py-2 font-bold text-white hover:bg-teal-900">
          {labels[selected][on ? 3 : 1]}
        </button>
      </>}
    </dialog>
  </>;
}

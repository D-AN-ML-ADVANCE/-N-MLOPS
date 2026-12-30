"use client";

import { useId, useState } from "react";
import { List, Pause, Play } from "lucide-react";
import { roomById } from '@/lib/clinic2d-data';
import { useI18n } from "@/lib/i18n";

type Props = {
  calls: ReadonlyArray<{ code: string; token: number; department?: string }>;
  state: "loading" | "failed" | "ready";
  standby: {department:string;count:number}[];
  reduced:boolean;
  paused: boolean;
  toggle: () => void;
  locate: (id: string) => void;
};

const labels = {
  vi: ["Đang gọi", "Đang tải…", "Không tải được số gọi", "Chưa gọi số", "Tạm dừng", "Tiếp tục", "Danh sách số gọi", "Phòng"],
  en: ["Now calling", "Loading…", "Calls unavailable", "No current calls", "Pause", "Resume", "Call list", "Room"],
  hi: ["वर्तमान टोकन", "लोड हो रहा है…", "टोकन उपलब्ध नहीं हैं", "अभी कोई टोकन नहीं", "रोकें", "जारी रखें", "टोकन सूची", "कक्ष"],
  zh: ["正在叫号", "加载中…", "叫号信息不可用", "暂无叫号", "暂停", "继续", "叫号列表", "诊室"],
  fr: ["En cours", "Chargement…", "Appels indisponibles", "Aucun appel", "Pause", "Reprendre", "Liste des appels", "Salle"],
  es: ["Turnos", "Cargando…", "Turnos no disponibles", "Sin turnos activos", "Pausar", "Reanudar", "Lista de turnos", "Sala"],
};

export default function CallTicker({ calls, standby, reduced, state, paused, toggle, locate }: Props) {
  const { locale } = useI18n();
  const [heading, loading, failed, empty, pause, resume, list, room] = labels[locale];
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const rows = calls;
  const waiting = {vi:'đang chờ', en:'waiting', zh:'等候', hi:'प्रतीक्षारत', es:'en espera', fr:'en attente'}[locale];
  const lines = rows.length ? rows.map(({code,token,department})=>[department, '#'+token,'→',code.startsWith('ROOM ')?'':room,code].join(' ')) : standby.map(({department,count})=>[department,'·',count,waiting].join(' '));
  const active = state === "ready" && lines.length > 0;
  const action = paused ? resume : pause;
  const staticList = expanded || paused;
  const control = "grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/15 focus-visible:outline-white";

  return (
    <section data-ticker aria-label={heading} className="w-full min-w-0 overflow-hidden bg-slate-950 text-sm text-white">
      <style>{`
        @keyframes clinicCallScroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
      `}</style>
      <div className="flex min-w-0 items-center gap-1 px-2 py-1">
        <strong className="hidden border-r border-white/25 pr-3 text-teal-300 sm:block">{active && !rows.length ? empty : heading}</strong>
        {active ? (
          <>
            <div aria-hidden="true" className="min-w-0 flex-1 overflow-hidden" style={{ containerType: "inline-size" }}>
              <div className="flex w-max whitespace-nowrap font-mono text-base font-bold text-amber-300" style={{
                animation: `clinicCallScroll ${18 + lines.length * 5}s linear infinite`,
                display: staticList ? "none" : "flex",
                animationPlayState: staticList ? "paused" : "running",
                transform: paused ? "none" : undefined,
              }}>
                {[0,1].map(copy=><div key={copy} className="flex min-w-[100cqw] justify-around gap-12 pr-12">{lines.map((line,i)=><span key={i}>{line}</span>)}</div>)}
              </div>
            </div>
            {staticList && <span className="sm:hidden">{rows.length?heading:empty}</span>}
            {!reduced && <button type="button" className={control} onClick={()=>{setExpanded(false);toggle();}} aria-label={action} title={action}>
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>}
            {!paused && <button type="button" className={control} aria-label={list} title={list} aria-controls={listId} aria-expanded={staticList} disabled={paused} onClick={() => setExpanded(value => !value)}>
              <List size={19} />
            </button>}
          </>
        ) : (
          <span role="status" className="min-w-0 px-2 py-2 text-amber-200">{state === "loading" ? loading : state === "failed" ? failed : empty}</span>
        )}
      </div>
      <ul id={listId} aria-label={list} hidden={(!expanded && !paused) || !active} className="max-h-40 overflow-y-auto border-t border-white/20 p-1">
        {active && staticList && !rows.length && lines.map(line=><li className="px-3 py-2" key={line}>{line}</li>)}
        {active && staticList && rows.map(({ code, token, department },i) => (
          <li key={lines[i]}>
            <button type="button" disabled={!roomById(code.toLowerCase())} onClick={() => locate(code.toLowerCase())} className="w-full rounded px-3 py-2 text-left tabular-nums hover:bg-white/10 focus-visible:outline-offset-[-2px] [overflow-wrap:anywhere]">
              {department} <strong className="text-amber-300">#{token}</strong> → {code.startsWith('ROOM ')?'':room} {code}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, BellRing, MapPin, X } from "lucide-react";
import { getPatientSession, patientFetch, usePatientSession, type PatientSession } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

type Move = { move: number; visit: number; token: number; source: string; target: string };
type Props = { onLocate?: (visit: number, room: string) => void };
const copy = {
  vi: ["Đã đổi phòng khám", "Lượt", "Xem đường mới", "Đã xem", "Phòng chưa có trên bản đồ. Hãy hỏi quầy tiếp đón.", "Chưa xác nhận được phòng. Hãy kiểm tra lại vé."],
  en: ["Your room has changed", "Visit", "Show new route", "Dismiss", "Room not mapped. Ask reception.", "Room not confirmed. Check your ticket."],
  hi: ["आपका कमरा बदल गया है", "विज़िट", "नया रास्ता देखें", "बंद करें", "कमरा नक्शे पर नहीं है। रिसेप्शन से पूछें।", "कमरे की पुष्टि नहीं हुई। टिकट देखें।"],
  fr: ["Changement de salle", "Visite", "Voir le trajet", "Fermer", "Salle absente du plan. Consultez l’accueil.", "Salle non confirmée. Vérifiez le ticket."],
  es: ["Cambio de sala", "Visita", "Ver nueva ruta", "Cerrar", "Sala fuera del mapa. Pregunte en recepción.", "Sala sin confirmar. Revise su turno."],
  zh: ["诊室已变更", "就诊", "查看新路线", "已读", "地图中没有该诊室，请咨询接待处。", "诊室未确认，请检查排号。"],
};

export default function RoomAlerts({ onLocate }: Props) {
  const path = usePathname();
  const owner = usePatientSession();
  const onMap = /^\/clinic-2d\/?$/.test(path);
  if (!owner || onMap !== Boolean(onLocate) || (!onMap && path !== "/" && !/^\/(queue|register|journey|check-token|opds|clinic-2d-legacy)(\/|$)/.test(path))) return null;
  return <Inbox key={owner.token} owner={owner} onLocate={onLocate} />;
}

async function readMoves(signal?: AbortSignal): Promise<Move[]> {
  const res = await patientFetch("/rooms/my-transfers", { cache: "no-store", signal });
  if (!res.ok) throw Error();
  const rows: Move[] = await res.json();
  return rows.filter(row => row && [row.visit,row.token,row.move].every(Number.isSafeInteger) && typeof row.source === "string" && typeof row.target === "string");
}

function Inbox({ owner, onLocate }: Props & { owner: PatientSession }) {
  const { locale } = useI18n();
  const router = useRouter();
  const [title, visit, show, dismiss, unknown, failed] = copy[locale];
  const [moves, setMoves] = useState<Move[]>([]);
  const [hidden, setHidden] = useState<number[]>([]);
  const [problem, setProblem] = useState<{id:number; message:string} | null>(null);
  const [busy, setBusy] = useState(false);
  const current = moves.find(m => !hidden.includes(m.move));
  useEffect(() => {
    const seen = new Set<number>();
    let controller: AbortController | undefined;
    let timer: number | undefined;
    function stop() { controller?.abort(); window.clearTimeout(timer); }
    async function refresh() {
      stop();
      if (document.hidden || !navigator.onLine || getPatientSession() !== owner) { setMoves([]); return; }
      controller = new AbortController();
      const { signal } = controller;
      const rows = await readMoves(signal).catch(() => null);
      if (signal.aborted || getPatientSession() !== owner) return;
      for (const row of rows ?? []) {
        if (!seen.has(row.move)) {
          seen.add(row.move);
          window.dispatchEvent(new CustomEvent("ql:room-moved", {detail: row}));
        }
      }
      setMoves((rows ?? []).filter(row => {
        try { return sessionStorage.getItem("ql.room.seen."+row.visit) !== String(row.move); }
        catch { return true; }
      }));
      timer = window.setTimeout(refresh, rows ? 6000 : 20000);
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      stop(); document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh); window.removeEventListener("offline", refresh);
    };
  }, [owner]);
  const active = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  if (!current) return null;
  const { source, target, token, move, visit: visitId } = current;
  function close() {
    try { sessionStorage.setItem("ql.room.seen."+visitId, String(move)); } catch { /* private mode */ }
    setHidden(ids => [...ids, move]); }
  async function locate() {
    if (busy) return;
    setBusy(true);
    try {
      const [{ cloneSource }, { roomById }, rows] = await Promise.all([
        import("@/lib/clinic-shared"),
        import("@/lib/clinic2d-data"),
        readMoves(),
      ]);
      if (!active.current || owner !== getPatientSession() || document.hidden) return;
      const live = rows.find(row => row.move === move && row.target === target);
      if (!live) { setMoves([]); return; }
      const id = target.toLowerCase();
      const room = cloneSource.has(id) ? {id} : roomById(id);
      if (!room) { setProblem({id:move,message:unknown}); return; }
      if (onLocate) onLocate(live.visit, room.id);
      else router.push(`/clinic-2d?room=${room.id}&visit=${live.visit}`);
      close();
    } catch { setProblem({id:move,message:failed}); }
    finally { setBusy(false); }
  }
  return <aside className="fixed inset-x-3 top-3 z-[110] mx-auto max-h-[75dvh] max-w-sm overflow-auto rounded-2xl border border-emerald-600 bg-surface p-3 text-ink shadow-lg print:hidden">
    <div className="flex items-start justify-between gap-2">
      <div role="alert" aria-atomic="true" className="min-w-0 break-words">
        <strong className="flex items-center gap-2 text-sm"><BellRing aria-hidden size={18}/>{title}</strong>
        <div className="mt-1 text-sm">{visit} {current.visit} · #{token}</div>
        <div className="flex flex-wrap items-center gap-2 text-xl"><span className="text-ink-subtle line-through">{source}</span><ArrowRight size={20} aria-hidden/><strong>{target}</strong></div>
      </div>
      <button type="button" aria-label={dismiss} disabled={busy} onClick={close} className="grid size-11 shrink-0 place-items-center rounded-lg border border-border"><X size={18}/></button>
    </div>
    {problem?.id === move && <p role="status" className="my-2 text-sm">{problem.message}</p>}
    <button type="button" disabled={busy} aria-busy={busy} onClick={locate} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-2 font-bold text-white disabled:opacity-60"><MapPin size={18} aria-hidden/>{show}</button>
  </aside>;
}

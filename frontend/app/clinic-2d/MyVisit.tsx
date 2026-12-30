"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { getPatientSession, patientHeaders, usePatientSession, type PatientSession } from "@/lib/auth";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { useI18n } from "@/lib/i18n";
import type { VisitJourney } from "@/lib/rooms";

const selectionKey = "queueless.selectedVisit";
type Active = { id: number; name: string; age: number; token_number: number; status: string };
type Visit = {
  id: number;
  status: string;
  room: string | null;
  minutes: number | null;
  token: number;
};

type Snapshot = { owner: PatientSession; choices: Active[]; selected?: Active; visit?: Visit };

async function currentVisit(owner: PatientSession, signal: AbortSignal, pinned?: Active): Promise<Snapshot | null> {
  // Pin credentials for the whole lookup. A late 401 must not clear a newer login.
  const headers = patientHeaders();
  async function read(path: string) {
    if (getPatientSession() !== owner || !headers.Authorization) throw new Error();
    const response = await fetchWithTimeout(apiUrl(path), { headers, signal, cache: "no-store" });
    if (!response.ok) throw new Error();
    return response.json();
  }

  const choices: Active[] = await read("/patients/mine/active");
  if (!Array.isArray(choices)) return null;
  const explicit = new URLSearchParams(window.location.search).get("visit");
  let stored: string | null = null;
  try { stored = sessionStorage.getItem(selectionKey); } catch { /* Storage disabled */ }
  // A sibling becoming the only active visit is not a change of selection.
  const key = explicit ?? (pinned ? String(pinned.id) : stored);
  const selected = key === null ? (choices.length === 1 ? choices[0] : undefined)
    : choices.find(row => String(row.id) === key);
  const snapshot = { owner, choices, selected };
  const id = selected?.id ?? Number(key);
  if (!Number.isSafeInteger(id) || id <= 0 || (key !== null && String(id) !== key)) {
    return choices.length ? snapshot : null;
  }
  const journey: VisitJourney | null = await read(`/rooms/visits/${id}/journey?events_limit=0`).catch(() => null);
  if (!journey) return choices.length ? snapshot : null;
  const { visit, current_room_code: code, care_target: target } = journey;
  if (visit.patient_id !== id || visit.phone !== owner.phone) return null;
  if (target) {
    if (!selected || !["p202", "p205", "p304"].includes(target)) return snapshot;
    return { ...snapshot, visit: { id, status: "care", token: visit.token_number, room: target.toUpperCase(), minutes: null } };
  }
  if (!selected) {
    if (visit.status !== "completed") return choices.length ? snapshot : null;
    const plan = await read(`/aftercare/visits/${id}`);
    // Only a successful JSON null means no plan. Never default a failed read to null.
    if (plan !== null && (plan?.patient_id !== id || plan.token_number !== visit.token_number)) return null;
    const rx = typeof plan?.rx_ref === "string" && plan.rx_ref.trim().length > 0;
    const pending = rx && plan.pharmacy_status === "pending";
    if (plan !== null && !pending && !(rx && plan.pharmacy_status === "dispensed") &&
        !(plan.rx_ref === null && plan.pharmacy_status === null)) return null;
    const completed = pinned?.id === id ? { ...pinned, status: "completed", token_number: visit.token_number } : undefined;
    return { owner, choices: completed ? [...choices, completed] : choices, selected: completed,
      visit: { id, status: pending ? "pharmacy" : "finished", room: pending ? "P405" : null,
        token: visit.token_number, minutes: null } };
  }
  const queue = await read(`/patients/${id}/queue-status`).catch(() => null);
  if (queue?.patient_id !== id || queue.status !== visit.status || visit.status !== selected.status) return snapshot;
  const wait = queue.estimated_wait_minutes;
  return { ...snapshot, visit: {
    id, status: visit.status, token: visit.token_number,
    room: visit.status !== "awaiting_assignment" && typeof code === "string" ? code.trim() || null : null,
    minutes: visit.status === "waiting" && Number.isFinite(wait) && wait >= 0 ? wait : null,
  } };
}

export function useMapVisit() {
  const owner = usePatientSession();
  const [data, setVisit] = useState<Snapshot | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);

  function choose(id: string) {
    const selected = data?.choices.find(row => String(row.id) === id);
    if (!data || !selected) return;
    request.current?.abort();
    const url = new URL(window.location.href);
    url.searchParams.set("visit", id);
    window.history.replaceState(null, "", url);
    try { sessionStorage.setItem(selectionKey, id); } catch { /* URL still identifies the visit */ }
    setVisit({ owner: data.owner, choices: data.choices, selected });
    setRevision(value => value + 1);
  }

  useEffect(() => {
    if (!owner) return;
    let pinned: Active | undefined;
    let timer: number | undefined;
    function stop() {
      window.clearTimeout(timer);
      request.current?.abort();
    }
    async function refresh() {
      stop();
      if (!owner || document.visibilityState !== "visible" || getPatientSession() !== owner) {
        setVisit(null);
        return;
      }
      request.current = new AbortController();
      const { signal } = request.current;
      const next = await currentVisit(owner, signal, pinned).catch(() => null);
      if (signal.aborted) return;
      if (next?.selected) pinned = next.selected;
      setVisit(getPatientSession() === owner ? next : null);
      timer = window.setTimeout(refresh, 15000);
    }
    function move(event: Event) {
      const detail = (event as CustomEvent<{visit:number; target:string}>).detail;
      if (!detail || !Number.isSafeInteger(detail.visit) || typeof detail.target!=='string') return;
      // Movement notifications invalidate the snapshot; only the API assigns a destination.
      void refresh();
    }
    window.addEventListener("ql:room-moved", move);
    function offline() { stop(); setVisit(null); }
    function navigate() { pinned = undefined; setVisit(null); void refresh(); }
    window.addEventListener("popstate", navigate);
    void refresh();
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop();
      window.removeEventListener("ql:room-moved", move);
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner, revision]);

  return owner && data?.owner === owner ? { ...data, choose } : null;
}

export default function MyVisit({ model, hours, onLocate }: { model: ReturnType<typeof useMapVisit>; hours?: string; onLocate: (id: string) => void }) {
  const { locale, t } = useI18n();
  if (!model) return null;
  const canChoose = model.choices.length > 1 || (!model.selected && model.choices.length > 0);
  if (!model.visit && !canChoose) return null;
  const { visit, choices, selected, choose } = model;
  const pick = {
    en: "Choose a visit", vi: "Chọn lượt khám", es: "Elegir visita",
    zh: "选择就诊记录", fr: "Choisir une visite", hi: "विज़िट चुनें",
  }[locale];
  const [title, room, pending, hoursLabel, waiting, minutes, turn, consulting, route, token] = {
    en: ["My visit", "Room", "Room pending", "OPD hours", "Estimated wait", "min", "It’s your turn.", "In consultation", "Show route", "My token"],
    vi: ["Lượt khám của tôi", "Phòng", "Đang chờ phân phòng", "Giờ khám", "Dự kiến chờ", "phút", "Đã đến lượt bạn.", "Đang khám", "Chỉ đường", "Số của tôi"],
    es: ["Mi visita", "Sala", "Sala por asignar", "Horario de consulta", "Espera estimada", "min", "Es su turno.", "En consulta", "Ver ruta", "Mi turno"],
    zh: ["我的就诊", "诊室", "等待分配诊室", "门诊时间", "预计等待", "分钟", "轮到您了。", "就诊中", "查看路线", "我的排队号"],
    fr: ["Ma visite", "Salle", "Salle en attente", "Horaires", "Attente estimée", "min", "C’est votre tour.", "En consultation", "Itinéraire", "Mon ticket"],
    hi: ["मेरी विज़िट", "कमरा", "कमरा अभी तय नहीं हुआ", "ओपीडी समय", "अनुमानित प्रतीक्षा", "मिनट", "आपकी बारी है।", "परामर्श जारी है", "रास्ता दिखाएँ", "मेरा टोकन"],
  }[locale];
  const destination = CLINIC_ROOMS.find(room => room.code === visit?.room?.toUpperCase());
  return (
    <section aria-label={title} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-success-surface px-3 py-1 text-sm text-ink">
      {canChoose && (
        <select aria-label={pick} value={selected?.id ?? ""} onChange={event => choose(event.target.value)}
          className="min-h-11 min-w-0 max-w-full truncate rounded-lg border border-emerald-700 bg-surface px-2 font-bold focus-visible:ring-2 focus-visible:ring-emerald-800">
          <option disabled value="">{pick}</option>
          {choices.map(row => <option key={row.id} value={row.id}>{row.name} ({row.age}) · #{row.token_number}</option>)}
        </select>
      )}
      {visit && <>
      <strong className="break-all">{Number.isSafeInteger(visit.token) && visit.token > 0 && "#" + visit.token + " · "}{visit.status === "finished" ? t("queue.completedTitle") : visit.room ? `${room} ${visit.room}` : pending}</strong>
      {typeof hours === "string" && hours.trim() && <span className="break-words">{hoursLabel}: {hours}</span>}
      {visit.minutes !== null && <span>{`${waiting}: ${visit.minutes} ${minutes}`}</span>}
      {visit.status === "called" && <strong role="alert">{turn}<span className="sr-only"> {visit.room}</span></strong>}
      {visit.status === "consulting" && <span>{consulting}</span>}
      {destination && <button type="button" onClick={() => onLocate(destination.id)} className="min-h-11 rounded-lg bg-emerald-800 px-3 font-bold text-white hover:bg-emerald-900 focus-visible:ring-2">{route}</button>}
      <Link prefetch={false} href={`/queue/${visit.id}`} className="inline-flex min-h-11 items-center font-bold underline focus-visible:ring-2">{token}</Link>
      </>}
    </section>
  );
}

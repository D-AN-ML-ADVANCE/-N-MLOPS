"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { getPatientSession, isTodayVisit, patientHeaders, usePatientSession, type PatientSession } from "@/lib/auth";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { useI18n } from "@/lib/i18n";
import type { VisitJourney } from "@/lib/rooms";

type Visit = {
  owner: PatientSession;
  id: number;
  status: string;
  room: string | null;
  minutes: number | null;
  token: number;
};

async function currentVisit(owner: PatientSession, signal: AbortSignal): Promise<Visit | null> {
  // Pin credentials for the whole lookup. A late 401 must not clear a newer login.
  const headers = patientHeaders();
  async function read(path: string) {
    if (getPatientSession() !== owner || !headers.Authorization) throw new Error();
    const response = await fetchWithTimeout(apiUrl(path), { headers, signal, cache: "no-store" });
    if (!response.ok) throw new Error();
    return response.json();
  }

  const record = await read(`/patients/by-phone/${encodeURIComponent(owner.phone)}`);
  const id: number = record.id;
  if (record.requires_verification || record.phone !== owner.phone || !Number.isSafeInteger(id) || id <= 0 ||
      !["awaiting_assignment", "waiting", "called", "consulting"].includes(record.status)) return null;

  if (!isTodayVisit(record.created_at)) return null;

  const [journey, queue]: [VisitJourney, { patient_id: number; status: string; estimated_wait_minutes: number }] = await Promise.all([
    read(`/rooms/visits/${id}/journey?events_limit=0`),
    read(`/patients/${id}/queue-status`),
  ]);
  const { visit, current_room_code: code } = journey;
  if (visit.patient_id !== id || visit.phone !== owner.phone || queue.patient_id !== id ||
      queue.status !== visit.status || visit.status !== record.status) return null;
  const wait = queue.estimated_wait_minutes;
  return {
    owner, id, status: visit.status, token: visit.token_number,
    room: visit.status !== "awaiting_assignment" && typeof code === "string" ? code.trim() || null : null,
    minutes: visit.status === "waiting" && Number.isFinite(wait) && wait >= 0 ? wait : null,
  };
}

export function useMapVisit() {
  const owner = usePatientSession();
  const [visit, setVisit] = useState<Visit | null>(null);

  useEffect(() => {
    if (!owner) return;
    let timer: number | undefined;
    let request: AbortController | undefined;
    function stop() {
      window.clearTimeout(timer);
      request?.abort();
    }
    async function refresh() {
      stop();
      if (!owner || document.visibilityState !== "visible" || getPatientSession() !== owner) {
        setVisit(null);
        return;
      }
      request = new AbortController();
      const { signal } = request;
      const next = await currentVisit(owner, signal).catch(() => null);
      if (signal.aborted) return;
      setVisit(getPatientSession() === owner ? next : null);
      timer = window.setTimeout(refresh, 15000);
    }
    function offline() { stop(); setVisit(null); }
    void refresh();
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner]);

  return owner && visit?.owner === owner ? visit : null;
}

export default function MyVisit({ visit, hours, onLocate }: { visit: Visit | null; hours?: string; onLocate: (id: string) => void }) {
  const { locale } = useI18n();
  if (!visit) return null;
  const [title, room, pending, hoursLabel, waiting, minutes, turn, consulting, route, token] = {
    en: ["My visit", "Room", "Room pending", "OPD hours", "Estimated wait", "min", "It’s your turn.", "In consultation", "Show route", "My token"],
    vi: ["Lượt khám của tôi", "Phòng", "Đang chờ phân phòng", "Giờ khám", "Dự kiến chờ", "phút", "Đã đến lượt bạn.", "Đang khám", "Chỉ đường", "Số của tôi"],
    es: ["Mi visita", "Sala", "Sala por asignar", "Horario de consulta", "Espera estimada", "min", "Es su turno.", "En consulta", "Ver ruta", "Mi turno"],
    zh: ["我的就诊", "诊室", "等待分配诊室", "门诊时间", "预计等待", "分钟", "轮到您了。", "就诊中", "查看路线", "我的排队号"],
    fr: ["Ma visite", "Salle", "Salle en attente", "Horaires", "Attente estimée", "min", "C’est votre tour.", "En consultation", "Itinéraire", "Mon ticket"],
    hi: ["मेरी विज़िट", "कमरा", "कमरा अभी तय नहीं हुआ", "ओपीडी समय", "अनुमानित प्रतीक्षा", "मिनट", "आपकी बारी है।", "परामर्श जारी है", "रास्ता दिखाएँ", "मेरा टोकन"],
  }[locale];
  const destination = CLINIC_ROOMS.find(room => room.code === visit.room?.toUpperCase());
  return (
    <section aria-label={title} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm text-emerald-950">
      <strong className="break-all">{Number.isSafeInteger(visit.token) && visit.token > 0 && "#" + visit.token + " · "}{visit.room ? `${room} ${visit.room}` : pending}</strong>
      {typeof hours === "string" && hours.trim() && <span className="break-words">{hoursLabel}: {hours}</span>}
      {visit.minutes !== null && <span>{`${waiting}: ${visit.minutes} ${minutes}`}</span>}
      {visit.status === "called" && <strong role="alert">{turn}<span className="sr-only"> {visit.room}</span></strong>}
      {visit.status === "consulting" && <span>{consulting}</span>}
      {destination && <button type="button" onClick={() => onLocate(destination.id)} className="min-h-11 rounded-lg bg-emerald-800 px-3 font-bold text-white hover:bg-emerald-900 focus-visible:ring-2">{route}</button>}
      <Link prefetch={false} href={`/queue/${visit.id}`} className="inline-flex min-h-11 items-center font-bold underline focus-visible:ring-2">{token}</Link>
    </section>
  );
}

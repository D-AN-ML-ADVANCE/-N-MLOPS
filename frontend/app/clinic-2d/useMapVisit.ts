"use client";

import { useEffect, useRef, useState } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { getPatientSession, patientHeaders, usePatientSession, type PatientSession } from "@/lib/auth";
import type { VisitJourney } from "@/lib/rooms";

const selectionKey = "queueless.selectedVisit";
type Active = { id: number; name: string; age: number; token_number: number; status: string };
type Visit = {
  refreshing?: boolean;
  grant?:string;
  id: number;
  status: string;
  room: string | null;
  minutes: number | null;
  token: number;
  department?: string | null;
  remaining?: string[];
  step?: string;
  followUp?: string;
};

type Snapshot = { unavailable?: boolean; owner: PatientSession; choices: Active[]; selected?: Active; visit?: Visit };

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
  if (!Array.isArray(choices)) throw Error();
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

  if(selected && visit.token_number!==selected.token_number) return snapshot;
  const expected=(target||code)?.trim().toUpperCase();
  // These reads are independent only after the visit owner and ticket match.
  // A clinical target or completed visit has no room queue to fetch.
  const [permit, queue] = await Promise.all([
    selected && expected && (target || ['called', 'consulting'].includes(visit.status))
      ? read('/rooms/visits/' + id + '/map-access').catch(() => null) : null,
    selected && !target ? read('/patients/' + id + '/queue-status').catch(() => null) : null,
  ]);
  const grant=permit?.patient_id===id && permit.token_number===visit.token_number && permit.status===visit.status && typeof permit.room_code==='string' && permit.room_code.toUpperCase()===expected?expected:undefined;
  const context = {department:visit.service,step:visit.visit_step,grant};
  if (target) {
    if (!selected || !["p202", "p205", "p304"].includes(target)) return snapshot;
    return { ...snapshot, visit: { id, ...context, remaining:journey.care_remaining, status: "care", token: visit.token_number, room: target.toUpperCase(), minutes: null } };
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
      visit: { id, ...context, followUp: typeof plan?.follow_up_date==='string'?plan.follow_up_date:undefined, status: pending ? "pharmacy" : "finished", room: pending ? "P405" : null,
        token: visit.token_number, minutes: null } };
  }
  if (queue?.patient_id !== id || queue.status !== visit.status || visit.status !== selected.status) return snapshot;
  const wait = queue.estimated_wait_minutes;
  return { ...snapshot, visit: {
    id, ...context, status: visit.status, token: visit.token_number,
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
      const next: Snapshot | null = await currentVisit(owner, signal, pinned).catch(() => ({owner, choices: [], unavailable: true}));
      if (signal.aborted) return;
      if (next?.selected) pinned = next.selected;
      setVisit(getPatientSession() === owner ? next : null);
      timer = window.setTimeout(refresh, 15000);
    }
    function move(event: Event) {
      const detail = (event as CustomEvent<{visit:number; target:string}>).detail;
      if (!detail || !Number.isSafeInteger(detail.visit) || typeof detail.target!=='string') return;
      // Keep only the pinned identity while revalidating. The event cannot grant access.
      setVisit(previous => {
        const visit = previous?.visit;
        if (!visit || previous.owner !== owner || visit.id !== detail.visit) return null;
        return { owner: previous.owner, choices: [], visit: {
          id: visit.id, token: visit.token, refreshing: true, status: "refreshing", room: null, minutes: null,
        } };
      });
      void refresh();
    }
    window.addEventListener("ql:room-moved", move);
    function offline() { stop(); if (owner) setVisit({owner, choices: [], unavailable: true}); }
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

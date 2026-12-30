"use client";

import { roomById } from "@/lib/clinic2d-data";
import { useEffect, useMemo, useState } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import { clinicDepartment } from "@/lib/clinic-shared";

type Queue = {
  room: string;
  code: string;
  department?: string;
  doctor?: string;
  timing?: string;
  waiting: number;
  wait_minutes: number;
  current_token: number | null;
  room_calls?: {room:string;token:number}[];
  status_code?: string;
  status?: string;
};

function verifiedQueues(rows: Queue[]) {
  const unique = new Map<string, Queue | null>();
  for (const row of rows) {
    if (typeof row?.room !== "string") continue;
    const room = row.room.trim().toLowerCase();
    if (Array.isArray(row.room_calls) && typeof row.code==='string' && Object.hasOwn(DEPARTMENT_KEYS,row.code)) {
      const key='dept:'+row.code;
      unique.set(key, unique.has(key)?null:{...row,room});
      continue;
    }
    // The seeded OPDs use "Room 204" etc. These are display labels, not map IDs.
    if (!/^room [0-9]{1,4}$/.test(room) && roomById(room)?.category !== "kham") continue;
    const expected = clinicDepartment.get(room);
    const code = typeof row.code === "string" ? row.code.trim().toLowerCase() : "";
    const department = typeof row.department === "string" ? row.department.trim() : "";
    const matches = expected ? expected === code : Object.hasOwn(DEPARTMENT_KEYS, code) || department;
    // Count duplicates before filtering mismatches. Never guess which queue owns a room.
    unique.set(room, !unique.has(room) && matches ? { ...row, room, code, department } : null);
  }
  return [...unique.values()].filter((row): row is Queue => row !== null);
}

function servingToken(queue: Queue) {
  const token = queue.current_token;
  return !onBreak(queue) && typeof token === "number" && Number.isSafeInteger(token) && token > 0 ? token : null;
}

function onBreak(queue: Queue) {
  return queue.status_code === "break" || queue.status === "Closed" || queue.status === "Doctor on Break";
}

export function useRoomBoard() {
  const {t}=useI18n();
  const [queues, setQueues] = useState<Queue[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Cache the entire public board, not a request or timer per selection.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let expiry: number | undefined;
    function invalidate() {
      setFailed(true);
    }
    let pending = false;
    let retryAfter = 0;
    async function refresh() {
      if (!navigator.onLine) { invalidate(); return; }
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetchWithTimeout(apiUrl("/opds"), { signal, cache: "no-store" });
        if (!response.ok) throw new Error("OPD unavailable");
        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) throw new Error("Invalid OPD response");
        if (!signal.aborted && navigator.onLine) {
          window.clearTimeout(expiry);
          expiry = window.setTimeout(invalidate, 30000);
          const next = verifiedQueues(rows);
          setQueues(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
          retryAfter = 0;
          setFailed(false);
        }
      } catch {
        retryAfter = Date.now() + 60000;
        if (!signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => {
      if (Date.now() >= retryAfter) void refresh();
    }, 15000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("offline", invalidate);
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.clearTimeout(expiry);
      window.removeEventListener("offline", invalidate);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);

  const calls = useMemo(() => {
    const result: { code: string; token: number; department?:string }[] = [];
    if (!queues || failed) return result;
    for (const row of queues) {
      const code = row.room.toUpperCase();
      const token = servingToken(row);
      const department=Object.hasOwn(DEPARTMENT_KEYS,row.code)?t(DEPARTMENT_KEYS[row.code]):undefined;
      if (row.room_calls!==undefined) {
        if (!Array.isArray(row.room_calls)) continue;
        for (const call of row.room_calls) {
          if (typeof call?.room!=='string' || (!roomById(call.room.toLowerCase()) && !/^[BC](0[1-9]|[12]\d|3[0-6])$/i.test(call.room)) || !Number.isSafeInteger(call.token) || call.token<=0) continue;
          result.push({code:call.room.toUpperCase(),token:call.token,department});
        }
      } else if (token !== null) result.push({ code, token,department });
    }
    return [...new Map(result.map(item=>[JSON.stringify([item.department,item.code,item.token]),item])).values()];
  }, [failed, queues,t]);
  const busyKey = failed ? "" : queues?.filter(q => !onBreak(q) && q.waiting > 0 && q.wait_minutes >= 20).map(q => q.room).sort().join(",") ?? "";
  const busyRooms = useMemo(() => new Set(busyKey ? busyKey.split(",") : []), [busyKey]);
  const standby = failed ? [] : (queues ?? []).flatMap(row=>Object.hasOwn(DEPARTMENT_KEYS,row.code) && !onBreak(row) && Number.isSafeInteger(row.waiting) && row.waiting>=0 ? [{department:t(DEPARTMENT_KEYS[row.code]),count:row.waiting}] : []);
  return { calls, queues, failed, busyRooms, standby };
}

type Props = { roomId: string; board: ReturnType<typeof useRoomBoard> };

export default function RoomBoard({ roomId, board }: Props) {
  const { locale, t } = useI18n();
  const [unavailable, updateFailed, checking, idle, serving, hint, waiting, minutes] = {
    en: ["Queue unavailable", "Queue update failed", "Checking queue…", "No token being served", "Now serving", "Check your token for your assigned room.", "waiting", "min"],
    vi: ["Chưa có dữ liệu hàng chờ", "Không cập nhật được hàng chờ", "Đang kiểm tra…", "Chưa gọi số", "Đang gọi số", "Kiểm tra phòng được phân trên phiếu khám.", "người chờ", "phút"],
    es: ["Cola no disponible", "Error al actualizar la cola", "Consultando…", "Aún no se ha llamado a nadie", "Turno actual", "Consulte la sala asignada en su comprobante.", "en espera", "min"],
    zh: ["暂无排队信息", "排队信息更新失败", "正在查询…", "尚未叫号", "正在叫号", "请查看就诊凭条上的诊室信息。", "人等候", "分钟"],
    fr: ["File indisponible", "Échec de la mise à jour", "Vérification…", "Aucun appel en cours", "Numéro appelé", "Vérifiez la salle sur votre ticket.", "en attente", "min"],
    hi: ["कतार की जानकारी उपलब्ध नहीं है", "कतार अपडेट नहीं हो सकी", "कतार देख रहे हैं…", "अभी कोई टोकन नहीं बुलाया गया है", "अभी टोकन", "अपना कक्ष टोकन पर जाँचें।", "प्रतीक्षारत", "मिनट"],
  }[locale];
  const { queues, failed } = board;
  const suggested = clinicDepartment.get(roomId);
  const legacy = queues?.filter(row => row.code === suggested && row.room.startsWith("room "));
  const queue = queues?.find(row => row.room === roomId) ?? (legacy?.length === 1 ? legacy[0] : null);
  const code = suggested ?? queue?.code;
  const label = code && Object.hasOwn(DEPARTMENT_KEYS, code) ? t(DEPARTMENT_KEYS[code]) : queue?.department;
  if (!label) return null;
  const token = board.calls.find(c=>c.code===roomId.toUpperCase())?.token ?? (queue && queue.room_calls===undefined ? servingToken(queue) : null);
  let message = unavailable;
  if (failed && queues) message = updateFailed;
  else if (!failed && !queues) message = checking;
  else if (!failed && queue && onBreak(queue)) message = t("status.onBreak");
  else if (!failed && !token && (queue?.current_token === null || queue?.room_calls)) message = idle;
  else if (!failed && token) {
    message = `${serving} #${token}`;
  }

  return (
    <div role="status" aria-atomic="true" className="mt-3 flex flex-wrap items-center justify-between gap-1 rounded-xl bg-slate-900 px-3 py-2 text-sm text-white">
      <span className="text-slate-100">{label}</span>
      {!failed && queue && queue.room !== roomId && (
        <p className="order-last w-full border-t border-slate-600 pt-1 text-xs text-amber-100">
          <b>OPD: {queue.room.toUpperCase()}</b> · {hint}
        </p>
      )}
      <strong className="block text-emerald-200 tabular-nums">{message}</strong>
      {!failed && queue && !onBreak(queue) && Number.isSafeInteger(queue.waiting) && queue.waiting >= 0 && Number.isFinite(queue.wait_minutes) && queue.wait_minutes >= 0 && (
        <span className="w-full text-xs">{`${queue.waiting} ${waiting} · ~${queue.wait_minutes} ${minutes}`}</span>
      )}
    </div>
  );
}

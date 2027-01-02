"use client";

/** Manage legacy room shifts or assign V2 shifts from the department directory. */

import { useCallback, useEffect, useRef, useState } from "react";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import {
  type Directory,
  type OperationalShift,
  eligibleStaff,
  checkInShift,
  createRoom,
  createShift,
  errorText,
  listRooms,
  type RoomInfo,
  legacyShifts,
} from "@/lib/rooms";

import { clinicDepartment, floorName } from "@/lib/clinic-shared";

const catalog = Array.from(clinicDepartment, ([id, department]) => ({ id, code: id.toUpperCase(), department }))
  .sort((a, b) => a.department.localeCompare(b.department));

export function isMappedRoom(room: RoomInfo) {
  const service = clinicDepartment.get(room.code.toLowerCase());
  return !!service && room.code === room.code.toUpperCase() && room.department_code === service
    && room.services.length === 1 && room.services[0].service_code === service;
}

const mapLabels = {
  vi: ["Phòng khám theo bản đồ 3D", "Chọn phòng để xếp ca. Mã phòng và khoa được cố định theo bản đồ.", "Ngoài danh mục · không mở ca mới"],
  en: ["3D map clinics", "Select a room to schedule a shift. Room codes and departments follow the map.", "Outside the catalog · no new shifts"],
  es: ["Consultas del mapa 3D", "Selecciona la sala para asignar turno. El mapa fija código y servicio.", "Fuera del catálogo · sin nuevos turnos"],
  fr: ["Consultations du plan 3D", "Choisissez une salle. Le plan fixe le code et le service.", "Hors catalogue · pas de nouvelle garde"],
  zh: ["3D 地图诊室", "请选择诊室排班。房间号和科室按地图固定。", "不在目录内 · 不可新增排班"],
  hi: ["3D मानचित्र के क्लिनिक", "शिफ्ट के लिए कमरा चुनें। कोड और विभाग मानचित्र के अनुसार तय हैं।", "सूची से बाहर · नई शिफ्ट नहीं"],
};

/** Backend RoomServiceIn rejects avg_minutes <= 0 or > 240. */
export const MAX_AVG_MINUTES = 240;

/**
 * Parse the avg-minutes input: blank means "use server default" (null);
 * anything non-numeric, non-finite, <= 0 or > 240 is rejected instead of being
 * sent as NaN/Infinity (JSON.stringify turns both into null silently).
 */
export function avgMinutesInput(raw: string): { ok: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AVG_MINUTES) return { ok: false, value: null };
  return { ok: true, value: n };
}

/** True only when both datetime-local values parse and close strictly after open. */
export function isValidShiftWindow(openAt: string, closeAt: string): boolean {
  const openMs = new Date(openAt + "+07:00").getTime();
  const closeMs = new Date(closeAt + "+07:00").getTime();
  return Number.isFinite(openMs) && Number.isFinite(closeMs) && closeMs > openMs;
}

function localInputValue(date: Date): string {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}

function utc(value: string | null) {
  if (!value) return NaN;
  return Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : value + "Z");
}

const copy = {
  vi: ["Xác nhận có mặt", "Trùng ca đã xếp. Chọn khung giờ khác.", "Sắp tới", "Ca đã hết giờ"],
  en: ["Check in", "Shift overlaps. Choose another time.", "Upcoming", "Shift already ended"],
  es: ["Confirmar asistencia", "Turnos superpuestos. Cambia el horario.", "Próximo", "Turno terminado"],
  fr: ["Confirmer la présence", "Chevauchement. Choisissez un autre horaire.", "À venir", "Vacation terminée"],
  hi: ["उपस्थिति दर्ज करें", "शिफ़्ट टकरा रही हैं। दूसरा समय चुनें।", "आगामी", "शिफ़्ट समाप्त"],
  zh: ["签到", "班次重叠，请更改时间。", "即将开始", "班次已结束"],
};

export default function RoomShifts({ directory, onCreated, managed, reloadManaged }: { directory?: Directory; onCreated?: () => void; managed?: OperationalShift[]; reloadManaged?: () => void } = {}) {
  const { t, locale } = useI18n();
  const [allRooms, setRooms] = useState<RoomInfo[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [shiftAction, setShiftAction] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "error" } | null>(null);
  const busyRef = useRef(false);

  // Room form
  const [roomCode, setRoomCode] = useState("");
  const scoped = catalog.filter(c => !directory || directory.departments.some(d => d.code.toLowerCase() === c.department));
  const rooms = allRooms.filter(r => isMappedRoom(r) && scoped.some(c => c.code === r.code));
  const excluded = allRooms.filter(r => !isMappedRoom(r));
  const missing = scoped.filter(c => !allRooms.some(r => r.code.toUpperCase() === c.code));
  const choice = missing.find(c => c.code === roomCode) ?? missing[0];
  const labels = mapLabels[locale];
  const [roomAvg, setRoomAvg] = useState("6");

  // Shift form
  const [shiftRoomId, setShiftRoomId] = useState("");
  const [staffName, setStaffName] = useState("");
  const [openAt, setOpenAt] = useState(() => localInputValue(new Date(Date.now())));
  const [closeAt, setCloseAt] = useState(() => localInputValue(new Date(Date.now() + 8 * 60 * 60 * 1000)));
  const [acceptsNew, setAcceptsNew] = useState(true);
  const legacy = !directory;
  const [inventory, setInventory] = useState<Awaited<ReturnType<typeof legacyShifts>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  function refresh() {
    setInventory(null);
    setRevision(n => n + 1);
  }
  useEffect(() => {
    if (!legacy) return;
    const controller = new AbortController();
    const { signal } = controller;
    let running = false;
    async function sync() {
      if (running || document.hidden) return;
      running = true;
      try {
        const result = await legacyShifts(signal);
        if (!signal.aborted) { setInventory(result); setFailed(false); }
      } catch {
        if (!signal.aborted) { setInventory(null); setFailed(true); }
      } finally { running = false; }
    }
    void sync();
    const timer = window.setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      controller.abort(); window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [legacy, revision]);
  const selected = rooms.find(r => r.id === Number(shiftRoomId));
  const shifts = inventory?.shifts.filter(s => s.room_id === selected?.id && s.status === "open") ?? [];
  const now = utc(inventory?.as_of ?? null);
  const current = shifts.find(s => utc(s.open_at) <= now && now < utc(s.close_at));
  const overlaps = shifts.some(s => Date.parse(openAt + "+07:00") < utc(s.close_at) && Date.parse(closeAt + "+07:00") > utc(s.open_at));
  const expired = Date.parse(closeAt + "+07:00") <= now;
  const text = copy[locale] ?? copy.en;
  const conflicts = managed?.filter(s => s.room_id === selected?.id && Date.parse(openAt + '+07:00') < utc(s.close_at) && Date.parse(closeAt + '+07:00') > utc(s.open_at)) ?? [];
  const blocked = loadError || !selected || (legacy ? !inventory || overlaps || expired : !managed || conflicts.length > 0);
  const deepLink = useRef(false);
  useEffect(() => {
    if (!loadingRooms && !deepLink.current && location.hash === "#shift-form") {
      deepLink.current = true;
      document.getElementById("shift-form")?.scrollIntoView();
    }
  }, [loadingRooms]);

  const candidates = directory ? eligibleStaff(directory, rooms.find(r => r.id === Number(shiftRoomId))?.department_code) : [];
  const assignee = candidates.find(s => s.id === Number(staffName));
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const loadRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const list = await listRooms();
      setRooms(list);
      setLoadError(false);
      setLoadErrorMessage("");
      // Functional update: never close over shiftRoomId (that made the
      // callback identity change on every room pick and re-fetch /rooms).
      const requested = new URLSearchParams(location.search).get("room");
      setShiftRoomId(prev => {
        const target = prev || requested || "";
        return list.some(r => isMappedRoom(r) && String(r.id) === target) ? target : "";
      });
    } catch (err) {
      setLoadError(true);
      setLoadErrorMessage(errorText(err, tRef.current("roomShifts.errorLoad"), tRef.current));
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  /** Serialize every mutating action: a rapid second click cannot double-POST. */
  async function withBusy(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    setShiftAction(false);
    if (!choice || loadError || loadingRooms) {
      setMessage({ text: t("roomShifts.errorCreate"), kind: "error" });
      return;
    }
    const avg = avgMinutesInput(roomAvg);
    if (!avg.ok) {
      setMessage({ text: t("roomShifts.errorCreate"), kind: "error" });
      return;
    }
    await withBusy(async () => {
      setMessage(null);
      try {
        const created = await createRoom({
          code: choice.code,
          name: t(DEPARTMENT_KEYS[choice.department]),
          department_code: choice.department,
          services: [{ service_code: choice.department, avg_minutes: avg.value }],
        });
        setMessage({ text: t("roomShifts.created", { code: created.code }), kind: "success" });
        setRoomCode("");
        setShiftRoomId(String(created.id));
        setStaffName("");
        onCreated?.();
        await loadRooms();
      } catch (err) {
        setMessage({
          text: errorText(err, t("roomShifts.errorCreate"), t),
          kind: "error",
        });
      }
    });
  }

  async function handleCreateShift(event: React.FormEvent) {
    event.preventDefault();
    setShiftAction(true);
    const roomIdNum = Number(shiftRoomId);
    if (
      blocked || !Number.isFinite(roomIdNum) ||
      roomIdNum <= 0 ||
      (directory ? !assignee : !staffName.trim()) ||
      !isValidShiftWindow(openAt, closeAt)
    ) {
      setMessage({ text: t("roomShifts.errorOpenShift"), kind: "error" });
      return;
    }
    await withBusy(async () => {
      setMessage(null);
      try {
        const created = await createShift({
          room_id: roomIdNum,
          staff_name: assignee?.name ?? staffName.trim(),
          assigned_user_id: assignee?.id,
          open_at: new Date(openAt + "+07:00").toISOString(),
          close_at: new Date(closeAt + "+07:00").toISOString(),
          accepts_new: acceptsNew,
        });
        setStaffName("");
        onCreated?.();
        setMessage({
          text: directory ? t("roomShifts.latestNotChecked", { id: created.id, room: selected?.code ?? created.room_id, staff: created.staff_name }) : utc(created.open_at) > now ? `${text[2]} · #${created.id}` : t("roomShifts.shiftOpened", { id: created.id }),
          kind: "success",
        });
      } catch (err) {
        setMessage({
          text: directory && err instanceof Error && err.message.includes('already has shift #') ? text[1] : errorText(err, t("roomShifts.errorOpenShift"), t),
          kind: "error",
        });
      } finally {
        if (legacy) refresh();
        else reloadManaged?.();
      }
    });
  }

  async function handleCheckIn() {
    if (!legacy || loadError || !current || current.checked_in_at) return;
    setShiftAction(true);
    await withBusy(async () => {
      setMessage(null);
      try {
        const checked = await checkInShift(current.id);
        setMessage({ text: !checked.accepts_new ? t("twin.checkInYes") : t("roomShifts.checkedIn", { id: checked.id }), kind: "success" });
      } catch (err) {
        setMessage({
          text: errorText(err, t("roomShifts.errorCheckIn"), t),
          kind: "error",
        });
      } finally {
        if (legacy) refresh();
      }
    });
  }

  const inputClass =
    "mt-1 min-h-11 w-full rounded-xl border border-border px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none";

  return (
    <section className="rounded-3xl border border-border bg-surface p-6 shadow-sm space-y-8" aria-busy={busy}>
      <div>
        <h2 className="text-base font-black text-slate-950">{t("roomShifts.heading")}</h2>
        <p className="mt-1 text-xs text-ink-subtle">
          {labels[1]}
        </p>
      </div>

      {!shiftAction && message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`rounded-2xl border p-3.5 text-xs font-semibold ${
            message.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.text}
        </p>
      )}

      <section aria-label={labels[0]} className="space-y-3">
        <h3 className="text-sm font-bold text-ink">{labels[0]} · {rooms.length}/{scoped.length}</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {scoped.map((map) => {
            const room = rooms.find(r => r.code === map.code);
            return <button key={map.id} type="button" data-map-room={map.code} disabled={!room || busy || loadError}
              aria-pressed={!!room && room.id === selected?.id}
              className="focus-ring flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left text-sm text-ink aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary disabled:opacity-50"
              onClick={() => {
                if (!room) return;
                setShiftRoomId(String(room.id)); setStaffName(""); setMessage(null);
                document.getElementById("shift-room")?.focus();
              }}>
              <strong>{map.code}</strong><span>{t(DEPARTMENT_KEYS[map.department])}<small className="block">{floorName[locale]} {map.id.startsWith('b') ? 2 : 1}</small></span>
            </button>;
          })}
        </div>
        {excluded.length > 0 && <details className="text-xs text-ink-muted">
          <summary className="cursor-pointer py-3">{labels[2]} ({excluded.length})</summary>
          {excluded.map(r => r.code).join(" · ")}
        </details>}
      </section>
      {choice && !loadingRooms && !loadError && <form onSubmit={handleCreateRoom} className="space-y-4" aria-busy={busy}>
        <h3 className="text-sm font-black text-ink">{t("roomShifts.createTitle")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-bold text-ink">{t("roomShifts.roomCode")} · {t("common.department")}
            <select id="room-code" className={inputClass} disabled={busy} value={choice.code} onChange={e => setRoomCode(e.target.value)}>
              {missing.map((map) => <option key={map.id} value={map.code}>{map.code} — {t(DEPARTMENT_KEYS[map.department])}</option>)}
            </select>
          </label>
          <div>
            <label htmlFor="room-avg" className="text-xs font-bold text-slate-700">
              {t("roomShifts.avgMinutes")}
            </label>
            <input
              id="room-avg"
              name="avg_minutes"
              type="number"
              min={1}
              max={MAX_AVG_MINUTES}
              step="0.5"
              value={roomAvg}
              onChange={(e) => setRoomAvg(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {t("roomShifts.createButton")}
        </button>
      </form>}

      <form id="shift-form" onSubmit={handleCreateShift} className="space-y-4 border-t border-slate-100 pt-6" aria-busy={busy}>
        <h3 className="text-sm font-black text-ink">{t("roomShifts.openShiftTitle")}</h3>
        {loadingRooms ? (
          <div role="status" aria-busy="true" aria-live="polite" className="space-y-3">
            <span className="sr-only">{t("rooms.loadingRooms")}</span>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse motion-reduce:animate-none rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : loadError && rooms.length === 0 ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-xs font-semibold text-danger">
            <span>{loadErrorMessage || t("roomShifts.errorLoad")}</span>
            <button
              type="button"
              onClick={() => void loadRooms()}
              disabled={busy || loadingRooms}
              className="inline-flex min-h-11 items-center px-2 text-xs font-bold underline disabled:opacity-50"
            >
              {t("common.retry")}
            </button>
          </div>
        ) : rooms.length === 0 ? (
          <p className="text-xs text-ink-subtle" role="status" aria-live="polite">
            {t("roomShifts.createFirst")}
          </p>
        ) : (
          <>
            {loadError && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900"
              >
                {t("state.staleTitle")} · {loadErrorMessage || t("roomShifts.errorLoad")}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="shift-room" className="text-xs font-bold text-slate-700">
                  {t("hospital.room")}
                </label>
                <select
                  id="shift-room" disabled={busy}
                  name="room_id"
                  value={selected ? shiftRoomId : ""}
                  onChange={(e) => {
                    setShiftRoomId(e.target.value);
                    setStaffName("");
                    setMessage(null);
                  }}
                  required
                  className={inputClass}
                >
                  <option value="">{t("doctorRoom.selectRoom")}</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.code + " — " + t(DEPARTMENT_KEYS[room.department_code!])}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="shift-staff" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.staffOnDuty")}
                </label>
                {directory ? <select required id="shift-staff" name="assigned_user_id" value={assignee?.id ?? ""}
                  className={inputClass} onChange={e => setStaffName(e.target.value)}>
                  <option value="">{candidates.length ? t("roomShifts.staffOnDuty") : locale === "vi" ? "Chưa có nhân viên đủ quyền trực trong khoa" : "No eligible staff in this department"}</option>
                  {candidates.map(s => <option key={s.id} value={s.id}>{s.name} (#{s.id})</option>)}
                </select> : <input
                  id="shift-staff"
                  name="staff_name"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  required
                  className={inputClass}
                />}
              </div>
              <div>
                <label htmlFor="shift-open" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.opensAt")} (ICT UTC+7)
                </label>
                <input
                  id="shift-open"
                  name="open_at"
                  type="datetime-local"
                  value={openAt}
                  onChange={(e) => setOpenAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="shift-close" className="text-xs font-bold text-slate-700">
                  {t("roomShifts.closesAt")} (ICT UTC+7)
                </label>
                <input
                  id="shift-close"
                  name="close_at"
                  type="datetime-local"
                  value={closeAt}
                  min={openAt || undefined}
                  onChange={(e) => setCloseAt(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>
            </div>
            {shiftAction && message && <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-danger" : "text-ink"}>{message.text}</p>}
            {conflicts.map(s => <div key={s.id} data-shift-conflict={s.id} className="space-y-2 rounded-xl border border-warning bg-canvas p-3 text-ink">
              <strong>{selected?.code} · #{s.id} · {text[1]}</strong>
              <p>{[s.open_at,s.close_at].map(v=>localInputValue(new Date(utc(v))).replace('T',' ')).join(' → ')} ICT</p>
              <button type="button" className="min-h-11 rounded-lg bg-primary px-4 font-bold text-on-primary" onClick={()=>{
                const card = document.getElementById('duty-'+s.id);
                card?.focus(); card?.scrollIntoView({block:'center'});
              }}>{{vi:'Xem ca và bàn giao',en:'View shift / hand over',es:'Ver turno y relevar',fr:'Voir la garde et transmettre',zh:'查看班次并交接',hi:'शिफ़्ट देखें और सौंपें'}[locale]} #{s.id} →</button>
            </div>)}
            {legacy && <div id="shift-inventory" className="space-y-2 rounded-xl border border-border bg-canvas p-3 text-sm text-ink">
              {!inventory ? failed ? <button type="button" onClick={refresh} className="min-h-11 underline">{t("roomShifts.errorLoad")} · {t("common.retry")}</button> : t("rooms.loadingRooms") : <>
                {selected && !current && <p>{t("twin.shiftClosed")}</p>}
                {shifts.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 [overflow-wrap:anywhere]">
                  <div><strong>{selected?.code} · #{s.id} · {s.staff_name}</strong>
                    <p>{[s.open_at, s.close_at].map(v => localInputValue(new Date(utc(v))).replace("T", " ")).join(" → ")} ICT</p>
                    <p>{current !== s ? text[2] : s.checked_in_at ? t("twin.checkInYes") : t("twin.checkInNo")}{!s.accepts_new && " · " + t("twin.notAccepting")}</p>
                  </div>
                  {current === s && !s.checked_in_at && <button id="shift-checkin" type="button" disabled={busy || loadError} onClick={handleCheckIn} className="min-h-11 rounded-xl bg-primary px-4 font-bold text-on-primary disabled:opacity-50">{text[0]} · {selected?.code}</button>}
                </div>)}
                {staffName.trim() && (expired || overlaps) && <p role="status" className="font-semibold text-danger">{text[expired ? 3 : 1]}</p>}
              </>}
            </div>}
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                name="accepts_new"
                type="checkbox"
                checked={acceptsNew}
                onChange={(e) => setAcceptsNew(e.target.checked)}
                className="h-6 w-6 rounded border-border-strong"
              />
              {t("roomShifts.acceptingNew")}
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy || blocked || !isValidShiftWindow(openAt, closeAt) || (directory ? !assignee : !staffName.trim())}
                className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {t("roomShifts.openButton")}
              </button>
            </div>
          </>
        )}
      </form>
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { portalFetch } from "@/lib/auth";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";

type Appointment = {
  patient_id: number;
  name: string;
  age: number;
  date: string;
  department: string;
  time: string;
  checked_in: boolean;
  status: "booked" | "due" | "late" | "missed" | "checked_in";
};

const copy = {
  en: {
    booked: "Booked", due: "Due now", late: "Late", missed: "Past", all: "All departments",
    title: "Follow-up appointments", empty: "No appointments for this date.", age: "Age",
    action: "Check in", confirm: "Confirm this patient has arrived?", done: "Checked in",
    next: "Check-in only records arrival. Register the visit separately to issue a token.",
    today: "Check-in is available only on the appointment date (ICT).",
    loadError: "Could not load appointments. Refresh to retry.",
    saveError: "Could not verify check-in. Refresh and check the appointment before retrying.",
  },
  vi: {
    booked: "Đã đặt", due: "Đến giờ", late: "Đến muộn", missed: "Đã qua", all: "Tất cả các khoa",
    title: "Lịch tái khám", empty: "Không có lịch hẹn ngày này.", age: "Tuổi",
    action: "Ghi nhận đã đến", confirm: "Xác nhận bệnh nhân này đã đến?", done: "Đã đến",
    next: "Thao tác này chỉ ghi nhận bệnh nhân đã đến. Đăng ký lượt khám riêng để cấp số.",
    today: "Chỉ ghi nhận đã đến vào ngày hẹn (ICT).",
    loadError: "Không tải được lịch hẹn. Làm mới để thử lại.",
    saveError: "Chưa xác minh được trạng thái đã đến. Làm mới và kiểm tra lịch hẹn trước khi thử lại.",
  },
  hi: {
    booked: "बुक किया गया", due: "अभी का समय", late: "देरी", missed: "बीता हुआ", all: "सभी विभाग",
    title: "फ़ॉलो-अप अपॉइंटमेंट", empty: "इस तारीख को कोई अपॉइंटमेंट नहीं है।", age: "आयु",
    action: "चेक इन करें", confirm: "पुष्टि करें कि यह मरीज़ आ गया है?", done: "चेक इन हो गया",
    next: "चेक इन से केवल आगमन दर्ज होता है। टोकन देने के लिए विज़िट का अलग से पंजीकरण करें।",
    today: "चेक इन केवल अपॉइंटमेंट की तारीख (ICT) पर उपलब्ध है।",
    loadError: "अपॉइंटमेंट लोड नहीं हुए। रीफ़्रेश करें।",
    saveError: "चेक इन की पुष्टि नहीं हुई। फिर से कोशिश करने से पहले रीफ़्रेश करके अपॉइंटमेंट जाँचें।",
  },
  fr: {
    booked: "Réservé", due: "En cours", late: "En retard", missed: "Passé", all: "Tous les services",
    title: "Rendez-vous de suivi", empty: "Aucun rendez-vous à cette date.", age: "Âge",
    action: "Noter l’arrivée", confirm: "Confirmer l’arrivée de ce patient ?", done: "Arrivée notée",
    next: "Seule l’arrivée est notée. Enregistrez la visite séparément pour délivrer un ticket.",
    today: "L’arrivée peut être notée uniquement le jour du rendez-vous (ICT).",
    loadError: "Impossible de charger les rendez-vous. Actualisez la liste.",
    saveError: "Arrivée non vérifiée. Actualisez et vérifiez le rendez-vous avant de réessayer.",
  },
  es: {
    booked: "Reservada", due: "En horario", late: "Con retraso", missed: "Pasada", all: "Todos los departamentos",
    title: "Citas de seguimiento", empty: "No hay citas para esta fecha.", age: "Edad",
    action: "Registrar llegada", confirm: "¿Confirma que ha llegado este paciente?", done: "Llegada registrada",
    next: "Solo se registra la llegada. Registre la visita por separado para emitir un turno.",
    today: "Solo se puede registrar la llegada el día de la cita (ICT).",
    loadError: "No se pudieron cargar las citas. Actualice la lista.",
    saveError: "No se pudo verificar la llegada. Actualice y revise la cita antes de volver a intentarlo.",
  },
  zh: {
    booked: "已预约", due: "当前时段", late: "已迟到", missed: "已过期", all: "全部科室",
    title: "复诊预约", empty: "当天没有预约。", age: "年龄",
    action: "签到", confirm: "确认这位患者已到达？", done: "已签到",
    next: "签到仅记录到达情况。请另行登记就诊以发放排队号。",
    today: "仅可在预约当天（ICT）签到。",
    loadError: "无法加载预约，请刷新重试。",
    saveError: "无法核实签到状态。请刷新并核对预约后再试。",
  },
};

function todayICT() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

async function appointments(day: string, signal?: AbortSignal): Promise<Appointment[]> {
  const res = await portalFetch(`/aftercare/appointments?day=${encodeURIComponent(day)}`, {
    cache: "no-store", signal,
  });
  if (!res.ok) throw new Error();
  const data: Appointment[] = await res.json();
  if (!Array.isArray(data) || data.some(row => row.date !== day)) throw new Error();
  return data.sort((a, b) => a.time.localeCompare(b.time));
}

function canCheckIn(row: Appointment) {
  return !row.checked_in && row.date === todayICT() &&
    (row.status === "booked" || row.status === "due" || row.status === "late");
}

const button = "min-h-11 rounded-xl px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

export default function AppointmentDesk() {
  const { t, locale } = useI18n();
  const c = copy[locale];
  const [day, setDay] = useState(todayICT);
  const [today, setToday] = useState(todayICT);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<"loadError" | "saveError" | null>(null);
  const [saving, setSaving] = useState<number | null>(null);

  const [filter, setFilter] = useState("");
  const [offline, setOffline] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    function disconnect() {
      pending.current?.abort();
      pending.current = null;
      setOffline(true);
    }
    async function load(quiet = false) {
      if (!navigator.onLine) return disconnect();
      setToday(todayICT());
      if (!day || saving !== null || document.hidden || pending.current) return;
      if (quiet && list.current?.contains(document.activeElement)) return;
      const controller = new AbortController();
      pending.current = controller;
      try {
        const data = await appointments(day, controller.signal);
        if (controller.signal.aborted) return;
        if (quiet && list.current?.contains(document.activeElement)) return;
        setRows(data);
        setError(previous => previous === "saveError" ? previous : null);
      } catch {
        if (!controller.signal.aborted) setError(previous => previous ?? "loadError");
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          setOffline(!navigator.onLine);
        }
      }
    }
    const resume = () => void load();
    resume();
    const timer = window.setInterval(() => void load(true), 30000);
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearInterval(timer);
      pending.current?.abort();
      pending.current = null;
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [day, revision, saving]);

  function refresh(date: string) {
    pending.current?.abort();
    if (date !== day) {
      setRows(null);
      setFilter("");
    }
    setError(null);
    setDay(date);
    setToday(todayICT());
    setRevision(n => n + 1);
  }

  async function checkIn(row: Appointment, department: string) {
    if (saving !== null || error || offline || !navigator.onLine || !canCheckIn(row)) return;
    if (!window.confirm(`${c.confirm}\n${row.name} · ${c.age}: ${row.age} · #${row.patient_id}\n${department} · ${row.date} ${row.time} ICT\n${c.next}`)) return;
    if (!navigator.onLine || !canCheckIn(row)) return refresh(day);
    pending.current?.abort();
    setSaving(row.patient_id);
    try {
      const latest = await appointments(day);
      const current = latest.find(item => item.patient_id === row.patient_id);
      if (!current || !canCheckIn(current) || current.time !== row.time ||
          current.department !== row.department || current.name !== row.name ||
          current.age !== row.age || !navigator.onLine || document.hidden) {
        setRows(latest);
        setError("saveError");
        return;
      }
      const res = await portalFetch(`/aftercare/visits/${row.patient_id}/check-in`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ time: row.time }),
      });
      if (!res.ok) throw new Error();
      setRows(list => list?.map(item => item.patient_id === row.patient_id ? { ...item, checked_in: true, status: "checked_in" } : item) ?? null);
    } catch {
      setError("saveError");
    } finally {
      setSaving(null);
    }
  }

  const departments = [...new Set(rows?.map(row => row.department))];
  const selected = departments.includes(filter) ? filter : "";
  const visible = selected ? rows?.filter(row => row.department === selected) : rows;
  const label = (key: string) => DEPARTMENT_KEYS[key] ? t(DEPARTMENT_KEYS[key]) : key;

  return (
    <section aria-labelledby="appointment-title" className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="appointment-title" className="mr-auto font-black">{c.title}</h2>
        <label className="flex min-w-0 items-center gap-2 font-semibold">
          <input type="date" aria-labelledby="appointment-title" value={day} disabled={saving !== null}
            onChange={e => refresh(e.target.value)} className="min-h-11 min-w-0 rounded-xl border border-border px-3 tabular-nums" /> ICT
        </label>
        <button type="button" className={`${button} border border-border hover:bg-slate-50`} disabled={!day || offline || saving !== null} onClick={() => refresh(day)}>{t("common.refresh")}</button>
      </div>
      <p className="my-3 text-slate-700">{c.next} <a href="#reception-intake" className="font-semibold text-teal-800 underline underline-offset-4">{t("reception.issueToken")}</a></p>
      {day && day !== today && <p className="mb-2">{c.today}</p>}
      {departments.length > 1 && (selected || (rows?.length ?? 0) > 5) && (
        <label className="mb-3 flex flex-wrap items-center gap-2 font-semibold">
          {t("common.department")}
          <select value={selected} onChange={event => setFilter(event.target.value)} disabled={saving !== null}
            className="min-h-11 max-w-full rounded-xl border border-border px-3 focus-visible:outline-2">
            <option value="">{c.all}</option>
            {departments.map(key => <option key={key} value={key}>{label(key)}</option>)}
          </select>
        </label>
      )}
      <div role="status">
        {(offline || error) ? <p className="py-2 font-semibold text-red-800">{offline ? t("state.offlineTitle") : error && c[error]}</p>
          : day && (!rows ? t("common.loading") : !rows.length && c.empty)}
      </div>
      <div>
        <ul ref={list} className="max-h-80 overflow-y-auto divide-y divide-border">
          {visible?.map(row => {
            const department = label(row.department);
            const status = row.checked_in ? "checked_in" : row.status;
            return (
              <li key={row.patient_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border py-3">
                <time className="font-bold tabular-nums">{row.time}</time>
                <div className="min-w-0 flex-1 basis-52 break-words"><strong>{row.name}</strong> · {c.age}: {row.age} · #{row.patient_id}</div>
                <span className="min-w-0 flex-1 basis-36 break-words">{department}</span>
                <strong className={status === "late" ? "text-amber-900" : status === "checked_in" || status === "due" ? "text-teal-800" : "text-slate-700"}>
                  {status === "checked_in" ? c.done : c[status]}
                </strong>
                {day === today && canCheckIn(row) && (
                  <button type="button" disabled={saving !== null || offline || !!error} onClick={() => checkIn(row, department)}
                    aria-label={`${c.action}: ${row.name}, ${row.time}`} className={`${button} bg-teal-800 text-white hover:bg-teal-900 focus-visible:-outline-offset-4`}>
                    {saving === row.patient_id ? t("common.loading") : c.action}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

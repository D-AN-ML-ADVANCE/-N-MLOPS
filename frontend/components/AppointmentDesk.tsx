"use client";

import { useEffect, useState } from "react";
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
};

const copy = {
  en: {
    title: "Follow-up appointments", empty: "No appointments for this date.", age: "Age",
    action: "Check in", confirm: "Confirm this patient has arrived?", done: "Checked in",
    next: "Check-in only records arrival. Register the visit separately to issue a token.",
    today: "Check-in is available only on the appointment date (IST).",
    loadError: "Could not load appointments. Refresh to retry.",
    saveError: "Could not verify check-in. Refresh and check the appointment before retrying.",
  },
  vi: {
    title: "Lịch tái khám", empty: "Không có lịch hẹn ngày này.", age: "Tuổi",
    action: "Ghi nhận đã đến", confirm: "Xác nhận bệnh nhân này đã đến?", done: "Đã đến",
    next: "Thao tác này chỉ ghi nhận bệnh nhân đã đến. Đăng ký lượt khám riêng để cấp số.",
    today: "Chỉ ghi nhận đã đến vào ngày hẹn (IST).",
    loadError: "Không tải được lịch hẹn. Làm mới để thử lại.",
    saveError: "Chưa xác minh được trạng thái đã đến. Làm mới và kiểm tra lịch hẹn trước khi thử lại.",
  },
  hi: {
    title: "फ़ॉलो-अप अपॉइंटमेंट", empty: "इस तारीख को कोई अपॉइंटमेंट नहीं है।", age: "आयु",
    action: "चेक इन करें", confirm: "पुष्टि करें कि यह मरीज़ आ गया है?", done: "चेक इन हो गया",
    next: "चेक इन से केवल आगमन दर्ज होता है। टोकन देने के लिए विज़िट का अलग से पंजीकरण करें।",
    today: "चेक इन केवल अपॉइंटमेंट की तारीख (IST) पर उपलब्ध है।",
    loadError: "अपॉइंटमेंट लोड नहीं हुए। रीफ़्रेश करें।",
    saveError: "चेक इन की पुष्टि नहीं हुई। फिर से कोशिश करने से पहले रीफ़्रेश करके अपॉइंटमेंट जाँचें।",
  },
  fr: {
    title: "Rendez-vous de suivi", empty: "Aucun rendez-vous à cette date.", age: "Âge",
    action: "Noter l’arrivée", confirm: "Confirmer l’arrivée de ce patient ?", done: "Arrivée notée",
    next: "Seule l’arrivée est notée. Enregistrez la visite séparément pour délivrer un ticket.",
    today: "L’arrivée peut être notée uniquement le jour du rendez-vous (IST).",
    loadError: "Impossible de charger les rendez-vous. Actualisez la liste.",
    saveError: "Arrivée non vérifiée. Actualisez et vérifiez le rendez-vous avant de réessayer.",
  },
  es: {
    title: "Citas de seguimiento", empty: "No hay citas para esta fecha.", age: "Edad",
    action: "Registrar llegada", confirm: "¿Confirma que ha llegado este paciente?", done: "Llegada registrada",
    next: "Solo se registra la llegada. Registre la visita por separado para emitir un turno.",
    today: "Solo se puede registrar la llegada el día de la cita (IST).",
    loadError: "No se pudieron cargar las citas. Actualice la lista.",
    saveError: "No se pudo verificar la llegada. Actualice y revise la cita antes de volver a intentarlo.",
  },
  zh: {
    title: "复诊预约", empty: "当天没有预约。", age: "年龄",
    action: "签到", confirm: "确认这位患者已到达？", done: "已签到",
    next: "签到仅记录到达情况。请另行登记就诊以发放排队号。",
    today: "仅可在预约当天（印度标准时间）签到。",
    loadError: "无法加载预约，请刷新重试。",
    saveError: "无法核实签到状态。请刷新并核对预约后再试。",
  },
};

function todayIST() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
}

const button = "min-h-11 rounded-xl px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

export default function AppointmentDesk() {
  const { t, locale } = useI18n();
  const c = copy[locale];
  const [day, setDay] = useState(todayIST);
  const [today, setToday] = useState(todayIST);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<"loadError" | "saveError" | null>(null);
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayIST()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!day) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await portalFetch(`/aftercare/appointments?day=${encodeURIComponent(day)}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const data: Appointment[] = await res.json();
        if (!Array.isArray(data) || data.some(row => row.date !== day)) throw new Error();
        if (!controller.signal.aborted) setRows(data.sort((a, b) => a.time.localeCompare(b.time)));
      } catch {
        if (!controller.signal.aborted) setError("loadError");
      }
    }
    void load();
    return () => controller.abort();
  }, [day, revision]);

  function refresh(date: string) {
    setRows(null);
    setError(null);
    setDay(date);
    setToday(todayIST());
    setRevision(n => n + 1);
  }

  async function checkIn(row: Appointment, department: string) {
    if (saving !== null || error || row.checked_in || row.date !== todayIST()) return;
    if (!window.confirm(`${c.confirm}\n${row.name} · ${c.age}: ${row.age} · #${row.patient_id}\n${department} · ${row.date} ${row.time} IST\n${c.next}`)) return;
    if (row.date !== todayIST()) return refresh(day);
    setSaving(row.patient_id);
    try {
      const res = await portalFetch(`/aftercare/visits/${row.patient_id}/check-in`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ time: row.time }),
      });
      if (!res.ok) throw new Error();
      setRows(list => list?.map(item => item === row ? { ...item, checked_in: true } : item) ?? null);
    } catch {
      setError("saveError");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section aria-labelledby="appointment-title" className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="appointment-title" className="mr-auto font-black">{c.title}</h2>
        <label className="flex min-w-0 items-center gap-2 font-semibold">
          <input type="date" aria-labelledby="appointment-title" value={day} disabled={saving !== null}
            onChange={e => refresh(e.target.value)} className="min-h-11 min-w-0 rounded-xl border border-border px-3 tabular-nums" /> IST
        </label>
        <button type="button" className={`${button} border border-border hover:bg-slate-50`} disabled={!day || saving !== null} onClick={() => refresh(day)}>{t("common.refresh")}</button>
      </div>
      <p className="my-3 text-slate-700">{c.next} <a href="#reception-intake" className="font-semibold text-teal-800 underline underline-offset-4">{t("reception.issueToken")}</a></p>
      {day && day !== today && <p className="mb-2">{c.today}</p>}
      {error && <p role="alert" className="py-2 font-semibold text-red-800">{c[error]}</p>}
      <div aria-live="polite">
        {day && !error && (!rows ? t("common.loading") : !rows.length && c.empty)}
        <ul className="max-h-80 overflow-y-auto divide-y divide-border">
          {rows?.map(row => {
            const department = DEPARTMENT_KEYS[row.department] ? t(DEPARTMENT_KEYS[row.department]) : row.department;
            return (
              <li key={row.patient_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border py-3">
                <time className="font-bold tabular-nums">{row.time}</time>
                <div className="min-w-0 flex-1 basis-52 break-words"><strong>{row.name}</strong> · {c.age}: {row.age} · #{row.patient_id}</div>
                <span className="min-w-0 flex-1 basis-36 break-words">{department}</span>
                {row.checked_in ? <strong className="text-teal-800">{c.done}</strong> : day === today && (
                  <button type="button" disabled={saving !== null || !!error} onClick={() => checkIn(row, department)}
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

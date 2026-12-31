"use client";

import { HOSPITAL_OFFSET, HOSPITAL_TIME_ZONE, hospitalInstant } from "@/lib/format";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { patientFetch, usePatientSession } from "@/lib/auth";
import { roomById } from "@/lib/clinic2d-data";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import { Medicines, type Medicine } from "@/components/Medicines";
import FollowUpBooking from "./FollowUpBooking";

type Plan = {
  medicines?: Medicine[];
  patient_id: number;
  name: string;
  age: number;
  department: string;
  token_number: number;
  rx_ref: string | null;
  pharmacy_status: "pending" | "dispensed" | null;
  follow_up_date: string | null;
  follow_up_department: string | null;
  created_at: string;
};

const copy = {
  en: ["Aftercare · Private", "No plans for completed visits yet.", "Prescription ID", "Awaiting pickup", "Dispensed", "Pharmacy", "Follow-up reminder", "Not a booked appointment. Register on the day of your visit.", "Register"],
  vi: ["Sau khám · Riêng tư", "Chưa có kế hoạch sau khám.", "Mã đơn thuốc", "Chờ nhận thuốc", "Đã cấp thuốc", "Nhà thuốc", "Nhắc tái khám", "Đây không phải lịch hẹn. Hãy đăng ký vào ngày đến khám.", "Đăng ký"],
  hi: ["परामर्श के बाद · निजी", "पूरी हुई मुलाकातों के लिए अभी कोई योजना नहीं है।", "पर्चे का आईडी", "दवा लेना बाकी है", "दवा दी गई", "फ़ार्मेसी", "दोबारा जाँच की याद दिलाने की तारीख", "यह बुकिंग नहीं है। आने के दिन पंजीकरण करें।", "पंजीकरण करें"],
  es: ["Después de la consulta · Privado", "Aún no hay planes para consultas finalizadas.", "ID de receta", "Pendiente de recogida", "Dispensada", "Farmacia", "Recordatorio de revisión", "No es una cita reservada. Regístrese el día de la visita.", "Registrarse"],
  fr: ["Après la consultation · Privé", "Aucun plan pour les consultations terminées.", "Référence de l’ordonnance", "À retirer", "Délivrée", "Pharmacie", "Rappel de suivi", "Ce n’est pas une réservation. Inscrivez-vous le jour de votre visite.", "S’inscrire"],
  zh: ["诊后安排 · 私密", "已结束的就诊暂无诊后安排。", "处方编号", "待取药", "已发药", "药房", "复诊提醒", "此提醒不代表已预约。请在就诊当天挂号。", "挂号"],
};

const pharmacy = roomById("p405");
const link = "inline-flex min-h-11 items-center font-semibold text-blue-700 underline";

type Props = { patientId?: number };

export default function MyAftercare({ patientId }: Props) {
  const owner = usePatientSession();
  const { locale } = useI18n();
  const [expandedFor, setExpandedFor] = useState<typeof owner>(null);
  const open = !!owner && expandedFor === owner;

  useEffect(() => {
    if (!open) return;
    function close() { setExpandedFor(null); }
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", close);
    return () => {
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", close);
    };
  }, [open]);

  if (!owner) return null;
  return (
    <section className="my-4 rounded-xl border border-border bg-surface px-4 text-sm text-ink">
      <button type="button" aria-expanded={open} onClick={() => setExpandedFor(open ? null : owner)}
        className="flex min-h-11 w-full items-center justify-between gap-2 font-bold">
        {copy[locale][0]} <ChevronDown aria-hidden size={18} className={open ? "rotate-180" : ""} />
      </button>
      {open && <CompletedPlans key={patientId} patientId={patientId} />}
    </section>
  );
}

function Reminder({ day, time }: { day: string; time: string | null }) {
  const {locale} = useI18n();
  const [add, title] = {
    en: ["Add to calendar", "Follow-up reminder"], vi: ["Thêm vào lịch", "Nhắc tái khám"],
    es: ["Añadir al calendario", "Recordatorio de revisión"], fr: ["Ajouter au calendrier", "Rappel de suivi"],
    hi: ["कैलेंडर में जोड़ें", "अगली जाँच का अनुस्मारक"], zh: ["添加到日历", "复诊提醒"],
  }[locale];
  function download() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const utc = (date: Date) => date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const start = time ? Date.parse(`${day}T${time}:00${HOSPITAL_OFFSET}`) : null;
    const dates = start === null ? ["DTSTART;VALUE=DATE:" + day.replaceAll("-", "")] : [
      "DTSTART:" + utc(new Date(start)), "DTEND:" + utc(new Date(start + 30 * 60000)), "CLASS:PRIVATE",
    ];
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//QueueLess//Reminder//EN", "BEGIN:VEVENT",
      "UID:"+crypto.randomUUID()+"@queueless", "DTSTAMP:" + utc(new Date()), ...dates,
      "SUMMARY:"+title, time ? "TRANSP:OPAQUE" : "TRANSP:TRANSPARENT", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], {type:"text/calendar;charset=utf-8"}));
    a.download = "reminder.ics"; a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return <button type="button" className={link+" mr-5"} onClick={download}>{add}</button>;
}

function CompletedPlans({ patientId }: Props) {
  const { locale, t } = useI18n();
  const [, empty, rx, pending, dispensed, counter, reminder, notice, register] = copy[locale];
  const [plans, setPlans] = useState<Plan[] | null | "error">(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await patientFetch("/aftercare/mine", { cache: "no-store", signal });
        if (!res.ok) throw Error();
        const rows: Plan[] = await res.json();
        if (!Array.isArray(rows)) throw Error();
        if (!signal.aborted) setPlans(rows);
      } catch {
        if (!signal.aborted) setPlans("error");
      }
    }
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [attempt]);

  if (plans === "error") return <p role="alert">{t("verify.errorUnreachable")} <button type="button" className={link}
    onClick={() => { setPlans(null); setAttempt(n => n + 1); }}>{t("common.retry")}</button></p>;
  if (!plans) return <p role="status" className="pb-3">{t("common.loading")}</p>;
  const rows = patientId === undefined ? plans : plans.filter(p => p.patient_id === patientId);
  if (!rows.length) return <p className="pb-3 text-ink-muted">{empty}</p>;

  const department = (code: string) => DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : code;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: HOSPITAL_TIME_ZONE });
  return rows.map(p => (
    <article key={p.patient_id} className="border-t border-border py-3 [overflow-wrap:anywhere]">
      <strong>{p.name} · {p.age}</strong>
      <p className="text-ink-muted">#{p.token_number} · {department(p.department)} · {date.format(hospitalInstant(p.created_at))}</p>
      {p.rx_ref && <div className="mt-2">
        <p>{rx}: <bdi className="font-mono">{p.rx_ref}</bdi> · {p.pharmacy_status === "dispensed" ? dispensed : pending}</p>
        {!!p.medicines?.length && <Medicines items={p.medicines} />}
        {p.pharmacy_status === "pending" && pharmacy && <a className={link} href={`/clinic-2d?room=${pharmacy.id}`}>
          {counter} {pharmacy.code} · {t("clinic.mapLink")}
        </a>}
      </div>}
      {p.follow_up_date && p.follow_up_department && <div className="mt-2">
        <p>{reminder}: <strong><time dateTime={p.follow_up_date}>{date.format(new Date(p.follow_up_date))}</time> · {department(p.follow_up_department)}</strong></p>
        <FollowUpBooking key={`${p.follow_up_date}:${p.follow_up_department}`} visit={p.patient_id}
          day={p.follow_up_date} department={p.follow_up_department}
          calendar={(day, time) => <Reminder day={day} time={time} />}>
          <p className="text-ink-muted">{notice}</p>
          <a className={link + " mr-5"} href={`/register?department=${encodeURIComponent(p.follow_up_department)}`}>{register}</a>
        </FollowUpBooking>
      </div>}
    </article>
  ));
}

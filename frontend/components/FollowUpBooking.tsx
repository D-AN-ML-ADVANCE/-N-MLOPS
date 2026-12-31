import { HOSPITAL_OFFSET } from "@/lib/format";
import { useEffect, useState, type ReactNode } from "react";
import { patientFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

type Availability = {
  status: "available" | "full" | "unavailable" | "booked" | "due" | "late" | "missed" | "checked_in" | "expired";
  mutable: boolean;
  slots: string[];
  booked: string | null;
  checked_in: boolean;
  date: string;
  department: string;
};

type Props = {
  visit: number;
  day: string;
  department: string;
  calendar: (day: string, time: string | null) => ReactNode;
  children: ReactNode;
};

const copy = {
  en: ["Choose a time", "Book appointment", "Change time", "Cancel appointment", "Confirm cancellation", "Keep appointment", "Booked", "Checked in", "No times available.", "Availability changed. Review the updated times.", "Could not verify your booking. Retry to check its status.", "Appointment cancelled."],
  vi: ["Chọn giờ", "Đặt lịch", "Đổi giờ", "Hủy lịch", "Xác nhận hủy", "Giữ lịch", "Đã đặt", "Đã đến", "Không còn giờ trống.", "Lịch đã thay đổi. Hãy xem lại các giờ trống.", "Không thể xác minh lịch hẹn. Hãy thử lại để kiểm tra.", "Đã hủy lịch."],
  hi: ["समय चुनें", "अपॉइंटमेंट बुक करें", "समय बदलें", "अपॉइंटमेंट रद्द करें", "रद्द करने की पुष्टि करें", "अपॉइंटमेंट रखें", "बुक किया गया", "चेक-इन हो गया", "कोई समय उपलब्ध नहीं है।", "उपलब्धता बदल गई है। नए समय देखें।", "बुकिंग की पुष्टि नहीं हो सकी। स्थिति देखने के लिए फिर कोशिश करें।", "अपॉइंटमेंट रद्द हो गया।"],
  es: ["Elija una hora", "Reservar cita", "Cambiar hora", "Cancelar cita", "Confirmar cancelación", "Mantener cita", "Cita reservada", "Llegada registrada", "No hay horas disponibles.", "La disponibilidad cambió. Revise las horas actualizadas.", "No se pudo verificar su cita. Inténtelo de nuevo para consultar su estado.", "Cita cancelada."],
  fr: ["Choisir une heure", "Réserver", "Changer d’heure", "Annuler le rendez-vous", "Confirmer l’annulation", "Garder le rendez-vous", "Rendez-vous réservé", "Arrivée enregistrée", "Aucun créneau disponible.", "Les disponibilités ont changé. Vérifiez les nouveaux horaires.", "Impossible de vérifier le rendez-vous. Réessayez pour consulter son état.", "Rendez-vous annulé."],
  zh: ["选择时间", "预约", "更改时间", "取消预约", "确认取消", "保留预约", "已预约", "已签到", "暂无可用时段。", "可用时段已变更，请重新查看。", "无法确认预约，请重试以查看状态。", "已取消预约。"],
};

// Available, full, unavailable, expired, due, late, missed, reception guidance.
const states = {
  en: ["Times available", "All times booked", "Online booking unavailable", "Follow-up date has passed", "Appointment due now", "Running late", "Missed appointment", "Please contact reception."],
  vi: ["Còn giờ trống", "Đã kín lịch", "Không thể đặt lịch trực tuyến", "Đã qua ngày tái khám", "Đến giờ khám", "Đã trễ giờ khám", "Đã lỡ lịch hẹn", "Vui lòng liên hệ quầy tiếp đón."],
  hi: ["समय उपलब्ध हैं", "सभी समय बुक हैं", "ऑनलाइन बुकिंग उपलब्ध नहीं है", "फॉलो-अप की तारीख बीत गई है", "अभी अपॉइंटमेंट का समय है", "अपॉइंटमेंट में देर हो गई है", "अपॉइंटमेंट छूट गया", "कृपया रिसेप्शन से संपर्क करें।"],
  es: ["Hay horas disponibles", "Todas las horas reservadas", "Reserva en línea no disponible", "La fecha de seguimiento ya pasó", "Es la hora de su cita", "Llega tarde", "Cita perdida", "Contacte con recepción."],
  fr: ["Créneaux disponibles", "Tous les créneaux sont pris", "Réservation en ligne indisponible", "Date de suivi passée", "C’est l’heure de votre rendez-vous", "Vous êtes en retard", "Rendez-vous manqué", "Veuillez contacter l’accueil."],
  zh: ["有可预约时段", "时段已约满", "暂不支持在线预约", "复诊日期已过", "已到预约时间", "已迟到", "已错过预约", "请联系接待处。"],
};

const clock = () => Date.now();

function start(day: string, time: string) {
  return Date.parse(`${day}T${time}:00${HOSPITAL_OFFSET}`);
}

export default function FollowUpBooking(props: Props) {
  return <Booking key={JSON.stringify([props.visit, props.day, props.department])} {...props} />;
}

function Booking({ visit, day, department, calendar, children }: Props) {
  const { locale, t } = useI18n();
  const [choose, book, change, cancel, confirm, keep, booked, arrived, empty, conflict, error, cancelled] = copy[locale];
  const [availableLabel, full, unavailable, expired, due, late, missed, reception] = states[locale];
  const labels = { available: availableLabel, full, unavailable, expired, due, late, missed, booked, checked_in: arrived };
  const [now, setNow] = useState(0);
  const [data, setData] = useState<Availability>();
  const [selection, setSelection] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [notice, setNotice] = useState<"conflict" | "cancelled" | null>(null);
  const path = `/aftercare/visits/${visit}/slots`;

  useEffect(() => {
    if (status === "saving") return;
    function refresh() {
      if (!document.hidden) setStatus("loading");
    }
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [status]);

  useEffect(() => {
    if (!data || status !== "ready") return;
    // Revalidate at slot boundaries, even if the regular poll is still pending.
    const boundaries = [...data.slots, ...(data.booked ? [data.booked] : [])].map(time => start(day, time));
    if (data.booked) boundaries.push(start(day, data.booked) + 30 * 60000);
    boundaries.push(start(day, "00:00") + 86400000);
    const next = Math.min(...boundaries.filter(time => time > now));
    if (!Number.isFinite(next) || next - now > 86400000) return;
    const timer = window.setTimeout(() => setStatus("loading"), Math.max(0, next - clock()));
    return () => window.clearTimeout(timer);
  }, [data, day, now, status]);

  useEffect(() => {
    if (status !== "loading" && status !== "ready") return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await patientFetch(path, { signal, cache: "no-store" });
        if (!res.ok) throw Error();
        const current: Availability = await res.json();
        if (signal.aborted) return;
        if (current.date !== day || current.department !== department) throw Error();
        if (data && (current.booked !== data.booked || current.status !== data.status ||
            current.mutable !== data.mutable || (selection && !current.slots.includes(selection)))) {
          setSelection("");
          setConfirming(false);
          setNotice(current.mutable ? "conflict" : null);
        }
        setNow(clock());
        setData(current);
        setStatus("ready");
      } catch {
        if (!signal.aborted) setStatus("error");
      }
    }
    const timer = window.setTimeout(load, status === "loading" ? 0 : 30000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [path, status, day, department, data, selection]);

  const future = data?.booked ? start(day, data.booked) > now : start(day, "00:00") + 86400000 > now;
  const editable = data?.mutable && future && !data.checked_in &&
    (data.booked ? data.status === "booked" : data.status === "available");
  const available = data?.slots.filter(time => time !== data.booked && start(day, time) > now) ?? [];

  async function save(time: string | null) {
    if (!data || !editable || status !== "ready" || document.hidden) return;
    if (time === null ? !data.booked : !available.includes(time)) return;
    if ((data.booked && start(day, data.booked) <= clock()) || (time && start(day, time) <= clock())) {
      setStatus("loading");
      return;
    }
    setStatus("saving");
    setNotice(null);
    setConfirming(false);
    setSelection("");
    try {
      const res = await patientFetch(path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected: data.booked, time }),
      });
      if (res.status === 409) {
        setNotice("conflict");
        setStatus("loading");
        return;
      }
      if (!res.ok) throw Error();
      const updated: Availability = await res.json();
      if (updated.date !== day || updated.department !== department) throw Error();
      setNow(clock());
      setData(updated);
      if (!time) setNotice("cancelled");
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  const action = "min-h-11 rounded-lg px-3 font-semibold focus-visible:outline-2 focus-visible:outline-blue-700";
  if (status === "error") return <p role="alert">{error} <button type="button" className={action + " text-blue-700 underline"}
    onClick={() => setStatus("loading")}>{t("common.retry")}</button></p>;
  if (!data || status === "loading") return <p role="status">{t("common.loading")}</p>;
  const needsReception = ["due", "late", "missed"].includes(data.status);
  return <>
    <div role="status" className="mt-1">
      {notice && <p>{notice === "conflict" ? conflict : cancelled}</p>}
      <strong className="tabular-nums">{labels[data.status]}{data.booked && ` · ${data.booked} UTC+7`}</strong>
      {needsReception && <p>{reception}</p>}
      {status === "saving" && <p>{t("common.loading")}</p>}
    </div>
    {editable && <fieldset disabled={status === "saving"} className="my-2 flex min-w-0 flex-wrap items-center gap-2">
      {confirming ? <>
        <button type="button" className={action + " bg-red-700 text-white hover:bg-red-800"} onClick={() => save(null)}>{confirm}</button>
        <button type="button" className={action + " hover:underline"} onClick={() => setConfirming(false)}>{keep}</button>
      </> : <>
        {available.length ? <>
          <select aria-label={`${choose} (UTC+7)`} className="min-h-11 max-w-full rounded-lg border border-border bg-surface px-2 tabular-nums focus-visible:outline-blue-700"
            value={selection} onChange={e => setSelection(e.target.value)}>
            <option value="">{choose} (UTC+7)</option>
            {available.map(time => <option key={time} value={time}>{time} UTC+7</option>)}
          </select>
          <button type="button" disabled={!available.includes(selection)} className={action + " bg-blue-700 text-white hover:bg-blue-800 disabled:bg-slate-600 disabled:cursor-not-allowed"}
            onClick={() => save(selection)}>{data.booked ? change : book}</button>
        </> : <p className="text-ink-muted">{empty}</p>}
        {data.booked && <button type="button" className={action + " text-red-700 hover:underline"} onClick={() => setConfirming(true)}>{cancel}</button>}
      </>}
    </fieldset>}
    {status === "ready" && future && !data.checked_in && (data.booked ? data.status === "booked" : data.status === "available" || data.status === "full") && <>
      {!data.booked && children}
      {calendar(day, data.booked)}
    </>}
  </>;
}

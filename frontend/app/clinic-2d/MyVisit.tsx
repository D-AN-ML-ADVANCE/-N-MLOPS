"use client";

import CarePreview from '@/components/CarePreview';
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import { getPatientSession, patientHeaders, usePatientSession, type PatientSession } from "@/lib/auth";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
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
  const permit=selected && expected && (target || ['called','consulting'].includes(visit.status))
    ? await read('/rooms/visits/'+id+'/map-access').catch(()=>null):null;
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
  const queue = await read(`/patients/${id}/queue-status`).catch(() => null);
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

// Local checklist only. It never verifies insurance, changes priority or submits personal data.
function VisitChecklist({minor,status,room,department}:{department?:string|null;minor:boolean;status:string;room:string|null}) {
  const [coverage,setCoverage]=useState('');
  const [reason,setReason]=useState('');
  const records:Record<string,string>={
    general:'đơn thuốc cũ và danh sách thuốc đang dùng',
    dental:'phim răng và hồ sơ điều trị răng trước đây',
    cardiology:'điện tâm đồ hoặc kết quả siêu âm tim cũ',
    gastro:'phiếu nội soi và kết quả khám tiêu hóa trước đây',
    orthopedics:'phim chụp và hồ sơ điều trị cơ xương khớp cũ',
    neurology:'ghi chép thời điểm xuất hiện triệu chứng và kết quả khám thần kinh cũ',
  };
  const instructions:Record<string,string>={
    P202:'Đối chiếu loại xét nghiệm và điểm lấy mẫu trên phiếu. Không tự chuyển sang phòng lấy máu khác.',
    P205:'Đối chiếu đúng phòng và loại chụp trên phiếu. Hỏi kỹ thuật viên nếu chưa rõ cách chuẩn bị.',
    P304:'Xác nhận loại thăm dò và hướng dẫn chuẩn bị với nhân viên tại phòng.',
    P405:'Đối chiếu đơn, họ tên và hướng dẫn dùng thuốc với dược sĩ trước khi rời quầy.',
  };
  return <details className="basis-full border-t border-border">
    <summary className="cursor-pointer py-3 font-bold">Thủ tục cho lượt này</summary>
    <div className="space-y-2 pb-3">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Hình thức khám" className="min-h-11 max-w-full rounded-lg border border-border bg-surface px-2" value={coverage} onChange={e=>setCoverage(e.target.value)}>
          <option value="">Hình thức khám</option><option value="bhyt">Có BHYT</option><option value="service">Dịch vụ / tự chi trả</option>
        </select>
        <select aria-label="Loại lượt khám" className="min-h-11 max-w-full rounded-lg border border-border bg-surface px-2" value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="">Loại lượt khám</option><option value="new">Lần đầu</option><option value="return">Tái khám</option><option value="transfer">Chuyển từ cơ sở khác</option>
        </select>
      </div>
      <ul className="list-disc space-y-1 pl-5">
        {department && Object.hasOwn(records,department) && status!=='finished' && <li>Nếu có, mang theo {records[department]} để bác sĩ đối chiếu.</li>}
        {minor && <li>Người đi cùng kiểm tra đúng tên, ngày sinh và giấy tờ của trẻ trước khi trình vé.</li>}
        {reason==='new' && <li>Chuẩn bị giấy tờ nhận diện, kết quả cũ và danh sách thuốc đang dùng nếu có.</li>}
        {reason==='return' && <li>Đối chiếu phiếu hẹn, khoa và giờ đã đặt. Mang đơn cũ và kết quả lần trước.</li>}
        {reason==='transfer' && <li>Trình phiếu chuyển, tóm tắt hồ sơ và kết quả đã có tại tiếp nhận.</li>}
        {coverage==='bhyt' && <li>Đề nghị tiếp nhận kiểm tra thông tin BHYT và phần cùng chi trả nếu có. Chỉ tới P204 khi được hướng dẫn.</li>}
        {coverage==='service' && <li>Xác nhận chi phí và cách thanh toán với bệnh viện trước khi thực hiện dịch vụ. Giữ biên nhận.</li>}
        {room && instructions[room] && <li>{instructions[room]}</li>}
        {status==='finished' && <li>Kiểm tra giấy tờ, khoản cần thanh toán và hẹn tái khám nếu có trước khi ra về.</li>}
      </ul>
      <p className="text-xs text-ink-muted">Chỉ để chuẩn bị. Không xác nhận quyền lợi, thanh toán hoặc thay đổi số khám. Lựa chọn sẽ xóa khi đổi vé.</p>
    </div>
  </details>;
}

export default function MyVisit({ model, hours, onLocate }: { model: ReturnType<typeof useMapVisit>; hours?: string; onLocate: (id: string) => void }) {
  const { locale, t } = useI18n();
  if (!model || model.visit?.refreshing) return null;
  const canChoose = model.choices.length > 1 || (!model.selected && model.choices.length > 0);
  if (model.unavailable || (!model.visit && model.selected)) {
    const current = model.selected;
    return <section data-visit-recovery role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      {current && <strong>#{current.token_number}</strong>}
      {t('verify.errorUnreachable')}
      <a className="inline-flex min-h-11 items-center font-bold underline" href={current ? '/queue/'+current.id : '/register?visits=1'}>{t('nav.checkToken')}</a>
    </section>;
  }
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
  const department=visit?.department && Object.hasOwn(DEPARTMENT_KEYS,visit.department) ? t(DEPARTMENT_KEYS[visit.department]) : null;
  const [review,referred,follow]= {
    vi:['Đã đủ kết quả · chờ khoa gọi lại','Đã chuyển khoa · theo dõi số mới','Ngày tái khám đề nghị, chưa phải giờ hẹn'],
    en:['Results ready · wait to be called back','Referred · follow your new number','Recommended return date, not a booked time'],
    fr:['Résultats prêts · attendez le rappel','Orientation · nouveau numéro','Date de suivi proposée, sans horaire confirmé'],
    es:['Resultados listos · espere su turno','Derivación · siga el nuevo turno','Fecha propuesta, no es una hora reservada'],
    zh:['结果已齐，请等候复诊叫号','已转科，请关注新号码','建议复诊日期，不代表已预约时段'],
    hi:['रिपोर्ट तैयार · फिर से बुलाने की प्रतीक्षा करें','रेफरल · नया नंबर देखें','सुझाई गई तारीख, बुक किया समय नहीं'],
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
      {department && <strong>{department}</strong>}
      <strong className="break-all">{Number.isSafeInteger(visit.token) && visit.token > 0 && "#" + visit.token + " · "}{visit.status === "finished" ? t("queue.completedTitle") : visit.room ? `${room} ${visit.room}` : pending}</strong>
      {visit.status==='care' && <CarePreview remaining={visit.remaining}/>}
      {visit.status==='waiting' && ['returned','referred'].includes(visit.step??'') && <span>{visit.step==='returned'?review:referred}</span>}
      {visit.followUp && <span>{follow}: {visit.followUp}</span>}
      {locale==='vi' && <VisitChecklist key={visit.id} department={visit.department} minor={!!selected && selected.age<18} status={visit.status} room={visit.room}/>}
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

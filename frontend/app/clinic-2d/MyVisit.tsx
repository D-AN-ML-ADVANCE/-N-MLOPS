"use client";

import CarePreview from '@/components/CarePreview';
import { cloneSource, floorName } from '@/lib/clinic-shared';
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import { useState } from "react";
import type { useMapVisit } from "./useMapVisit";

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

export default function MyVisit({ model, hours, onLocate, home = false, onCheck }: { home?: boolean; onCheck?: () => void; model: ReturnType<typeof useMapVisit>; hours?: string; onLocate: (id: string) => void }) {
  const { locale, t } = useI18n();
  if (!model || model.visit?.refreshing) return null;
  const canChoose = model.choices.length > 1 || (!model.selected && model.choices.length > 0);
  if (model.unavailable || (!model.visit && model.selected)) {
    const current = model.selected;
    return <section data-visit-recovery role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      {current && <strong>#{current.token_number}</strong>}
      {t('verify.errorUnreachable')}
      {onCheck ? <button type="button" aria-haspopup="dialog" className="min-h-11 font-bold underline" onClick={onCheck}>{t('nav.checkToken')}</button>
        : <a className="inline-flex min-h-11 items-center font-bold underline" href={current ? '/queue/'+current.id : '/register?visits=1'}>{t('nav.checkToken')}</a>}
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
  const id = visit?.room?.toLowerCase() ?? '';
  const upstairs = cloneSource.has(id);
  const destination = upstairs ? {id} : CLINIC_ROOMS.find(room => room.id === id);
  return (
    <section aria-label={title} className={home ? "grid min-w-0 gap-2 text-sm text-ink" : "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-success-surface px-3 py-1 text-sm text-ink"}>
      {canChoose && (
        <select aria-label={pick} value={selected?.id ?? ""} onChange={event => choose(event.target.value)}
          className="min-h-11 min-w-0 max-w-full truncate rounded-lg border border-emerald-700 bg-surface px-2 font-bold focus-visible:ring-2 focus-visible:ring-emerald-800">
          <option disabled value="">{pick}</option>
          {choices.map(row => <option key={row.id} value={row.id}>{row.name} ({row.age}) · #{row.token_number}</option>)}
        </select>
      )}
      {visit && <>
      {department && <strong>{department}</strong>}
      <strong className={home ? "text-balance text-2xl font-black leading-tight tracking-tight tabular-nums sm:text-3xl" : "break-words"}>{Number.isSafeInteger(visit.token) && visit.token > 0 && "#" + visit.token + " · "}{visit.status === "finished" ? t("queue.completedTitle") : visit.room ? `${room} ${visit.room}` : pending}</strong>
      {visit.status==='care' && <CarePreview remaining={visit.remaining}/>}
      {visit.status==='waiting' && ['returned','referred'].includes(visit.step??'') && <span>{visit.step==='returned'?review:referred}</span>}
      {visit.followUp && <span>{follow}: {visit.followUp}</span>}
      {typeof hours === "string" && hours.trim() && <span className="break-words">{hoursLabel}: {hours}</span>}
      {visit.minutes !== null && <span>{`${waiting}: ${visit.minutes} ${minutes}`}</span>}
      {visit.status === "called" && <strong role="alert">{turn}<span className="sr-only"> {visit.room}</span></strong>}
      {visit.status === "consulting" && <span>{consulting}</span>}
      {destination && <button type="button" onClick={() => onLocate(destination.id)} className="min-h-11 rounded-lg bg-emerald-800 px-3 font-bold text-white hover:bg-emerald-900 focus-visible:ring-2">{route}{upstairs && ' · ' + floorName[locale] + ' 2'}</button>}
      {onCheck && <button type="button" aria-haspopup="dialog" onClick={onCheck} className="inline-flex min-h-11 items-center font-bold underline focus-visible:ring-2">{token}</button>}
      {locale==='vi' && <VisitChecklist key={visit.id} department={visit.department} minor={!!selected && selected.age<18} status={visit.status} room={visit.room}/>}
      </>}
    </section>
  );
}

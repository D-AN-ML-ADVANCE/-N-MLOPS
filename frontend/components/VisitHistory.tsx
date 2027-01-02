"use client";

import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { patientFetch, usePatientSession } from '@/lib/auth';
import { DEPARTMENT_KEYS, VISIT_STATUS_KEYS, useI18n } from '@/lib/i18n';

const copy = {
  vi: ['Lịch sử lượt khám', 'Đã qua ngày khám · không còn trong hàng chờ', 'Chưa có lượt cũ được lưu.', 'Tối đa 20 lượt gần nhất đã kết thúc hoặc qua ngày. Giờ bệnh viện UTC+07:00.'],
  en: ['Visit history', 'Past visit day · no longer in queue', 'No archived visits.', 'Up to 20 recent closed or past-day tickets. Hospital time UTC+07:00.'],
  es: ['Historial de visitas', 'Día pasado · fuera de la cola', 'No hay visitas anteriores.', 'Hasta 20 visitas cerradas o de días anteriores. Hora del hospital UTC+07:00.'],
  fr: ['Historique des visites', 'Date passée · hors file', 'Aucune visite archivée.', '20 dernières visites closes ou passées au maximum. Heure de l’hôpital UTC+07:00.'],
  zh: ['就诊历史','就诊日已过 · 已不在队列中','暂无历史记录。','最多显示20条已结束或过期的记录。医院时间 UTC+07:00。'],
  hi: ['विज़िट इतिहास','दिन बीत गया · कतार में नहीं','पुरानी विज़िट नहीं मिली।','अधिकतम 20 पुरानी या समाप्त विज़िट। अस्पताल का समय UTC+07:00।'],
};

type Row = { id: number; created_at: string; token_number: number; department: string; status: string; name: string };

export default function VisitHistory() {
  const owner = usePatientSession();
  const {locale} = useI18n();
  const [open, setOpen] = useState<typeof owner>(null);
  const expanded = !!owner && open === owner;
  if (!owner) return null;
  return <section className="my-3 rounded-xl border border-border bg-surface px-4 text-sm text-ink">
    <button type="button" data-visit-history aria-expanded={expanded} className="flex min-h-12 w-full items-center gap-2 font-bold text-info"
      onClick={()=>setOpen(expanded ? null : owner)}><History size={17}/>{copy[locale][0]}</button>
    {expanded && <HistoryRows/>}
  </section>;
}

function HistoryRows() {
  const {locale,t} = useI18n();
  const [,past,empty,caption] = copy[locale];
  const [rows, set] = useState<Row[] | null | 'error'>(null);
  const [revision, retry] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    void patientFetch('/patients/mine/history',{cache:'no-store',signal}).then(async res=>{
      const data = res.ok ? await res.json() : null;
      if (!Array.isArray(data) || data.some(row=>!Number.isSafeInteger(row?.id) || !Number.isFinite(Date.parse(row.created_at)))) throw Error();
      if (!signal.aborted) set(data);
    }).catch(()=>{ if (!signal.aborted) set('error'); });
    return ()=>controller.abort();
  },[revision]);
  if (!rows) return <p role="status">{t('common.loading')}</p>;
  if (rows==='error') return <p role="alert">{t('verify.errorUnreachable')} <button type="button" className="min-h-11 underline" onClick={()=>{set(null);retry(n=>n+1);}}>{t('common.retry')}</button></p>;
  const format = new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'});
  return <div data-history-rows className="pb-3">
    <p className="text-ink-muted">{rows.length ? caption : empty}</p>
    {rows.map(row=><article key={row.id} className="mt-2 border-t border-border py-2">
      <strong className="break-words">#{row.token_number} · {row.name} · {DEPARTMENT_KEYS[row.department]?t(DEPARTMENT_KEYS[row.department]):row.department}</strong>
      <p>{format.format(new Date(row.created_at))}</p>
      <p>{row.status==='expired'?past:VISIT_STATUS_KEYS[row.status]?t(VISIT_STATUS_KEYS[row.status]):row.status}</p>
    </article>)}
  </div>;
}

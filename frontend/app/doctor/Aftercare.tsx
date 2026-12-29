import { useEffect, useState, type ReactNode } from 'react';
import { portalFetch } from '@/lib/auth';
import { useI18n, type Locale } from '@/lib/i18n';
import { outpatient } from '../register/intake';
import { useCareLabels, type Visit } from './Care';

const copy = {
  en: ['Aftercare', 'Signed external prescription ID', 'Follow-up reminder only, not a booking (IST, 1–90 days)', 'Department', 'I verified identity and any signed prescription.', 'Finalize plan and lock transfers and orders', 'Pharmacy · awaiting dispensing', 'No pending prescriptions.', 'Enter the exact ID from the signed prescription', 'Confirm dispensed once', 'Cannot load. Refresh to retry.', 'Recorded', 'Not confirmed. Check the visit, pending tests and prescription before retrying.'],
  hi: ['परामर्श के बाद की योजना', 'बाहरी हस्ताक्षरित पर्चे की आईडी', 'केवल याद दिलाने के लिए, बुकिंग नहीं (IST, 1–90 दिन)', 'विभाग', 'मैंने पहचान और लागू होने पर हस्ताक्षरित पर्चे की जाँच की।', 'स्थायी योजना सहेजें और स्थानांतरण व जाँच आदेश रोकें', 'फ़ार्मेसी · वितरण लंबित', 'कोई पर्चा लंबित नहीं।', 'हस्ताक्षरित पर्चे की सटीक आईडी दर्ज करें', 'एक बार वितरण की पुष्टि करें', 'लोड नहीं हुआ। रीफ़्रेश करें।', 'दर्ज हुआ', 'पुष्टि नहीं हुई। फिर से प्रयास से पहले विज़िट, लंबित जाँच और पर्चा जाँचें।'],
  vi: ['Sau khám', 'Mã đơn thuốc bên ngoài đã ký', 'Chỉ nhắc tái khám, không đặt lịch (IST, 1–90 ngày)', 'Khoa', 'Tôi đã kiểm tra danh tính và đơn đã ký nếu có.', 'Chốt kế hoạch và khóa chuyển khoa, chỉ định', 'Nhà thuốc · chờ cấp thuốc', 'Không có đơn chờ.', 'Nhập đúng mã trên đơn đã ký', 'Xác nhận đã cấp một lần', 'Không tải được. Hãy làm mới.', 'Đã ghi nhận', 'Chưa xác nhận. Kiểm tra lượt khám, xét nghiệm chờ và đơn thuốc trước khi thử lại.'],
  es: ['Seguimiento', 'ID de receta externa firmada', 'Solo recordatorio, sin reserva (IST, 1–90 días)', 'Departamento', 'Verifiqué la identidad y la receta firmada si corresponde.', 'Guardar plan definitivo y bloquear traslados y órdenes', 'Farmacia · pendiente de entrega', 'Sin recetas pendientes.', 'Escriba el ID exacto de la receta firmada', 'Confirmar entrega única', 'No se pudo cargar. Actualice.', 'Registrado', 'Sin confirmar. Revise la visita, las pruebas pendientes y la receta antes de reintentar.'],
  fr: ['Suivi', 'ID de l’ordonnance externe signée', 'Rappel sans réservation (IST, 1–90 jours)', 'Service', 'J’ai vérifié l’identité et toute ordonnance signée.', 'Enregistrer définitivement et bloquer transferts et examens', 'Pharmacie · à délivrer', 'Aucune ordonnance en attente.', 'Saisissez l’ID exact de l’ordonnance signée', 'Confirmer la délivrance unique', 'Chargement impossible. Actualisez.', 'Enregistré', 'Non confirmé. Vérifiez la visite, les examens en attente et l’ordonnance avant de réessayer.'],
  zh: ['诊后计划', '外部已签名处方编号', '仅复诊提醒，不是预约（印度时间，1–90 天）', '科室', '我已核实身份及已签名处方（如有）。', '永久保存计划并锁定转诊和检查申请', '药房 · 待发药', '暂无待发药处方。', '请输入已签名处方上的准确编号', '确认已发药一次', '加载失败，请刷新。', '已记录', '未确认。请核对就诊信息、待处理检查和处方后重试。'],
} satisfies Record<Locale, string[]>;

type Plan = Pick<Visit, 'department' | 'token_number'> & {
  patient_id: number; rx_ref: string | null; follow_up_date: string | null;
  follow_up_department: string | null; pharmacy_status: 'pending' | 'dispensed' | null; created_at: string;
};
type Row = Plan & Pick<Visit, 'name' | 'age'>;
type Request = {expected_department: string; expected_token: number; rx_ref?: string; follow_up_date?: string; follow_up_department?: string};
export type Save = (id: number, body: Request | {rx_ref: string}, success: string, failure: string) => void;
type Actions = {busy: boolean; refresh: () => void; save: Save};
const field = 'block w-full rounded-lg border border-border bg-surface p-2 text-ink min-h-11';
const button = 'rounded-lg bg-blue-700 px-3 py-2 text-white min-h-11 disabled:opacity-50';

function hospitalDate(days: number) {
  return new Date(Date.now() + (days * 1440 + 330) * 60000).toISOString().slice(0, 10);
}

function useResource<T>(path: string, validate: (data: T) => boolean) {
  const [result, set] = useState<{data: T} | 'error'>();
  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    portalFetch(path, {signal, cache: 'no-store'}).then(async res => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!validate(data)) throw new Error();
      if (!signal.aborted) set({data});
    }).catch(() => { if (!signal.aborted) set('error'); });
    return () => controller.abort();
  }, [path, validate]);
  return result;
}

function Review({busy, valid, submit, children, caption}: {
  busy: boolean; valid: boolean; submit: () => void; children: ReactNode; caption: string;
}) {
  const {locale} = useI18n();
  return <form className="grid gap-3 py-2" onChange={event => {
    const check = event.currentTarget.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (check && event.nativeEvent.target !== check) check.checked = false;
  }} onSubmit={event => {
    event.preventDefault();
    if (valid && !busy) submit();
  }}>
    {children}
    <label><input required type="checkbox" /> {copy[locale][4]}</label>
    <button className={button} disabled={busy || !valid}>{caption}</button>
  </form>;
}

function validPlan(data: Plan | null) { return data === null || Number.isInteger(data.patient_id); }

export function Aftercare({visit, departments, children, busy, refresh, save}: Actions & {
  visit: Visit; departments: {code: string; is_active: boolean}[]; children: ReactNode;
}) {
  const {locale, t} = useI18n();
  const [title, rx, reminder, dept,, create,,,,, error, success, failure] = copy[locale];
  const c = useCareLabels();
  const result = useResource<Plan | null>(`/aftercare/visits/${visit.id}`, validPlan);
  const [ref, setRef] = useState('');
  const [date, setDate] = useState('');
  const [target, select] = useState('');
  const options = outpatient.filter(code => departments.some(d => d.is_active && d.code === code));
  const plan = result && result !== 'error' ? result.data : undefined;
  const valid = (!!ref || !!date) && (!ref || /^[A-Za-z0-9._-]{3,48}$/.test(ref)) &&
    ((!date && !target) || (date >= hospitalDate(1) && date <= hospitalDate(90) && options.includes(target)));
  return <>
    {plan === null && children}
    <section className="w-full rounded-xl border border-border p-3 text-sm text-ink">
      <button type="button" className="float-right font-semibold underline" disabled={busy} onClick={refresh}>{t('common.refresh')}</button>
      {!result ? <p role="status">{t('common.loading')}</p> : plan === undefined || (plan && (plan.patient_id !== visit.id || plan.department !== visit.department || plan.token_number !== visit.token_number)) ? <p role="alert">{error}</p> : plan ? <>
        <strong>{title}</strong>
        {plan.rx_ref && <p className="break-all">{rx}: {plan.rx_ref}</p>}
        {plan.follow_up_department && <p>{reminder}: {plan.follow_up_date} · {c.label(plan.follow_up_department)}</p>}
      </> : <details>
        <summary className="cursor-pointer font-bold">{title}</summary>
        <Review busy={busy} valid={valid} caption={create} submit={() => save(visit.id, {
          expected_department: visit.department, expected_token: visit.token_number,
          ...(ref && {rx_ref: ref}), ...(date && {follow_up_date: date, follow_up_department: target}),
        }, success, failure)}>
          <strong>{c.identity(visit)}</strong>
          <label>{rx} (3–48: A–Z a–z 0–9 . _ -)<input className={field} value={ref} maxLength={48} autoComplete="off" onChange={e => setRef(e.target.value)} /></label>
          <label>{reminder}<input className={field} type="date" min={hospitalDate(1)} max={hospitalDate(90)} value={date} onChange={e => setDate(e.target.value)} /></label>
          <label>{dept}<select className={field} value={target} onChange={e => select(e.target.value)}>
            <option value="">-</option>{options.map(code => <option key={code} value={code}>{c.label(code)}</option>)}
          </select></label>
        </Review>
      </details>}
    </section>
  </>;
}

function Dispense({row, busy, save}: Pick<Actions, 'busy' | 'save'> & {row: Row}) {
  const {locale} = useI18n();
  const c = useCareLabels();
  const [ref, setRef] = useState('');
  const text = copy[locale];
  return <details name="dispense" className="border-t border-border py-3" onToggle={e => {
    if (!e.currentTarget.open) { setRef(''); e.currentTarget.querySelector('form')?.reset(); }
  }}>
    <summary className="cursor-pointer">{c.identity({...row, id: row.patient_id})}</summary>
    <Review busy={busy} valid={!!ref && ref === row.rx_ref} caption={text[9]} submit={() => save(row.patient_id, {rx_ref: ref}, text[11], text[12])}>
      <label>{text[8]}<input className={field} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={48} required value={ref} onChange={e => setRef(e.target.value)} /></label>
    </Review>
  </details>;
}

function PharmacyRows(props: Actions) {
  const {locale, t} = useI18n();
  const result = useResource<Row[]>('/aftercare/pharmacy', Array.isArray);
  if (!result) return <p role="status">{t('common.loading')}</p>;
  if (result === 'error') return <p role="alert">{copy[locale][10]}</p>;
  const rows = result.data.filter(row => row.pharmacy_status === 'pending' && row.rx_ref);
  return rows.length ? rows.map(row => <Dispense key={row.patient_id} row={row} {...props} />) : <p>{copy[locale][7]}</p>;
}

export function Pharmacy({revision, ...props}: Actions & {revision: number}) {
  const {locale, t} = useI18n();
  return <details className="my-4 rounded-xl border border-border bg-surface p-4 text-sm text-ink">
    <summary className="cursor-pointer py-2 text-base font-bold">{copy[locale][6]}</summary>
    <button type="button" className="min-h-11 underline" disabled={props.busy} onClick={props.refresh}>{t('common.refresh')}</button>
    <div className="max-h-96 overflow-auto"><PharmacyRows key={revision} {...props} /></div>
  </details>;
}

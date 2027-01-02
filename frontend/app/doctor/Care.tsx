import { useEffect, useState } from "react";
import { portalFetch } from "@/lib/auth";
import { DEPARTMENT_KEYS, useI18n, type Locale } from "@/lib/i18n";
import { outpatient } from "../register/intake";

const copy = {
  en: ["Lab", "Imaging", "Ultrasound", "Send patient to", "Confirm transfer", "When results are ready, return the patient to the referring department.", "The patient gets a new queue number for the same visit.", "Pending tests", "All test rooms", "No pending tests here.", "Review return", "I verified the patient’s identity and the results are ready.", "Return to", "Could not load pending tests. Refresh to retry.", "The queue may have changed. Refresh and verify before trying again.", "Transfer recorded"],
  vi: ["Xét nghiệm", "Chẩn đoán hình ảnh", "Siêu âm", "Chuyển người bệnh đến", "Xác nhận chuyển", "Khi có kết quả, chuyển người bệnh về khoa chỉ định.", "Người bệnh nhận số thứ tự mới trong cùng lượt khám.", "Chờ kết quả", "Tất cả phòng cận lâm sàng", "Không có người bệnh chờ kết quả tại đây.", "Kiểm tra trước khi chuyển về", "Tôi đã xác minh danh tính người bệnh và đã có kết quả.", "Chuyển về", "Không tải được danh sách. Hãy làm mới để thử lại.", "Hàng đợi có thể đã thay đổi. Hãy làm mới và kiểm tra trước khi thử lại.", "Đã ghi nhận chuyển người bệnh"],
  es: ["Laboratorio", "Diagnóstico por imagen", "Ecografía", "Enviar paciente a", "Confirmar traslado", "Cuando estén los resultados, devuelve al paciente al servicio de origen.", "Se asignará un nuevo turno para la misma visita.", "Pruebas pendientes", "Todas las salas", "No hay pruebas pendientes aquí.", "Revisar regreso", "He verificado la identidad del paciente y los resultados están listos.", "Devolver a", "No se pudo cargar la lista. Actualiza para reintentar.", "La cola puede haber cambiado. Actualiza y comprueba antes de reintentar.", "Traslado registrado"],
  fr: ["Laboratoire", "Imagerie", "Échographie", "Orienter le patient vers", "Confirmer le transfert", "Une fois les résultats disponibles, renvoyez le patient au service d’origine.", "Un nouveau numéro sera attribué pour la même visite.", "Examens en attente", "Toutes les salles", "Aucun examen en attente ici.", "Vérifier le retour", "J’ai vérifié l’identité du patient et les résultats sont disponibles.", "Renvoyer vers", "Liste indisponible. Actualisez pour réessayer.", "La file a peut-être changé. Actualisez et vérifiez avant de réessayer.", "Transfert enregistré"],
  hi: ["प्रयोगशाला", "इमेजिंग", "अल्ट्रासाउंड", "मरीज़ को यहाँ भेजें", "भेजने की पुष्टि करें", "रिपोर्ट तैयार होने पर मरीज़ को जाँच के लिए भेजने वाले विभाग में वापस भेजें।", "इसी विज़िट के लिए कतार में नया टोकन मिलेगा।", "लंबित जाँचें", "सभी जाँच कक्ष", "यहाँ कोई जाँच लंबित नहीं है।", "वापसी की जाँच करें", "मैंने मरीज़ की पहचान सत्यापित की है और रिपोर्ट तैयार है।", "वापस भेजें", "सूची लोड नहीं हुई। रीफ़्रेश करें।", "कतार बदल सकती है। फिर प्रयास करने से पहले रीफ़्रेश करके जाँचें।", "स्थानांतरण दर्ज हुआ"],
  zh: ["检验科", "影像科", "超声科", "将患者转至", "确认转送", "结果就绪后，请将患者送回开单科室。", "本次就诊不变，患者将在新科室重新取号。", "待出结果的检查", "所有检查室", "此处暂无待出结果的检查。", "核对返回信息", "我已核对患者身份，检查结果已就绪。", "送回", "无法加载检查列表，请刷新重试。", "队列可能已变动，请刷新核对后再试。", "转送已记录"],
} satisfies Record<Locale, Labels>;
type Labels = [string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string];

const rooms = ["p202", "p205", "p304"];
const control = "min-h-11 max-w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-canvas disabled:opacity-50";
const primary = "min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50";
export type Visit = { id: number; name: string; age: number; department: string; token_number: number };
type Step = Visit & { note?: string; step_id: number; target: string; care_remaining?: string[] };
type Actions = { busy: boolean; submit: (visit: Visit, target: string, step?: number, next?: string[]) => void };

export function useCareLabels() {
  const { locale, t } = useI18n();
  const [lab, imaging, ultrasound, send, confirm, test, referral, pending, all, empty, review, verified, back, unavailable, stale, saved] = copy[locale];
  function label(code: string) {
    const room = rooms.indexOf(code);
    if (room >= 0) return `${code.toUpperCase()} · ${[lab, imaging, ultrasound][room]}`;
    return DEPARTMENT_KEYS[code] ? t(DEPARTMENT_KEYS[code]) : code;
  }
  function identity(v: Visit) {
    return `${v.name} ${t("doctor.ageShort", { age: v.age })} · ID ${v.id} · ${label(v.department)} #${v.token_number}`;
  }
  const [additional,advance,sequence] = {
    vi:['Thêm phòng theo chỉ định','Xác nhận kết quả và chuyển tiếp','Chỉ chọn các phòng đã có chỉ định, theo thứ tự thực hiện. Sau kết quả cuối, người bệnh về khoa chỉ định.'],
    en:['Add ordered room','Confirm results and continue','Select ordered rooms only, in sequence. Return to the referring department after the final result.'],
    fr:['Ajouter une salle prescrite','Valider et continuer','Sélectionnez uniquement les examens prescrits dans l’ordre. Retour au service après le dernier résultat.'],
    es:['Añadir sala indicada','Confirmar y continuar','Seleccione solo las salas indicadas en orden. Tras el último resultado se vuelve al servicio.'],
    zh:['添加医嘱检查室','确认结果并转往下一站','仅按医嘱顺序选择检查室。全部完成后返回原科室。'],
    hi:['निर्देशित कमरा जोड़ें','रिपोर्ट की पुष्टि कर आगे भेजें','केवल निर्देशित कमरे क्रम से चुनें। अंतिम रिपोर्ट के बाद मूल विभाग में लौटें।'],
  }[locale];
  return { additional,advance,sequence,t, label, identity, send, confirm, test, referral, pending, all, empty, review, verified, back, unavailable, stale, saved };
}

export function CareSend({ visit, departments, busy, submit }: Actions & {
  visit: Visit; departments: { code: string; is_active: boolean }[];
}) {
  const c = useCareLabels();
  const [target, select] = useState("");
  const [extra,setExtra] = useState<string[]>([]);
  const options = outpatient.filter(code => code !== visit.department && departments.some(d => d.code === code && d.is_active === true)).concat(rooms);
  return (
    <div className="space-y-3 border-t border-border py-3 text-sm text-ink">
      <select className={`${control} w-full`} aria-label={c.send} value={target} disabled={busy} onChange={e => {select(e.target.value);setExtra([]);}}>
        <option value="">{c.send}</option>
        {options.map(code => <option key={code} value={code}>{c.label(code)}</option>)}
      </select>
      {options.includes(target) && <>
        {rooms.includes(target) && <fieldset className="space-y-2" disabled={busy}>
          <legend className="text-ink-muted">{c.sequence}</legend>
          {extra.map((room,index)=><div key={room} className="flex flex-wrap items-center justify-between">
            <strong>{index+2}. {c.label(room)}</strong>
            <button className={control} type="button" onClick={()=>setExtra(extra.filter(r=>r!==room))}>{c.t('common.cancelAction')}</button>
          </div>)}
          {extra.length<rooms.length-1 && <select data-next-room className={control+' w-full'} aria-label={c.additional} value="" onChange={e=>{if(e.target.value)setExtra([...extra,e.target.value]);}}>
            <option value="">+ {c.additional}</option>
            {rooms.filter(r=>r!==target&&!extra.includes(r)).map(r=><option key={r} value={r}>{c.label(r)}</option>)}
          </select>}
        </fieldset>}
        <p className="break-words font-semibold">{c.identity(visit)} → {[target,...extra].map(c.label).join(' → ')}</p>
        {!rooms.includes(target) && <p>{c.referral}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={control} disabled={busy} onClick={() => select("")}>{c.t("common.cancelAction")}</button>
          <button type="button" className={primary} disabled={busy} onClick={() => { select(""); submit(visit, target, undefined, extra); }}>{c.confirm}</button>
        </div>
      </>}
    </div>
  );
}

export function CareWorklist({ revision, busy, submit, refresh }: Actions & { revision: number; refresh: () => void }) {
  const c = useCareLabels();
  const [filter, setFilter] = useState("");
  return (
    <details className="mb-6 rounded-xl border border-border bg-surface p-4 text-sm text-ink">
      <summary className="cursor-pointer py-2 text-base font-bold">{c.pending}</summary>
      <div className="flex flex-wrap items-center gap-3 py-3">
        <select className={control} aria-label={c.all} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">{c.all}</option>
          {rooms.map(code => <option key={code} value={code}>{c.label(code)}</option>)}
        </select>
        <button type="button" className={control} disabled={busy} onClick={refresh}>{c.t("common.refresh")}</button>
      </div>
      <Pending key={revision} filter={filter} busy={busy} submit={submit} />
    </details>
  );
}

function Pending({ filter, busy, submit }: Actions & { filter: string }) {
  const c = useCareLabels();
  const [rows, setRows] = useState<Step[] | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    const load = () => portalFetch("/care/pending", { signal }).then(async response => {
      const list: Step[] = await response.json();
      if (!response.ok || !Array.isArray(list)) throw new Error();
      if (!signal.aborted) setRows(list.filter(row => rooms.includes(row.target)));
    }).catch(() => { if (!signal.aborted) setRows(null); });
    const poll = async () => {
      if (!document.hidden) await load();
      if (!signal.aborted) timer = window.setTimeout(poll, 5000);
    };
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);
  if (rows === undefined) return <p role="status">{c.t("common.loading")}</p>;
  if (!rows) return <p role="alert">{c.unavailable}</p>;
  const visible = rows.filter(row => !filter || row.target === filter);
  if (!visible.length) return <p role="status">{c.empty}</p>;
  return <ul key={filter} className="max-h-96 overflow-auto">
    {visible.map(row => <li key={row.step_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3">
      <p className="min-w-0 break-words"><strong>{c.label(row.target)}</strong> · {c.identity(row)}{row.note && <span className="block font-semibold">{row.note}</span>}{row.care_remaining?.length ? ' → '+row.care_remaining.map(c.label).join(' → ') : ''}</p>
      <details name="return-review" onToggle={event => { if (!event.currentTarget.open) event.currentTarget.querySelector("form")?.reset(); }}>
        <summary className="cursor-pointer py-3 font-semibold">{row.care_remaining?.length ? c.advance : c.review}</summary>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          submit(row, row.target, row.step_id);
        }}>
          <label className="flex items-center gap-2"><input type="checkbox" required disabled={busy} className="size-5 shrink-0" />{c.verified}</label>
          <button className={primary} disabled={busy}>{row.care_remaining?.length ? c.advance+' → '+c.label(row.care_remaining[0]) : c.back+' '+c.label(row.department)}</button>
        </form>
      </details>
    </li>)}
  </ul>;
}

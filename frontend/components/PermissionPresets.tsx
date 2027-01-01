'use client';
import { DEPARTMENT_KEYS, useI18n } from '@/lib/i18n';

const bundles = {
  reception: ['intake','dispatch','queue'], doctor: ['doctor','shift','queue'],
  dispatch: ['dispatch','queue'], triage: ['intake','priority'],
  clinical: ['clinical','shift'], pharmacy: ['pharmacy','shift'], shift: ['shift'], clear: [],
};
const copy = {
  vi: ['Bộ lễ tân','Bác sĩ trực','Điều phối','Sàng lọc','Cận lâm sàng','Dược','Chỉ trực ca','Bỏ chọn tất cả','Chọn khoa để lưu quyền.','Chọn hồ sơ bác sĩ thuộc khoa này để lưu.','Thay thế các quyền đang chọn. Chỉ áp dụng sau khi lưu.'],
  en: ['Reception preset','Duty doctor','Dispatch','Triage','Clinical services','Pharmacy','Shift only','Clear all','Select a department to save.','Select a doctor profile in this department to save.','Replaces the selection. Changes apply only after saving.'],
  es: ['Recepción','Médico de guardia','Coordinación','Triaje','Servicios clínicos','Farmacia','Solo turno','Quitar todo','Elija un departamento.','Elija un médico del departamento.','Reemplaza la selección. Se aplica al guardar.'],
  fr: ['Accueil','Médecin de garde','Orientation','Triage','Examens','Pharmacie','Garde seule','Tout décocher','Choisissez un service.','Choisissez un médecin du service.','Remplace la sélection. Effet après enregistrement.'],
  zh: ['前台预设','值班医生','调度','分诊','辅助检查','药房','仅值班','清空','请选择科室。','请选择本科室的医生档案。','替换当前选择，保存后生效。'],
  hi: ['स्वागत सेट','ड्यूटी डॉक्टर','समन्वय','ट्रायेज','नैदानिक सेवाएँ','फ़ार्मेसी','केवल शिफ़्ट','सभी हटाएँ','विभाग चुनें।','इस विभाग के डॉक्टर का प्रोफ़ाइल चुनें।','वर्तमान चयन बदलेगा। सहेजने पर लागू होगा।'],
};

export function DepartmentLabel({dept}:{dept:{name:string;code:string}}) {
  const {t} = useI18n();
  const code = dept.code.trim().toLowerCase();
  if (Object.hasOwn(DEPARTMENT_KEYS, code)) return t(DEPARTMENT_KEYS[code]);
  // Preserve the identifier for custom departments even when names coincide.
  const alias = ({'THẦN KINH':'neurology','CẤP CỨU':'emergency'} as Record<string,string>)[dept.name.trim().toUpperCase()];
  return (alias && typeof alias === 'string' ? t(DEPARTMENT_KEYS[alias]) : dept.name) + ' · ' + dept.code;
}

export function PermissionPresets({caps,dept,doctor,apply}:{caps:string[];dept:number|null;doctor:number|null;apply:(next:string[])=>void}) {
  const {locale} = useI18n();
  const words = copy[locale];
  const warning = !dept ? words[8] : caps.includes('doctor') && !doctor ? words[9] : '';
  return <div className="space-y-2 py-2">
    <p className="text-sm">{words[10]}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {Object.entries(bundles).map(([key,set],i) => <button key={key} type="button" data-preset={key}
        aria-pressed={key!=='clear' && caps.length===set.length && set.every(c=>caps.includes(c))}
        className="min-h-11 rounded-xl border border-border-strong px-2 text-sm font-semibold hover:bg-canvas aria-pressed:bg-emerald-700 aria-pressed:text-white"
        onClick={()=>apply([...set])}>{words[i]}</button>)}
    </div>
    {warning && <p aria-live="polite" className="font-semibold text-warning">{warning}</p>}
  </div>;
}

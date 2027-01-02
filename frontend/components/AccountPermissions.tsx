'use client';

import { useEffect, useRef, useState } from 'react';
import { portalFetch } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import type { Directory, StaffAssignment } from '@/lib/rooms';
import { DepartmentLabel, PermissionPresets } from './PermissionPresets';
import { permissionHelp } from './permissionHelp';

type Model = Omit<Directory, 'staff'> & { staff: StaffAssignment; enforced: boolean };
const labels = {
  vi: ['Nên cấp', 'Không nên cấp', 'Bộ lễ tân', 'Bỏ chọn tất cả', 'Hồ sơ bác sĩ', 'Chưa thực thi V2. Chỉ lưu phân công; quyền hiện tại vẫn theo vai trò.', 'Đã lưu', 'Không thể lưu hoặc tải dữ liệu. Kiểm tra quyền truy cập.', 'Dữ liệu đã thay đổi hoặc có xung đột ca trực/hồ sơ. Tải lại trước khi sửa.', 'Tải lại', 'Đóng', 'Quyền đang áp dụng theo khoa'],
  en: ['For', 'Not for', 'Reception preset', 'Clear all', 'Doctor profile', 'V2 is off. This only stages assignments; current access still follows roles.', 'Saved', 'Could not load or save. Check access.', 'Revision, shift or doctor conflict. Reload before editing.', 'Reload', 'Close', 'Enforced by department'],
  es: ['Para','No para','Recepción','Quitar todo','Perfil médico','V2 desactivado. Solo se guarda el plan; siguen vigentes los roles.','Guardado','Error de acceso o conexión.','Conflicto de versión, turno o médico. Recargue.','Recargar','Cerrar','Aplicado por departamento'],
  fr: ['Pour','Déconseillé à','Accueil','Tout décocher','Profil médecin','V2 désactivé. Affectation enregistrée sans modifier les droits du rôle.','Enregistré','Erreur de connexion ou d’accès.','Conflit de version, garde ou médecin. Rechargez.','Recharger','Fermer','Appliqué par service'],
  zh: ['建议授予','不适用','前台预设','清空','医生档案','V2 未启用。只保存配置，当前权限仍按角色生效。','已保存','加载或保存失败，请检查权限。','版本、班次或医生冲突，请刷新。','刷新','关闭','按科室执行'],
  hi: ['किसे दें','किसे न दें','स्वागत सेट','सभी हटाएँ','डॉक्टर प्रोफ़ाइल','V2 बंद है। केवल योजना सहेजी जाएगी, वर्तमान अधिकार भूमिका के अनुसार रहेंगे।','सहेजा गया','कनेक्शन या अनुमति जाँचें।','संस्करण, शिफ्ट या डॉक्टर का टकराव। फिर लोड करें।','फिर लोड करें','बंद करें','विभाग के अनुसार लागू'],
};
const action = 'min-h-11 rounded-xl border border-border-strong px-3 font-semibold hover:bg-canvas';
const select = 'block w-full min-h-11 rounded-xl border border-border bg-surface px-2';

export default function AccountPermissions({account,title,close}: {
  account: {id:number;employee_code:string;name:string};title:string;close:()=>void;
}) {
  const {locale,t} = useI18n();
  const text = labels[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [help,setHelp] = useState('');
  const saving = useRef(false);
  const endpoint = '/operations/accounts/' + account.id + '/permissions';
  const [model,setModel] = useState<Model>();
  const [draft,edit] = useState<StaffAssignment>();
  const [reload,refresh] = useState(0);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    portalFetch(endpoint, {cache:'no-store',signal:abort.signal}).then(async response => {
      if (!response.ok) throw Error();
      const data: Model = await response.json();
      if (data.staff.id !== account.id) throw Error();
      if (!abort.signal.aborted) {setModel(data); edit(data.staff);}
    }).catch(() => { if (!abort.signal.aborted) setMessage(7); });
    return () => abort.abort();
  }, [endpoint,account.id,reload]);
  function change(patch:Partial<StaffAssignment>) {
    if (draft) edit({...draft,...patch});
    setMessage(0);
  }
  async function save() {
    if (!draft || saving.current || !draft.department_id || (draft.capabilities.includes('doctor') && !draft.doctor_id) || message >= 7) return;
    saving.current = true;
    setBusy(true);
    setMessage(0);
    const {department_id,doctor_id,capabilities,revision} = draft;
    try {
      const response = await portalFetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({department_id,doctor_id,capabilities,revision})});
      if (!response.ok) {setMessage(response.status === 409 ? 8 : 7);return;}
      const saved: StaffAssignment = await response.json();
      if (saved.id !== account.id || saved.revision !== revision+1) throw Error();
      edit(saved);
      setModel(prev => prev && {...prev,staff:saved});
      setMessage(6);
    } catch {setMessage(7);} finally {saving.current=false;setBusy(false);}
  }
  return <dialog ref={dialog} aria-labelledby="permissions-title" onCancel={e=>{e.preventDefault();if (!saving.current) close();}}
    className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,760px)] overflow-auto rounded-2xl border border-border bg-surface text-sm text-ink backdrop:bg-slate-950/60">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-surface p-4">
      <div><h2 id="permissions-title" className="text-lg font-black">{title}</h2><p className="break-all">{account.employee_code} · {account.name}</p></div>
      <button type="button" className={action} disabled={busy} onClick={close}>{text[10]}</button>
    </header>
    {!model && !message && <p role="status" className="p-4">{t('common.loadingEllipsis')}</p>}
    {model && draft && <fieldset disabled={busy || message>=7} className="min-w-0 space-y-4 p-4">
      <p className={model.enforced?'font-bold text-success':'rounded-xl border border-warning p-3 font-semibold text-warning'}>{text[model.enforced?11:5]}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>{t('common.department')}<select data-permission-dept className={select} value={draft.department_id??''}
          onChange={e=>change({department_id:Number(e.target.value),doctor_id:null})}>
          <option value="" disabled>—</option>{model.departments.map(d=><option value={d.id} key={d.id}><DepartmentLabel dept={d}/></option>)}
        </select></label>
        <label>{text[4]}<select className={select} value={draft.doctor_id??''} disabled={!draft.department_id}
          onChange={e=>change({doctor_id:Number(e.target.value)||null,capabilities:[...draft.capabilities.filter(c=>c!=='doctor'),...(e.target.value?['doctor']:[])]})}>
          <option value="">—</option>{model.doctors.filter(d=>d.department_id===draft.department_id).map(d=><option value={d.id} key={d.id}>{d.name} (#{d.id})</option>)}
        </select></label>
      </div>
      <PermissionPresets caps={draft.capabilities} dept={draft.department_id} doctor={draft.doctor_id}
        apply={capabilities=>change({capabilities, doctor_id:capabilities.includes('doctor') ? draft.doctor_id : null})}/>
      <div className="grid items-start gap-2 sm:grid-cols-2">
        {Object.entries(permissionHelp[locale]).map(([key,[label,what,who,avoid]])=>{
          const checked = draft.capabilities.includes(key);
          return <div key={key} className={'rounded-xl border p-2 '+(checked?'border-emerald-500':'border-border')}>
            <div className="flex items-start gap-2">
              <label className="flex min-h-11 flex-1 items-center gap-2 font-bold">
                <input type="checkbox" className="size-5" value={key} checked={checked} disabled={key==='doctor' && !!draft.doctor_id}
                  onChange={()=>change({capabilities:checked?draft.capabilities.filter(c=>c!==key):[...draft.capabilities,key]})}/>{label}
              </label>
              <button type="button" className="size-11 shrink-0 rounded-full border border-border text-base font-black text-info" aria-label={label+' (!)'} aria-expanded={help===key} aria-controls={'help-'+key} onClick={()=>setHelp(help===key?'':key)}>(!)</button>
            </div>
            <div id={'help-'+key} hidden={help!==key} className="space-y-2 p-2"><p>{what}</p><p><b>{text[0]}:</b> {who}</p><p><b>{text[1]}:</b> {avoid}</p></div>
          </div>;
        })}
      </div>
    </fieldset>}
    <footer className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-border bg-surface p-4">
      <span role={message>=7?'alert':'status'}>{message ? text[message] : draft ? draft.capabilities.length+' / 8' : ''}</span>
      {message>=7 ? <button type="button" className={action} onClick={()=>{setModel(undefined);edit(undefined);setMessage(0);refresh(n=>n+1);}}>{text[9]}</button>
        : <button type="button" className="min-h-11 shrink-0 rounded-xl bg-emerald-700 px-4 font-bold text-white disabled:opacity-50" disabled={busy || !draft || (draft.capabilities.includes('doctor') && !draft.doctor_id) || !model?.departments.some(d=>d.id===draft.department_id) || draft===model.staff} onClick={save}>{t('hospital.save')}</button>}
    </footer>
  </dialog>;
}

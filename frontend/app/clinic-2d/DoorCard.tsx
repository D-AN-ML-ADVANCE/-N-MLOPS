import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { IdCard } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const words = {
  vi: ['Bạn có thẻ truy cập không?', 'Quét thẻ của tôi', 'Không có quyền vào phòng này. Liên hệ quản trị viên hoặc chờ đúng lượt gọi.', 'Đăng nhập để dùng thẻ', 'Không xác minh được thẻ. Kiểm tra kết nối và thử lại.', 'Thẻ truy cập', 'Theo vai trò', 'Admin cấp', 'Theo lượt khám'],
  en: ['Do you have an access card?', 'Scan my card', 'No access. Ask an administrator or wait for your call.', 'Sign in to use a card', 'Cannot verify. Check your connection and retry.', 'Access card', 'Role', 'Admin grant', 'Visit'],
  fr: ['Avez-vous une carte d’accès ?', 'Lire ma carte', 'Accès refusé. Contactez l’administrateur ou attendez votre tour.', 'Se connecter', 'Vérification impossible. Vérifiez la connexion.', 'Carte d’accès', 'Rôle', 'Accord admin', 'Visite'],
  es: ['¿Tiene tarjeta de acceso?', 'Leer mi tarjeta', 'Sin acceso. Consulte al administrador o espere su turno.', 'Iniciar sesión', 'No se pudo comprobar. Revise la conexión.', 'Tarjeta', 'Rol', 'Permiso admin', 'Visita'],
  zh: ['您有门禁卡吗？','刷我的卡','无权进入。请联系管理员或等待叫号。','登录使用门禁卡','无法验证。请检查网络并重试。','门禁卡','角色','管理员授权','就诊'],
  hi: ['क्या आपके पास प्रवेश कार्ड है?', 'मेरा कार्ड स्कैन करें', 'प्रवेश नहीं। व्यवस्थापक से पूछें या बारी की प्रतीक्षा करें।', 'साइन इन करें', 'सत्यापन विफल। कनेक्शन जाँचें।', 'प्रवेश कार्ड', 'भूमिका', 'अतिरिक्त', 'विज़िट'],
};

type Card = { key_id: string; effective_rooms: string[]; default_rooms: string[] };
export function CardSummary({card, grant}: {card: Card; grant?: string}) {
  const {locale} = useI18n();
  const w = words[locale];
  const extra = card.effective_rooms.filter(code => !card.default_rooms.includes(code));
  return <details className="border-b border-border bg-surface px-3 py-2 text-sm text-ink">
    <summary className="min-h-11 cursor-pointer content-center rounded-lg font-semibold focus-ring"><IdCard className="inline text-emerald-700" size={20}/> {w[5]} · <span data-card-id className="select-all break-all">{card.key_id}</span> ({new Set([...card.effective_rooms,...(grant?[grant]:[])]).size})</summary>
    <p className="mt-2">{w[6]}: {card.default_rooms.join(' · ') || '—'}</p>
    <p>{w[7]}: {extra.join(' · ') || '—'}</p>
    {grant && <p>{w[8]}: {grant}</p>}
  </details>;
}

export function DoorCard({code, name, card, signedIn, check, close, open}: {
  code: string; name: string; card: Card | null; signedIn: boolean;
  check: () => Promise<boolean>; close: () => void; open: () => void;
}) {
  const {locale,t} = useI18n();
  const w = words[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [state,set] = useState<'idle'|'checking'|'failed'>('idle');
  useEffect(()=>{
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  },[]);
  async function scan() {
    set('checking');
    const ok = await check();
    if (!dialog.current?.open) return;
    if (ok) open(); else set('failed');
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="door-question" data-door-card={code}
    className="fixed inset-0 m-auto w-[min(92vw,390px)] rounded-2xl bg-surface p-5 text-ink shadow-xl backdrop:bg-slate-950/60">
    <h2 id="door-question" className="text-lg font-bold">{w[0]}</h2>
    <div className="my-4 space-y-2 rounded-xl bg-success-surface p-4 text-success border border-success-border">
      <IdCard size={28}/><strong className="block">{code} · {name}</strong>
      {card && <p className="select-all break-all font-mono">{card.key_id}</p>}
    </div>
    {state==='failed' && <p role="alert" className="mb-3">{card?w[2]:w[4]}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="min-h-11 rounded-xl border border-border px-3" onClick={close}>{t('common.cancelAction')}</button>
      {signedIn ? <button type="button" data-scan-card disabled={state==='checking'} onClick={scan} className="min-h-11 flex-1 rounded-xl bg-emerald-700 px-3 font-bold text-white">{state==='checking'?t('common.loading'):w[1]}</button>
        : <Link href="/sections" className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-700 px-3 font-bold text-white">{w[3]}</Link>}
    </div>
  </dialog>;
}

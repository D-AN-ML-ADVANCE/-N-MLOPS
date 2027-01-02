import { DraftButtons, useDraftHistory } from '@/components/DraftHistory';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clearPortalSession, LOGIN_ROUTES, getPatientSession, patientFetch, portalFetch, portalHeaders, type PatientSession, type PortalSession } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useChallenge } from '@/lib/useChallenge';
import { security, copy, reauthenticate } from './copy';

type Profile = {
  role: 'patient' | PortalSession['role'];
  employee_code: string | null;
  account_name: string | null;
  display_name: string;
  birth_date: string | null;
  address: string;
  email: string | null;
  has_photo: boolean;
  version: number;
};

type Notice = 'busy' | 'done' | 'sent' | 'error' | 'invalid' | 'stale' | 'patient' | 'reauth' | 'pinAuth' | 'pinInvalid' | 'mismatch' | null;
const card = 'space-y-3 rounded-2xl border border-border bg-surface p-5';
const field = 'focus-ring mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface-muted p-2';
const button = 'focus-ring min-h-11 rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-60';
const remove = 'focus-ring min-h-11 rounded-xl border border-current px-3 font-semibold text-red-700 dark:text-red-300';

export default function Editor({ owner }: { owner: PatientSession | PortalSession }) {
  const { locale, t } = useI18n();
  const l = copy[locale];
  const role = 'role' in owner ? owner.role : 'patient';
  const [profile, setProfile] = useState<Profile>();
  const [notice, setNotice] = useState<Notice>('busy');
  const [detailsRevision, setDetailsRevision] = useState(0);
  const [email, setEmail] = useState('');
  const sec = security[locale];
  const pin = useChallenge();
  const { start: startPin, cancel: cancelPin, throttle: throttlePin } = pin;
  const enrollment = useChallenge();
  const { start: startEmail, cancel: cancelEmail, throttle: throttleEmail } = enrollment;
  const [code, setCode] = useState('');
  const [photo, setPhoto] = useState<string | null>();
  const pending = useRef(false);
  const current = useCallback(() => 'role' in owner
    ? portalHeaders().Authorization === `Bearer ${owner.token}`
    : getPatientSession() === owner, [owner]);
  const request = useCallback((path: string, init?: RequestInit) => {
    if (!current()) throw new Error('Session changed');
    return (role === 'patient' ? patientFetch : portalFetch)(`/profile/${path}`, { cache: 'no-store', ...init });
  }, [current, role]);

  const run = useCallback(async (path = 'me', init?: RequestInit) => {
    if (pending.current || !current()) return;
    pending.current = true;
    setNotice('busy');
    try {
      let response = await request(path, init);
      const stale = response.status === 409;
      if (stale) {
        cancelPin();
        setProfile(undefined);
        cancelEmail();
        setCode('');
        setEmail('');
        setPhoto(undefined);
        response = await request('me');
      }
      if (!current()) return;
      const pinAction = path.startsWith('pin/');
      if (!stale && response.status === 429 && (pinAction || path.startsWith('email/'))) {
        (pinAction ? throttlePin : throttleEmail)(response);
        setNotice(null);
        return;
      }
      if (!stale && pinAction && role !== 'patient') {
        if (response.status === 403) {
          cancelPin();
          setNotice('pinAuth');
        } else if (!response.ok) {
          setNotice(response.status === 400 ? 'pinInvalid' : 'error');
        } else if (path === 'pin/request') {
          const timing = await response.json();
          if (!current()) return;
          startPin(timing);
          setNotice('sent');
        } else if (response.status === 200) {
          clearPortalSession();
          window.location.replace(LOGIN_ROUTES[role]);
        } else setNotice('error');
        return;
      }
      if (!response.ok) {
        const emailAction = path.startsWith('email');
        if (emailAction && response.status === 403 && role !== 'patient') setNotice('reauth');
        else if (emailAction && response.status === 422 && role === 'patient') setNotice('patient');
        else setNotice([400, 413, 415, 422].includes(response.status) ? 'invalid' : 'error');
        return;
      }
      if (!stale && path === 'email/request') {
        const timing = await response.json();
        if (!current()) return;
        startEmail(timing);
        setCode('');
        setNotice('sent');
        return;
      }
      const next: Profile = await response.json();
      if (!current()) return;
      if (next.role !== role || !Number.isInteger(next.version)) throw new Error('Unexpected profile');
      setPhoto(undefined);
      if (stale || path.startsWith('me')) setDetailsRevision(value => value + 1);
      cancelPin();
      setProfile(next);
      cancelEmail();
      setCode('');
      setEmail(next.email ?? '');
      setNotice(stale ? 'stale' : init ? 'done' : null);
    } catch {
      if (current()) setNotice('error');
    } finally {
      pending.current = false;
    }
  }, [current, request, role, cancelPin, cancelEmail, startPin, startEmail, throttlePin, throttleEmail]);

  useEffect(() => { void run(); }, [run]);
  useEffect(() => {
    if (profile?.email && window.location.hash === '#pin-reset') {
      document.getElementById('pin-reset')?.focus();
    }
  }, [profile?.email]);
  useEffect(() => {
    if (!profile?.has_photo) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    async function load() {
      try {
        const res = await request('photo', { signal });
        if (!res.ok) throw new Error('Photo unavailable');
        const blob = await res.blob();
        if (blob.type !== 'image/jpeg') throw new Error('Invalid photo');
        if (signal.aborted || !current()) return;
        url = URL.createObjectURL(blob);
        setPhoto(url);
      } catch {
        if (!signal.aborted && current()) setPhoto(null);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [profile, current, request]);

  const status = <div role="status" className="sticky top-0 z-10 bg-surface font-semibold">
    {notice === 'pinAuth' ? <a className="underline" href={role === 'patient' ? '/sections' : LOGIN_ROUTES[role]}>{sec.hint}</a>
      : notice === 'pinInvalid' ? sec.invalid : notice === 'mismatch' ? sec.mismatch
      : notice === 'reauth' ? <a className="underline" href="/sections">{reauthenticate[locale]}</a> : notice && l[notice]}
  </div>;
  if (!profile) return <>{status}{notice !== 'busy' && <button className={button} onClick={() => run()}>{l.retry}</button>}</>;
  const { version } = profile;
  function json(path: string, data: object) {
    void run(path, { method: path === 'me' ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(path.startsWith('pin/') ? data : { ...data, version }) });
  }
  function sendLabel(flow: ReturnType<typeof useChallenge>) {
    const label = flow.requested ? sec.resend : l.send;
    return flow.wait ? `${label} (${flow.wait} ${sec.unit})` : label;
  }
  function timing(flow: ReturnType<typeof useChallenge>) {
    return <>
      {flow.blocked > 0 && <p>{sec.wait} {flow.blocked} {sec.unit}</p>}
      {flow.requested && <p>{flow.expires ? `${sec.expires} ${flow.expires} ${sec.unit}` : sec.expired}</p>}
    </>;
  }
  function deletion(path: string, label: string, message = `${label}?`) {
    return <button type="button" className={remove} onClick={() => {
      if (window.confirm(message)) void run(`${path}?version=${version}`, { method: 'DELETE' });
    }}>{label}</button>;
  }
  return <>
    {status}
    <fieldset disabled={notice === 'busy'} className="min-w-0 space-y-5">
      <form key={detailsRevision} autoComplete="off" className={card} onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        json('me', { display_name: data.get('display_name'), birth_date: data.get('birth_date') || null, address: data.get('address') });
      }}>
        <h2 className="break-words text-lg font-bold">{[role === 'patient' ? t('sections.patient.title') : t(`login.role.${role}`), profile.account_name, profile.employee_code].filter(Boolean).join(' · ')}</h2>
        <DetailsDraft profile={profile} />
      </form>
      <section className={card}>
        <h2 className="break-words text-lg font-bold">{l.email}{profile.email && `: ${profile.email}`}</h2>
        <p>{role === 'patient' ? l.patient : l.staff}</p>
        <form className="space-y-3" autoComplete="off" onSubmit={e => { e.preventDefault(); json('email/request', { email }); }}>
          <input aria-label={l.email} className={field} type="email" required value={email} onChange={e => { setEmail(e.target.value); cancelEmail(); setCode(''); setNotice(null); }} />
          <button disabled={!!enrollment.wait} className={button}>{sendLabel(enrollment)}</button>
        </form>
        {timing(enrollment)}
        {enrollment.expires > 0 && <form className="space-y-3" onSubmit={e => { e.preventDefault(); json('email/verify', { email, code }); }}>
          <label className="block">{l.code}<input className={field} required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value)} /></label>
          <button disabled={!!enrollment.blocked} className={button}>{l.verify}</button>
        </form>}
        {profile.email && deletion('email', l.removeEmail)}
      </section>
      {role !== 'patient' && profile.email && <section id="pin-reset" tabIndex={-1} className={card}>
        <h2 className="text-lg font-bold">{sec.reset}</h2>
        <p>{sec.hint}</p>
        <p className="break-words">{profile.email}</p>
        <button type="button" className={button} disabled={!!pin.wait} onClick={() => json('pin/request', {})}>{sendLabel(pin)}</button>
        {timing(pin)}
        {pin.expires > 0 && <form key={pin.expiry} className="space-y-3" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const new_pin = data.get('new_pin');
          if (new_pin !== data.get('confirm')) return setNotice('mismatch');
          json('pin/verify', { code: data.get('code'), new_pin });
        }}>
          <label className="block">{l.code}<input className={field} name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} /></label>
          {(['new_pin', 'confirm'] as const).map(name => <label key={name} className="block">
            {name === 'confirm' ? sec.confirm : sec.pin}
            <input className={field} name={name} required type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6,8}" maxLength={8} />
          </label>)}
          <button className={button} disabled={!!pin.blocked}>{sec.reset}</button>
        </form>}
      </section>}
      <section className={card}>
        <h2 className="text-lg font-bold">{l.photo}</h2>
        {profile.has_photo && (photo ? <Image unoptimized width={128} height={160} src={photo} alt={l.photo} className="h-40 w-32 rounded-lg object-contain" onError={() => setPhoto(null)} /> : photo === null ? <p role="alert">{l.photoError}</p> : l.busy)}
        <form className="space-y-3" key={version} onSubmit={e => {
          e.preventDefault();
          const file = e.currentTarget.querySelector('input')?.files?.[0];
          if (!file?.size || file.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) return setNotice('invalid');
          void run(`photo?version=${version}`, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
        }}>
          <label className="block">JPEG / PNG ≤ 2 MiB<input className={field} type="file" accept="image/jpeg,image/png" required /></label>
          <button className={button}>{l.upload}</button>
        </form>
        {profile.has_photo && deletion('photo', l.removePhoto)}
      </section>
      {deletion('me', l.clear, l.confirm)}
    </fieldset>
  </>;
}

function DetailsDraft({ profile }: { profile: Profile }) {
  const { locale } = useI18n();
  const l = copy[locale];
  const draft = useDraftHistory({ display_name: profile.display_name, birth_date: profile.birth_date ?? '', address: profile.address });
  return <>
        <label className="block">{l.name}<input className={field} name="display_name" maxLength={100} value={draft.value.display_name} onChange={e => draft.change({ ...draft.value, display_name: e.target.value }, 'display_name')} /></label>
        <label className="block">{l.birth}<input className={field} type="date" name="birth_date" value={draft.value.birth_date} onChange={e => draft.change({ ...draft.value, birth_date: e.target.value }, 'birth_date')} /></label>
        <label className="block">{l.address}<textarea className={field} name="address" maxLength={300} value={draft.value.address} onChange={e => draft.change({ ...draft.value, address: e.target.value }, 'address')} /></label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DraftButtons {...draft.controls} />
          <button className={button}>{l.save}</button>
        </div>
  </>;
}

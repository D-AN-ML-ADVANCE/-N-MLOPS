'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useHydrated, usePatientSession, usePortalSession } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { profileTitle } from './title';
import Editor from './Editor';

// Remount all private state on session replacement without using credentials as keys.
const ids = new WeakMap<object, number>();
let sequence = 0;
function sessionId(owner: object) {
  if (!ids.has(owner)) ids.set(owner, ++sequence);
  return ids.get(owner);
}

function Profile() {
  const patient = usePatientSession();
  const portal = usePortalSession();
  const { locale, t } = useI18n();
  const requested = useSearchParams().get('as');
  const kind = requested ?? (patient && portal ? null : patient ? 'patient' : 'portal');
  const owner = kind === 'patient' ? patient : kind === 'portal' ? portal : null;
  if (!useHydrated()) return null;
  return <main lang={locale} className="mx-auto max-w-2xl space-y-5 px-4 py-8 text-ink print:hidden">
    <h1 className="text-2xl font-bold">{profileTitle[locale]}</h1>
    <nav className="flex flex-wrap gap-4 font-semibold text-primary">
      {patient && <Link className="focus-ring underline" aria-current={kind === 'patient' ? 'page' : undefined} href="/profile?as=patient">{t('sections.patient.title')}</Link>}
      {portal && <Link className="focus-ring underline" aria-current={kind === 'portal' ? 'page' : undefined} href="/profile?as=portal">{t(`login.role.${portal.role}`)}</Link>}
      {!owner && kind !== null && <Link className="focus-ring underline" href="/sections">{t('login.submit')}</Link>}
    </nav>
    {owner && <Editor key={sessionId(owner)} owner={owner} />}
  </main>;
}

export default function Page() {
  return <Suspense><Profile /></Suspense>;
}

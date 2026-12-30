import { useCallback, useEffect, useRef, useState } from 'react';
import { patientFetch, portalFetch, type PatientSession, type PortalSession } from '@/lib/auth';

type Owner = PatientSession | PortalSession;
type Card = { owner: Owner; key_id: string; effective_rooms: string[]; default_rooms: string[] };
const valid = (rooms: unknown): rooms is string[] => Array.isArray(rooms) && rooms.every(
  code => typeof code === 'string' && /^(P[0-7]0[1-6]|[BC](0[1-9]|[12][0-9]|3[0-6]))$/.test(code));

// Keep a single owner even on devices with both a portal and a patient session.
export function useRoomAccess(owner: Owner | null) {
  const [snapshot, set] = useState<Card | null>(null);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async (code?: string, visitId?: number) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const init = { signal: controller.signal, cache: 'no-store' } as const;
    try {
      if (!owner || document.hidden || !navigator.onLine) throw Error();
      const member = 'phone' in owner;
      const res = await (member ? patientFetch : portalFetch)('/auth/map-access', init);
      const data = res.ok ? await res.json() : null;
      if (controller.signal.aborted) return false;
      if (data?.role !== (member ? 'member' : owner.role) || !valid(data.effective_rooms) ||
          !valid(data.default_rooms) || typeof data.key_id !== 'string') throw Error();
      set({ ...data, owner });
      if (!code || data.effective_rooms.includes(code)) return true;
      if (!member || !visitId) return false;
      const visit = await patientFetch('/rooms/visits/' + visitId + '/map-access', init);
      const grant = visit.ok ? await visit.json() : null;
      return !controller.signal.aborted && grant?.patient_id === visitId && grant.room_code === code;
    } catch {
      if (!controller.signal.aborted) set(null);
      return false;
    }
  }, [owner]);
  useEffect(() => {
    if (!owner) return;
    const sync = () => { void refresh(); };
    const timer = window.setInterval(sync, 15000);
    const first = window.setTimeout(sync, 0);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      pending.current?.abort();
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [owner, refresh]);
  return { card: owner && snapshot?.owner === owner ? snapshot : null, refresh };
}

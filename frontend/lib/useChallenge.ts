import { useCallback, useEffect, useState } from 'react';

type Timing = { expires_in_seconds?: number; resend_after_seconds?: number };

export function useChallenge() {
  const [expiry, setExpiry] = useState(0);
  const [resend, setResend] = useState(0);
  const [blocked, setBlocked] = useState(0);
  const [now, setNow] = useState(0);
  const remaining = (deadline: number) => Math.max(0, Math.ceil((deadline - now) / 1000));
  const running = Math.max(expiry, resend, blocked) > now;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  const start = useCallback((timing: Timing) => {
    const time = Date.now();
    setNow(time);
    setExpiry(time + (timing.expires_in_seconds ?? 300) * 1000);
    setResend(time + (timing.resend_after_seconds ?? 30) * 1000);
  }, []);
  const throttle = useCallback((response: Response) => {
    const time = Date.now();
    setNow(time);
    setBlocked(time + (Number(response.headers.get('Retry-After')) || 30) * 1000);
  }, []);
  const cancel = useCallback(() => setExpiry(0), []);
  const clear = useCallback(() => { setExpiry(0); setResend(0); setBlocked(0); }, []);
  return { clear, start, throttle, cancel, expiry, requested: !!expiry, expires: remaining(expiry),
    wait: remaining(Math.max(resend, blocked)), blocked: remaining(blocked) };
}

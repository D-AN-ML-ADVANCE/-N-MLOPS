"use client";

import { useEffect, useRef, useState } from "react";
import { patientFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { channelCopy } from "@/lib/channel-copy";
import { primaryAction } from "./PhoneField";

export default function EmailVerification() {
  const { t, locale } = useI18n();
  const copy = channelCopy[locale];
  const [enabled, setEnabled] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [delay, setDelay] = useState(0);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    void patientFetch("/auth/otp-options", { cache: "no-store", signal: ctrl.signal })
      .then(r => r.ok ? r.json() : null).then(data => setEnabled(data?.email === true)).catch(() => {});
    return () => { ctrl.abort(); request.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!delay) return;
    const timer = setTimeout(() => setDelay(delay - 1), 1000);
    return () => clearTimeout(timer);
  }, [delay]);
  async function submit(check: boolean) {
    if (request.current || (!check && delay)) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    try {
      const response = await patientFetch(check ? "/auth/email/verify" : "/auth/email/request", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify(check ? { email, code } : { email }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 403) {
        setError(locale === "vi" ? "Hãy xác minh lại số điện thoại qua kênh dự phòng rồi liên kết trong 15 phút." : "Verify your phone using a backup channel, then link within 15 minutes.");
      } else if (response.status === 429) {
        if (!check) setDelay(Number(response.headers.get("Retry-After")) || 30);
        setError(t("login.errorRateLimited"));
      } else if (response.ok && check && data?.email_verified === true) {
        setVerified(true); setEmail(""); setCode("");
      } else if (response.ok && !check && data?.delivery === "email") {
        setSent(true); setDelay(30); setCode("");
      } else setError(check && response.status === 400 ? t("verify.errorVerify") : check ? t("verify.errorUnreachable") : copy[6]);
    } catch { setError(t("verify.errorUnreachable")); }
    finally {
      setBusy(false); request.current = null;
      requestAnimationFrame(() => input.current?.focus());
    }
  }
  if (!enabled) return null;
  return <details className="mt-5 border-t border-border pt-3 text-sm text-ink">
    <summary className="focus-ring cursor-pointer py-3 font-bold">{copy[2]}</summary>
    {verified ? <p role="status" className="font-semibold text-info">{copy[4]}</p> :
      <form aria-busy={busy} onSubmit={e => { e.preventDefault(); void submit(sent); }}>
        <label className="block break-words font-semibold">{sent ? email : "Email"}
          {sent && <span className="mt-1 block font-normal text-ink-muted">{copy[3]}</span>}
          <input ref={input} required readOnly={busy} type={sent ? "text" : "email"} autoComplete={sent ? "one-time-code" : "email"}
            inputMode={sent ? "numeric" : "email"} pattern={sent ? "[0-9]{6}" : undefined} maxLength={sent ? 12 : 254}
            value={sent ? code : email} onChange={e => { setError(""); if (sent) setCode(e.target.value.replace(/[\s-]/g, "")); else setEmail(e.target.value); }}
            className="focus-ring mt-2 w-full rounded-xl border border-border-strong bg-canvas p-3 text-base" />
        </label>
        {error && <p className="mt-2" role="alert">{error}</p>}
        <button disabled={busy || (!sent && delay > 0)} className={primaryAction + " mt-3"}>
          {!sent && delay ? t("verify.resendIn", { seconds: delay }) : t(sent ? "verify.verify" : "verify.sendOtp")}
        </button>
        {sent && <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className="focus-ring min-h-11 text-info" disabled={busy || !!delay} onClick={() => void submit(false)}>{delay ? t("verify.resendIn", { seconds: delay }) : t("verify.resend")}</button>
          <button type="button" className="focus-ring min-h-11" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>{copy[5]}</button>
        </div>}
      </form>}
  </details>;
}

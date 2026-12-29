"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Globe2, LoaderCircle, RefreshCw, WifiOff } from "lucide-react";
import PhoneField, { FieldError, PhoneShell, ReceptionLink, primaryAction, usePhoneCountry } from "@/components/PhoneField";
import { displayPhone, patientPhone, phoneCountry } from "@/lib/phone";
import { REGIONS } from "@/lib/region";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import {
  classifyFailure,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import { DEPARTMENT_KEYS, useI18n, type TranslationKey } from "@/lib/i18n";
import SkipLink from "@/components/SkipLink";
import { patientLandingRoute, setPatientSession } from "@/lib/auth";

const RESEND_COOLDOWN_SECONDS = 30;

// Map a backend status code to an existing translation key. The server's English
// `detail` string must never reach the UI (it is untranslated and can echo
// internals), so every non-ok response is mapped by status instead.
function apiErrorMessage(
  status: number,
  invalidKey: TranslationKey
): TranslationKey {
  if (status === 429) return "login.errorRateLimited";
  if (status === 400 || status === 422) return invalidKey;
  return "verify.errorUnreachable";
}

export default function VerifyPage() {
  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-canvas">
        <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
          <VerifyFlow />
        </Suspense>
      </main>
    </>
  );
}

function VerifyFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useI18n();

  // Older links can still include a phone. New lookups pass it only within this tab.
  const [draft, setDraft] = useState(() => {
    const preset = searchParams.get("phone") ?? "";
    return phoneCountry(preset) ? preset : "";
  });
  const { country, setCountry } = usePhoneCountry(phoneCountry(draft));
  const [options, setOptions] = useState<string[] | null>(null);
  const [probe, setProbe] = useState(0);
  const dial = REGIONS.find(region => region.code === country)?.dial;
  const offline = options?.length === 0;
  const available = Boolean(dial && options?.includes(dial));
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void fetchWithTimeout(apiUrl("/auth/otp-options"), { cache: "no-store", signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (controller.signal.aborted) return;
        setOptions(data?.debug === true ? REGIONS.map(region => region.dial)
          : Array.isArray(data?.prefixes) ? data.prefixes : []);
      })
      .catch(() => { if (!controller.signal.aborted) setOptions([]); });
    return () => controller.abort();
  }, [probe]);
  const originalPhone = useRef(draft);
  useEffect(() => {
    let pending: string | null;
    try {
      pending = sessionStorage.getItem("pendingVerifyPhone");
      sessionStorage.removeItem("pendingVerifyPhone");
    } catch { return; }
    if (pending && phoneCountry(pending) && !searchParams.has("phone")) {
      setCountry(phoneCountry(pending));
      originalPhone.current = pending;
      setDraft((current) => current || pending);
    }
  }, [searchParams, setCountry]);
  const retrySend = useRef(false);
  const [otp, setOtp] = useState("");
  // Bind retries and verification to the exact destination of the initial send.
  const [sentPhone, setSentPhone] = useState("");
  const otpSent = Boolean(sentPhone);
  const phone = sentPhone || patientPhone(draft, country);
  const [devCode, setDevCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<TranslationKey | "">("");
  const [netFailure, setNetFailure] = useState<FailureState | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const [cooldown, setCooldown] = useState({ phone: "", until: 0 });
  const waiting = phone === cooldown.phone && resendIn > 0;
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const restoreAfterProbe = useRef(false);
  const retryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (options && restoreAfterProbe.current) {
      restoreAfterProbe.current = false;
      (available ? phoneInputRef.current : retryRef.current)?.focus();
    }
  }, [options, available]);
  const prevOtpSent = useRef(false);
  // Synchronous guards: React state updates are async, so three rapid clicks in
  // one tick all saw sending=false/verifying=false and fired three requests.
  const sendingRef = useRef(false);
  const verifyingRef = useRef(false);
  const prevErrorRef = useRef("");

  // The submit button that triggered a step unmounts when the step changes
  // (send OTP swaps the form, "Change Mobile Number" swaps it back), which
  // drops focus to <body>. Move focus to the next field the user must fill.
  useEffect(() => {
    if (otpSent) otpInputRef.current?.focus();
    else if (prevOtpSent.current) phoneInputRef.current?.focus();
    prevOtpSent.current = otpSent;
  }, [otpSent]);

  // The submit button is disabled while a request is in flight, which drops
  // focus to <body> if the request fails. Return focus to the field the user
  // must correct once the error renders (role=alert announces the message).
  useEffect(() => {
    if (error && error !== prevErrorRef.current) {
      if (otpSent) otpInputRef.current?.select();
      else phoneInputRef.current?.focus();
    }
    prevErrorRef.current = error;
  }, [error, otpSent]);

  useEffect(() => {
    if (!cooldown.until) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldown.until - Date.now()) / 1000));
      setResendIn(remaining);
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown.until]);

  function delaySend(seconds: number) {
    setCooldown({ phone, until: Date.now() + seconds * 1000 });
    setResendIn(seconds);
  }

  async function requestOtp() {
    // Do not race a verification in flight: a resend mid-verify can swap the
    // code under the pending request and clear the OTP field.
    if (sendingRef.current || verifyingRef.current || waiting || !available) return;
    setError("");
    setNetFailure(null);

    if (!phone) {
      setError("verify.errorPhone");
      return;
    }

    retrySend.current = true;
    sendingRef.current = true;
    setSending(true);

    const controller = new AbortController();
    active.current = controller;
    try {
      const response = await fetchWithTimeout(apiUrl("/auth/request-otp"), {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;

      if (!response.ok) {
        if (response.status === 429 || response.status === 503) {
          const retry = Number(response.headers.get("Retry-After"));
          delaySend(Number.isSafeInteger(retry) && retry > 0 ? retry : RESEND_COOLDOWN_SECONDS);
        }
        setError(response.status === 503 || response.status === 422 ? "verify.smsUnavailable" : apiErrorMessage(response.status, "verify.errorPhone"));
        return;
      }

      // Old servers created a code but never submitted an SMS. Fail closed.
      if (data?.delivery !== "sms" && !(data?.delivery === "debug" && typeof data.dev_code === "string" && /^[0-9]{6}$/.test(data.dev_code))) {
        setError("verify.smsUnavailable");
        return;
      }
      if (!Number.isSafeInteger(data?.expires_in_seconds) || data.expires_in_seconds <= 0) {
        setError("verify.errorUnreachable");
        return;
      }
      setSentPhone(phone);
      setOtp("");
      setDevCode(data.delivery === "debug" ? data.dev_code : "");
      delaySend(RESEND_COOLDOWN_SECONDS);
      otpInputRef.current?.focus();
    } catch (err) {
      const mapped = classifyFailure(err, "verify.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function handleVerifyOtp() {
    if (sendingRef.current || verifyingRef.current) return;
    setError("");
    setNetFailure(null);

    if (!sentPhone || !otp) {
      setError("verify.errorEnterOtp");
      return;
    }

    // Backend pattern is ^[0-9]{6}$ (422 otherwise). Reject short codes here
    // instead of burning a verify attempt / rate-limit slot on a typo.
    if (!/^[0-9]{6}$/.test(otp)) {
      setError("verify.errorEnterOtp");
      return;
    }

    retrySend.current = false;
    verifyingRef.current = true;
    setVerifying(true);

    const controller = new AbortController();
    active.current = controller;
    try {
      const response = await fetchWithTimeout(apiUrl("/auth/verify-otp"), {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otp }),
      });

      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;

      if (!response.ok) {
        setError(apiErrorMessage(response.status, "verify.errorVerify"));
        return;
      }

      if (data?.verified !== true || data.phone !== phone || typeof data.patient_token !== "string" || !data.patient_token.trim()) {
        setError("verify.errorUnreachable");
        return;
      }
      setPatientSession(phone, data.patient_token);

      // `?next=` (from Check Token) opens that token; otherwise an existing
      // visit reopens and a first-time patient continues to registration.
      const next = searchParams.get("next");
      if (next && (!originalPhone.current || originalPhone.current === phone) && /^\/queue\/\d+$/.test(next)) {
        router.replace(next);
      } else {
        const code = searchParams.get("department");
        const destination = code && Object.hasOwn(DEPARTMENT_KEYS, code)
          ? `/register?department=${code}`
          : await patientLandingRoute(phone);
        if (!controller.signal.aborted) router.replace(destination);
      }
    } catch (err) {
      const mapped = classifyFailure(err, "verify.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  }

  const busy = sending || verifying;
  const errorLine = error && <FieldError>{t(error === "verify.errorEnterOtp" ? "verify.otpPlaceholder" : error)}</FieldError>;
  return (
    <PhoneShell title={t(otpSent ? "verify.otpLabel" : "verify.title")}>
      {!otpSent ? (
        <form aria-busy={sending} onSubmit={event => { event.preventDefault(); void requestOtp(); }}>
          <PhoneField country={country} showInput={available}
            setCountry={setCountry} inputRef={phoneInputRef}
            value={draft} disabled={sending} invalid={error === "verify.errorPhone"}
            onChange={value => {
              setDraft(value);
              setError("");
              setNetFailure(null);
            }} />
          {available ? (
            <>
              <div className="mb-4 mt-2 text-sm text-ink-muted">{errorLine || t("verify.sendHint")}</div>
              <button type="submit" disabled={sending || waiting} className={primaryAction}>
                {waiting ? t("verify.resendIn", { seconds: resendIn }) : t(sending ? "verify.sending" : "verify.sendOtp")}
              </button>
            </>
          ) : (
            <div className="mt-5 border-t border-border pt-5">
              <div role="status" className="flex items-start gap-3 text-sm leading-6">
                {!options ? (
                  <><LoaderCircle size={20} aria-hidden className="mt-0.5 shrink-0 motion-safe:animate-spin text-info" />{t("verify.smsChecking")}</>
                ) : (
                  <>
                    {offline ? <WifiOff size={21} className="mt-0.5 shrink-0 text-warning" aria-hidden />
                      : <Globe2 size={21} className="mt-0.5 shrink-0 text-info" aria-hidden />}
                    <div>
                      <p className="text-base font-bold">{offline ? t("verify.smsConnection") : t("verify.smsRegion", { dial: dial ?? "" })}</p>
                      <p className="mt-1 text-ink-muted">{t(offline ? "verify.smsRecovery" : "verify.smsAlternative")}</p>
                    </div>
                  </>
                )}
              </div>
              {options && <button ref={retryRef} type="button" className={primaryAction + " mt-5"} onClick={() => {
                restoreAfterProbe.current = true;
                setOptions(null);
                setProbe(value => value + 1);
              }}><RefreshCw aria-hidden size={17} />{t("common.retry")}</button>}
            </div>
          )}
        </form>
      ) : (
        <form aria-busy={busy} onSubmit={event => { event.preventDefault(); void handleVerifyOtp(); }}>
          <div role="status" className="mb-4 text-sm leading-6 text-ink-muted tabular-nums">
            <p className="font-semibold text-ink">{t("verify.sentTo", { phone: displayPhone(sentPhone, true) })}</p>
            <p>{devCode ? t("verify.devOtp", { code: devCode }) : t("verify.checkMessages")}</p>
          </div>
          <label htmlFor="otp" className="sr-only">{t("verify.otpPlaceholder")}</label>
          <input ref={otpInputRef} id="otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code"
            aria-describedby={error ? "field-error" : undefined} readOnly={busy} value={otp} aria-invalid={error === "verify.errorVerify" || error === "verify.errorEnterOtp"}
            onChange={event => {
              setOtp(event.target.value.replace(/[\s-]/g, ""));
              setError("");
              setNetFailure(null);
            }}
            placeholder="······" className="focus-ring w-full rounded-xl tabular-nums border border-border-strong px-3 py-3 text-center text-xl font-bold tracking-[0.4em]" />
          {errorLine}
          <button type="submit" disabled={busy} className={primaryAction + " mt-4"}>
            {t(verifying ? "verify.verifying" : "verify.verify")}
          </button>
          <button type="button" onClick={requestOtp} disabled={busy || waiting}
            className="focus-ring mt-2 min-h-11 w-full rounded-xl text-sm font-bold text-info tabular-nums disabled:text-ink-muted">
            {waiting ? t("verify.resendIn", { seconds: resendIn }) : t(sending ? "verify.sending" : "verify.resend")}
          </button>
          <span role="status" className="sr-only">{!waiting && !busy ? t("verify.resend") : ""}</span>
          <button type="button" disabled={busy} onClick={() => {
            setSentPhone("");
            setOtp("");
            setDevCode("");
            setError("");
            setNetFailure(null);
          }} className="focus-ring min-h-11 w-full rounded-xl border border-border text-sm font-semibold hover:bg-canvas">
            {t("verify.changeNumber")}
          </button>
        </form>
      )}
      {netFailure && (
        <div role="alert" className="mt-4 rounded-xl border border-border p-3 text-sm">
          <p className="font-bold">{failureText(netFailure, t).title}</p>
          <p className="text-ink-muted">{failureText(netFailure, t).body}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} className="focus-ring min-h-11 rounded-xl border border-border px-3 font-bold"
              onClick={() => retrySend.current ? void requestOtp() : void handleVerifyOtp()}>{t("common.retry")}</button>
            <Link href="/check-token" className="focus-ring py-3 underline">{t("nav.checkToken")}</Link>
          </div>
        </div>
      )}
      <ReceptionLink />
    </PhoneShell>
  );
}

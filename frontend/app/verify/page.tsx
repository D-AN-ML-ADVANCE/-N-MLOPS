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
import { familyDestination, patientLandingRoute, setPatientSession } from "@/lib/auth";

import type { PhoneConfig } from "@/lib/firebase-phone";
import { channelCopy } from "@/lib/channel-copy";

type Channel = "email" | "sms" | "firebase" | "whatsapp";
const backupCopy = {
  vi: ["Dự phòng", "SMS chính chưa khả dụng. Chọn kênh dự phòng nếu bạn muốn tiếp tục."],
  en: ["Backup", "Primary SMS is unavailable. Select a backup method to continue."],
  es: ["Alternativa", "SMS principal no disponible. Elige una alternativa para continuar."],
  fr: ["Secours", "SMS principal indisponible. Sélectionnez une solution de secours pour continuer."],
  hi: ["वैकल्पिक", "मुख्य SMS सेवा उपलब्ध नहीं है। जारी रखने के लिए विकल्प चुनें।"],
  zh: ["备用", "主短信服务不可用。请选择备用方式继续。"],
};
const trialCopy = {
  vi: "SMS Infobip đang dùng thử, chỉ gửi đến số đã xác minh trước. Với số khác, hãy chọn kênh dự phòng nếu có hoặc liên hệ quầy tiếp đón.",
  en: "Infobip trial SMS is limited to pre-verified numbers. For other numbers, choose a backup method if available or contact reception.",
  es: "Los SMS de prueba de Infobip solo llegan a números verificados previamente. Elige otra opción disponible o contacta con recepción.",
  fr: "Les SMS d’essai Infobip sont réservés aux numéros déjà vérifiés. Choisissez une autre option disponible ou contactez l’accueil.",
  hi: "Infobip परीक्षण SMS केवल पहले से सत्यापित नंबरों के लिए है। दूसरा उपलब्ध विकल्प चुनें या रिसेप्शन से संपर्क करें।",
  zh: "Infobip 试用短信仅发送给预先验证的号码。其他号码请选择可用的备用方式或联系接待处。",
};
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
      <main id="main" className="access-shell min-h-screen bg-canvas">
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
  const { t, locale } = useI18n();
  const copy = channelCopy[locale];
  const [firebase, setFirebase] = useState<PhoneConfig | null>(null);
  const [whatsapp, setWhatsapp] = useState<string[]>([]);
  const [smsTrial, setSmsTrial] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [email, setEmail] = useState("");
  const [choice, setChoice] = useState<Channel | null>(null);
  const emailCopy = locale === "vi" ? {
    title: "Đăng nhập bằng email",
    label: "Email đã liên kết",
    hint: "Lần đầu sử dụng? Chọn kênh dự phòng để xác minh số điện thoại, sau đó vào trang đăng ký hoặc vé khám trong 15 phút và chọn “Liên kết email đăng nhập”. SMS không được gửi tự động.",
    check: "Nếu email này đã liên kết với số điện thoại, hãy kiểm tra hộp thư đến và thư rác để tìm mã OTP.",
    change: "Đổi thông tin hoặc chọn kênh dự phòng",
  } : {
    title: "Sign in by email",
    label: "Linked email address",
    hint: "First time? Choose a backup method to verify your phone, then within 15 minutes open registration or your ticket and select “Link login email”. No SMS is sent automatically.",
    check: "If this email is linked to your phone number, check your inbox and spam folder for the code.",
    change: "Change details or choose a backup method",
  };
  const captcha = useRef<HTMLDivElement>(null);
  const confirm = useRef<((code: string) => Promise<string>) | null>(null);

  // Older links can still include a phone. New lookups pass it only within this tab.
  const [draft, setDraft] = useState(() => {
    const preset = searchParams.get("phone") ?? "";
    return phoneCountry(preset) ? preset : "";
  });
  const { country, setCountry } = usePhoneCountry(phoneCountry(draft));
  const [options, setOptions] = useState<string[] | null>(null);
  const [probe, setProbe] = useState(0);
  const dial = REGIONS.find(region => region.code === country)?.dial;
  const [backup, unavailable] = backupCopy[locale];
  const labels = {
    email: "Email",
    sms: emailEnabled ? "SMS · " + backup : "SMS",
    firebase: "Firebase SMS · " + backup,
    whatsapp: emailEnabled ? "WhatsApp · " + backup : "WhatsApp",
  };
  const channels: Channel[] = [];
  if (emailEnabled) channels.push("email");
  if (dial && options?.includes(dial)) channels.push("sms");
  if (dial && whatsapp.includes(dial)) channels.push("whatsapp");
  if (dial && firebase?.prefixes.includes(dial)) channels.push("firebase");
  // A fallback is never implicit, even when Firebase is the only option.
  const preferred = choice ?? (emailEnabled ? "email" : "sms");
  const channel = channels.includes(preferred) ? preferred : null;
  const useEmail = channel === "email";
  const offline = options?.length === 0 && !whatsapp.length && !firebase;
  const available = channels.length > 0;
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
    void fetchWithTimeout(apiUrl("/auth/otp-options"), { cache: "no-store", signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (controller.signal.aborted) return;
        setFirebase(Array.isArray(data?.firebase?.prefixes) && data.firebase.apiKey && data.firebase.projectId && data.firebase.appId ? data.firebase : null);
        setEmailEnabled(data?.email === true);
        setSmsTrial(data?.sms_trial === true);
        setWhatsapp(Array.isArray(data?.whatsapp) ? data.whatsapp : []);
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
  const cooldownKey = useEmail ? `email:${phone}` : phone;
  const waiting = cooldownKey === cooldown.phone && resendIn > 0;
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
    setCooldown({ phone: cooldownKey, until: Date.now() + seconds * 1000 });
    setResendIn(seconds);
  }

  async function requestOtp() {
    // Do not race a verification in flight: a resend mid-verify can swap the
    // code under the pending request and clear the OTP field.
    if (sendingRef.current || verifyingRef.current || waiting || !available || !channel) return;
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
      if (channel === "firebase" && firebase && captcha.current) {
        const { sendFirebase } = await import("@/lib/firebase-phone");
        if (controller.signal.aborted) return;
        confirm.current = await sendFirebase(firebase, phone, locale, captcha.current, controller.signal);
        if (controller.signal.aborted) return;
        setSentPhone(phone);
        setOtp("");
        delaySend(RESEND_COOLDOWN_SECONDS);
        return;
      }
      const response = await fetchWithTimeout(apiUrl(useEmail ? "/auth/email/login/request" : "/auth/request-otp"), {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(useEmail ? { phone, email: email.trim() } : channel === "sms" ? { phone } : { phone, channel }),
      });

      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;

      if (!response.ok) {
        if (channel === "sms" && response.status === 503 && data?.detail === "SMS_TRIAL_RESTRICTED") {
          setSmsTrial(true);
          setError("verify.smsUnavailable");
          return;
        }
        if (response.status === 429 || response.status === 503) {
          const retry = Number(response.headers.get("Retry-After"));
          delaySend(Number.isSafeInteger(retry) && retry > 0 ? retry : RESEND_COOLDOWN_SECONDS);
        }
        setError(useEmail ? apiErrorMessage(response.status, "verify.errorVerify") : response.status === 503 || response.status === 422 ? "verify.smsUnavailable" : apiErrorMessage(response.status, "verify.errorPhone"));
        return;
      }

      // Old servers created a code but never submitted an SMS. Fail closed.
      if (data?.delivery !== channel && !(channel === "sms" && data?.delivery === "debug" && typeof data.dev_code === "string" && /^[0-9]{6}$/.test(data.dev_code))) {
        setError(useEmail ? "verify.errorUnreachable" : "verify.smsUnavailable");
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
      if (channel === "firebase" && err && typeof err === "object" && "code" in err && String(err.code).startsWith("auth/")) {
        setError(err.code === "auth/too-many-requests" ? "login.errorRateLimited" : err.code === "auth/invalid-verification-code" || err.code === "auth/code-expired" ? "verify.errorVerify" : "verify.errorUnreachable");
        return;
      }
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
      const useFirebase = channel === "firebase";
      const payload = useEmail ? { phone, email: email.trim(), code: otp } : useFirebase ? { phone, id_token: await confirm.current?.(otp) } : { phone, code: otp };
      const response = await fetchWithTimeout(apiUrl(useEmail ? "/auth/email/login/verify" : useFirebase ? "/auth/firebase" : "/auth/verify-otp"), {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
        const destination = await familyDestination(phone, next);
        if (!controller.signal.aborted) router.replace(destination);
      } else {
        const code = searchParams.get("department");
        const destination = code && Object.hasOwn(DEPARTMENT_KEYS, code)
          ? `/register?department=${code}`
          : await patientLandingRoute(phone);
        if (!controller.signal.aborted) router.replace(destination);
      }
    } catch (err) {
      if (channel === "firebase" && err && typeof err === "object" && "code" in err && String(err.code).startsWith("auth/")) {
        setError(err.code === "auth/too-many-requests" ? "login.errorRateLimited" : err.code === "auth/invalid-verification-code" || err.code === "auth/code-expired" ? "verify.errorVerify" : "verify.errorUnreachable");
        return;
      }
      const mapped = classifyFailure(err, "verify.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  }

  const busy = sending || verifying;
  const errorLine = error && <FieldError>{error === "verify.smsUnavailable" && channel === "whatsapp" ? copy[6] : t(error === "verify.errorEnterOtp" ? "verify.otpPlaceholder" : error)}</FieldError>;
  return (
    <PhoneShell title={useEmail && !otpSent ? emailCopy.title : t(otpSent ? "verify.otpLabel" : "verify.title")}>
      {!otpSent ? (
        <form aria-busy={sending} onSubmit={event => { event.preventDefault(); void requestOtp(); }}>
          <PhoneField country={country} showInput={available}
            setCountry={value => { setChoice(null); setCountry(value); }} inputRef={phoneInputRef}
            value={draft} disabled={sending} invalid={error === "verify.errorPhone"}
            onChange={value => {
              setDraft(value);
              setError("");
              setNetFailure(null);
            }} />
          {available ? (
            <>
              {(channels.length > 1 || channel !== "sms") && <fieldset className="mt-4" disabled={sending}>
                <legend className="text-sm font-semibold">{copy[0]}</legend>
                <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">{channels.map(c => (
                  <label key={c} className="flex min-h-11 grow cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-2 text-sm font-semibold has-checked:border-info has-checked:bg-info-surface has-checked:text-info has-focus-visible:outline-2 has-focus-visible:outline-focus">
                    <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => { setChoice(c); setError(""); setNetFailure(null); }} />{labels[c]}
                  </label>
                ))}</div>
              </fieldset>}
              {useEmail && <label className="mt-4 block text-sm font-semibold">
                {emailCopy.label}
                <input type="email" name="email" autoComplete="email" required disabled={sending} value={email}
                  className="focus-ring mt-2 w-full rounded-xl border border-border-strong px-3 py-3 text-base"
                  onChange={event => { setEmail(event.target.value); setError(""); setNetFailure(null); }} />
              </label>}
              {smsTrial && channel === "sms" && <p role="status" className="mt-2 text-sm font-semibold">{trialCopy[locale]}</p>}
              <div className="mb-4 mt-2 text-sm text-ink-muted">{errorLine || (useEmail ? emailCopy.hint : !channel ? unavailable : channel === "firebase" ? copy[1] : t("verify.sendHint"))}</div>
              <button type="submit" disabled={sending || waiting || !channel} className={primaryAction}>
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
            {useEmail ? <>
              <p className="break-all font-semibold text-ink">{email.trim()}</p>
              <p>{emailCopy.check}</p>
              <p className="mt-2">{emailCopy.hint}</p>
            </> : <>
            <p className="font-semibold text-ink">{t("verify.sentTo", { phone: displayPhone(sentPhone, true) })}</p>
            {channel && channel !== "sms" && <p className="font-semibold text-info">{labels[channel]}</p>}
            <p>{devCode ? t("verify.devOtp", { code: devCode }) : t("verify.checkMessages")}</p>
            </>}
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
            setChoice(null);
            confirm.current = null;
            setSentPhone("");
            setOtp("");
            setDevCode("");
            setError("");
            setNetFailure(null);
          }} className="focus-ring min-h-11 w-full rounded-xl border border-border text-sm font-semibold hover:bg-canvas">
            {useEmail ? emailCopy.change : t("verify.changeNumber")}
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
      <div ref={captcha} />
      <ReceptionLink />
    </PhoneShell>
  );
}

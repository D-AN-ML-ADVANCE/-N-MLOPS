"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import {
  classifyFailure,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import { DEPARTMENT_KEYS, useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import { patientLandingRoute, setPatientSession } from "@/lib/auth";

const RESEND_COOLDOWN_SECONDS = 30;

// Map a backend status code to an existing translation key. The server's English
// `detail` string must never reach the UI (it is untranslated and can echo
// internals), so every non-ok response is mapped by status instead.
function apiErrorMessage(
  status: number,
  translate: (key: TranslationKey) => string,
  invalidKey: TranslationKey
): string {
  if (status === 429) return translate("login.errorRateLimited");
  if (status === 400 || status === 422) return translate(invalidKey);
  return translate("verify.errorUnreachable");
}

export default function VerifyPage() {
  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f6f9fc] px-6 py-10">
        <Suspense fallback={<div className="min-h-screen bg-[#f6f9fc] px-6 py-10" />}>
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
  const [phone, setPhone] = useState(() => {
    const preset = searchParams.get("phone") ?? "";
    return /^[0-9]{10}$/.test(preset) ? preset : "";
  });
  const originalPhone = useRef(phone);
  useEffect(() => {
    const pending = sessionStorage.getItem("pendingVerifyPhone");
    sessionStorage.removeItem("pendingVerifyPhone");
    if (pending && /^[0-9]{10}$/.test(pending) && !searchParams.has("phone")) {
      originalPhone.current = pending;
      setPhone((current) => current || pending);
    }
  }, [searchParams]);
  const retrySend = useRef(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const [netFailure, setNetFailure] = useState<FailureState | null>(null);
  const [message, setMessage] = useState("");
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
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
      if (otpSent) otpInputRef.current?.focus();
      else phoneInputRef.current?.focus();
    }
    prevErrorRef.current = error;
  }, [error, otpSent]);

  useEffect(() => {
    if (resendIn <= 0) return;

    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function requestOtp() {
    // Do not race a verification in flight: a resend mid-verify can swap the
    // code under the pending request and clear the OTP field.
    if (sendingRef.current || verifyingRef.current) return;
    setError("");
    setNetFailure(null);
    setMessage("");

    if (!/^[0-9]{10}$/.test(phone)) {
      setError(t("verify.errorPhone"));
      return;
    }

    retrySend.current = true;
    sendingRef.current = true;
    setSending(true);

    try {
      const response = await fetchWithTimeout(apiUrl("/auth/request-otp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(apiErrorMessage(response.status, t, "verify.errorPhone"));
        return;
      }

      setOtpSent(true);
      setOtp("");
      setDevCode(typeof data?.dev_code === "string" ? data.dev_code : "");
      setMessage(t("verify.sentNotice"));
      setResendIn(RESEND_COOLDOWN_SECONDS);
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
    setMessage("");

    if (!otp) {
      setError(t("verify.errorEnterOtp"));
      return;
    }

    // Backend pattern is ^[0-9]{6}$ (422 otherwise). Reject short codes here
    // instead of burning a verify attempt / rate-limit slot on a typo.
    if (!/^[0-9]{6}$/.test(otp)) {
      setError(t("verify.errorEnterOtp"));
      return;
    }

    retrySend.current = false;
    verifyingRef.current = true;
    setVerifying(true);

    try {
      const response = await fetchWithTimeout(apiUrl("/auth/verify-otp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otp }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(apiErrorMessage(response.status, t, "verify.errorVerify"));
        return;
      }

      sessionStorage.setItem("verifiedPhone", phone);
      sessionStorage.setItem("phoneVerified", "true");
      setPatientSession(phone, data.patient_token);

      // `?next=` (from Check Token) opens that token; otherwise an existing
      // visit reopens and a first-time patient continues to registration.
      const next = searchParams.get("next");
      if (next && (!originalPhone.current || originalPhone.current === phone) && /^\/queue\/\d+$/.test(next)) {
        router.replace(next);
      } else {
        const route = await patientLandingRoute(phone);
        const code = searchParams.get("department");
        router.replace(route === "/register" && code && Object.hasOwn(DEPARTMENT_KEYS, code)
          ? `/register?department=${code}`
          : route);
      }
    } catch (err) {
      const mapped = classifyFailure(err, "verify.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[85vh] max-w-md items-center justify-center">
        <div className="w-full">
          <div className="mb-8 text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
              QUEUELESS
            </p>

            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950">
              {t("verify.title")}
            </h1>

            <p className="mt-3 text-sm font-medium leading-6 text-ink-muted">
              {t("verify.subtitle")}
            </p>

            <div className="mt-4 flex justify-center">
              <LanguageSwitcher />
            </div>
          </div>

          <div className="rounded-[28px] border border-border bg-surface p-6 shadow-xl shadow-slate-200/50 sm:p-8">
            {!otpSent && (
              <form
                aria-busy={sending}
                onSubmit={(e) => {
                  e.preventDefault();
                  void requestOtp();
                }}
              >
                <label
                  htmlFor="phone"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  {t("verify.mobileLabel")}
                </label>

                <div className="flex overflow-hidden rounded-xl border border-border bg-surface focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                  <span className="flex items-center border-r border-border px-3 text-sm font-bold text-slate-700">
                    +91
                  </span>

                  <input
                    ref={phoneInputRef}
                    id="phone"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    readOnly={sending}
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    onKeyDown={(e) => {
                      // Belt-and-suspenders: some browsers/embedded views skip
                      // implicit form submission on Enter.
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                    maxLength={10}
                    placeholder="9876543210"
                    className="w-full bg-transparent px-4 py-3 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none"
                  />
                </div>

                <p className="mt-2 text-xs font-medium text-ink-muted">
                  {t("verify.sendHint")}
                </p>

                <button
                  type="submit"
                  disabled={sending}
                  aria-live="polite"
                  className="mt-6 w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sending ? t("verify.sending") : t("verify.sendOtp")}
                </button>
              </form>
            )}

            {otpSent && (
              <form
                aria-busy={verifying}
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleVerifyOtp();
                }}
              >
                <div className="mb-6 rounded-xl bg-blue-50 p-4">
                  <p className="text-sm font-semibold text-blue-700">
                    {t("verify.sentTo", { phone })}
                  </p>

                  {devCode ? (
                    <p className="mt-1 text-xs font-bold text-blue-800" aria-live="polite">
                      {t("verify.devOtp", { code: devCode })}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-blue-700">
                      {t("verify.checkMessages")}
                    </p>
                  )}
                </div>

                <label
                  htmlFor="otp"
                  className="mb-2 block text-sm font-bold text-ink"
                >
                  {t("verify.otpLabel")}
                </label>

                <input
                  ref={otpInputRef}
                  id="otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  readOnly={sending || verifying}
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  maxLength={6}
                  placeholder={t("verify.otpPlaceholder")}
                  className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-center text-lg font-bold tracking-[0.4em] text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />

                <button
                  type="submit"
                  disabled={sending || verifying}
                  aria-live="polite"
                  className="mt-6 w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {verifying ? t("verify.verifying") : t("verify.verify")}
                </button>

                <button
                  type="button"
                  onClick={requestOtp}
                  disabled={sending || verifying || resendIn > 0}
                  aria-live="off"
                  className="mt-3 w-full rounded-xl px-6 py-2.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:text-ink-subtle disabled:hover:bg-transparent"
                >
                  {resendIn > 0
                    ? t("verify.resendIn", { seconds: resendIn })
                    : t("verify.resend")}
                </button>

                {/* Announced once when the countdown reaches zero, never per tick. */}
                <span role="status" className="sr-only">
                  {resendIn === 0 ? t("verify.resend") : ""}
                </span>

                <button
                  type="button"
                  disabled={sending || verifying}
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setDevCode("");
                    setMessage("");
                    setError("");
                    setNetFailure(null);
                    setResendIn(0);
                  }}
                  className="mt-1 w-full rounded-xl px-6 py-3 text-sm font-semibold text-ink-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("verify.changeNumber")}
                </button>
              </form>
            )}

            {error && (
              <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                <p className="min-w-0 break-words text-sm font-medium text-rose-700">{error}</p>
              </div>
            )}

            {netFailure && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left"
              >
                <p className="text-sm font-semibold text-rose-700">
                  {failureText(netFailure, t).title}
                </p>
                <p className="mt-1 text-xs font-medium text-rose-700">
                  {failureText(netFailure, t).body}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNetFailure(null);
                      if (!retrySend.current) void handleVerifyOtp();
                      else void requestOtp();
                    }}
                    disabled={sending || verifying}
                    className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t("common.retry")}
                  </button>
                  <Link
                    href="/check-token"
                    className="inline-flex min-h-11 items-center rounded-lg border border-rose-300 bg-surface px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("nav.checkToken")}
                  </Link>
                </div>
              </div>
            )}

            {message && !error && (
              <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <p className="min-w-0 break-words text-sm font-medium text-success">{message}</p>
              </div>
            )}
          </div>

          <p className="mt-5 text-center text-xs font-medium text-ink-subtle">
            {t("verify.security")}
          </p>
        </div>
      </div>
  );
}

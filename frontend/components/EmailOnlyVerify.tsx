"use client";

import { useEffect, useRef, useState } from "react";
import { FieldError, PhoneShell, ReceptionLink, primaryAction } from "@/components/PhoneField";
import { apiUrl } from "@/lib/api";
import { isValidPatientSession, setPatientSession } from "@/lib/auth";
import { useI18n, type TranslationKey } from "@/lib/i18n";

import { useChallenge } from '@/lib/useChallenge';

const accessHelp = {
  vi: ['Không cần mật khẩu. Nếu mất mã, hãy yêu cầu mã mới bằng email đã dùng khi lấy vé.', 'Mã còn hiệu lực', 'Mã hết hạn. Vui lòng gửi lại.'],
  en: ['No password needed. Request a new code with the email used for your ticket.', 'Code valid for', 'Code expired. Request another.'],
  fr: ['Sans mot de passe. Demandez un code avec l’adresse du ticket.', 'Code valide pendant', 'Code expiré. Renvoyez le code.'],
  es: ['Sin contraseña. Pide un código con el correo del turno.', 'Código válido por', 'Código caducado. Solicita otro.'],
  hi: ['पासवर्ड नहीं चाहिए। टिकट वाले ईमेल पर नया कोड माँगें।', 'कोड की अवधि', 'कोड समाप्त। नया कोड माँगें।'],
  zh: ['无需密码。请用取号时的邮箱重新获取验证码。', '验证码剩余时间', '验证码已过期，请重新发送。'],
};

export const RESEND_COOLDOWN_SECONDS = 30;

// Map a backend status code to an existing translation key. The server's English
// `detail` string must never reach the UI (it is untranslated and can echo
// internals), so every non-ok response is mapped by status instead.
export function apiErrorMessage(
  status: number,
  invalidKey: TranslationKey
): TranslationKey {
  if (status === 429) return "login.errorRateLimited";
  if (status === 400 || status === 422) return invalidKey;
  return "verify.errorUnreachable";
}

const emailOnlyCopy = {
  zh: ["使用邮箱登录", "首次就诊也可通过邮箱获取验证码。", "请在收件箱和垃圾邮件中查找六位验证码。", "更换邮箱", "验证码发送失败，请检查邮箱地址后重试。"],
  vi: ["Đăng nhập bằng email", "Dùng email của bạn để nhận mã, kể cả lần đầu đăng ký khám.", "Kiểm tra hộp thư đến và thư rác để tìm mã 6 chữ số.", "Đổi email", "Không gửi được mã. Kiểm tra email và thử lại."],
  en: ["Sign in by email", "Use your email to receive a code, even for your first visit.", "Check your inbox and spam folder for the six-digit code.", "Change email", "Couldn't send a code. Check your email address and try again."],
  es: ["Iniciar sesión por correo", "Recibe un código por correo, incluso en tu primera visita.", "Busca el código de seis dígitos en tu bandeja de entrada o correo no deseado.", "Cambiar correo", "No se pudo enviar el código. Revisa la dirección e inténtalo de nuevo."],
  fr: ["Connexion par e-mail", "Recevez un code par e-mail, même pour votre première visite.", "Cherchez le code à six chiffres dans votre boîte de réception ou vos spams.", "Changer d’adresse", "Envoi impossible. Vérifiez votre adresse et réessayez."],
  hi: ["ईमेल से साइन इन करें", "पहली बार भी अपने ईमेल पर कोड पाएँ।", "छह अंकों के कोड के लिए इनबॉक्स और स्पैम फ़ोल्डर देखें।", "ईमेल बदलें", "कोड नहीं भेजा जा सका। ईमेल पता जाँचें और फिर कोशिश करें।"],
};

const deliveryUnavailable = {
  vi: "Dịch vụ email chưa gửi được mã đến địa chỉ này. Vui lòng thử lại sau.",
  en: "The email service couldn't send a code to this address. Please try again later.",
  zh: "邮件服务暂时无法向此地址发送验证码，请稍后再试。",
  es: "El servicio de correo no pudo enviar el código a esta dirección. Inténtalo más tarde.",
  fr: "Le service de messagerie n’a pas pu envoyer de code à cette adresse. Réessayez plus tard.",
  hi: "ईमेल सेवा इस पते पर कोड नहीं भेज सकी। कृपया बाद में पुनः प्रयास करें।",
};

export default function EmailOnlyVerify({ onVerified, embedded = false }: {
  onVerified(phone: string, signal: AbortSignal): void | Promise<void>;
  embedded?: boolean;
}) {
  const { locale, t } = useI18n();
  const [title, hint, check, change, sendError] = emailOnlyCopy[locale];
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"request" | "verify" | null>(null);
  const [error, setError] = useState<TranslationKey | "send" | "delivery" | null>(null);
  const timer = useChallenge();
  const seconds = timer.wait;
  const expired = sent && !timer.expires;
  const [help, valid, expiry] = accessHelp[locale];
  const active = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => { if (expired) setCode(""); }, [expired]);

  async function submit(action: "request" | "verify") {
    const request = action === "request";
    if (active.current || (request ? seconds : Date.now() >= timer.expiry)) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(action);
    setError(null);
    try {
      const response = await fetch(apiUrl(`/auth/email/login/${action}`), {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(75000)]),
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), ...(request ? {} : { code }) }),
      });
      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok) {
        // Retry-After limits requests; it does not mean a code was sent.
        if (request && response.status === 503) setError("delivery");
        else if (request && response.status !== 429) setError("send");
        else setError(apiErrorMessage(response.status, "verify.errorVerify"));
        return;
      }
      if (request) {
        if (data?.delivery !== "email" || !Number.isSafeInteger(data.expires_in_seconds) || data.expires_in_seconds <= 0) {
          setError("send");
          return;
        }
        setEmail(email.trim());
        setSent(true);
        setCode("");
        timer.start(data);
        input.current?.focus();
        return;
      }
      if (data?.verified !== true || !isValidPatientSession({ phone: data.phone, token: data.patient_token })) {
        setError("verify.errorUnreachable");
        return;
      }
      setPatientSession(data.phone, data.patient_token);
      await onVerified(data.phone, controller.signal);
    } catch {
      if (!controller.signal.aborted) setError("verify.errorUnreachable");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  const resend = seconds ? t("verify.resendIn", { seconds }) : t(busy === "request" ? "verify.sending" : sent ? "verify.resend" : "verify.sendOtp");
  const field = "focus-ring mt-2 w-full rounded-xl border border-border-strong px-3 py-3";
  const form = (
    <form onSubmit={event => { event.preventDefault(); void submit(sent ? "verify" : "request"); }}>
      {sent ? <>
        <p role="status" className="mb-3 text-sm text-ink-muted"><strong className="block break-all text-ink">{email}</strong>{check}</p>
        <p role={expired ? 'alert' : 'timer'} className="mb-2 text-sm tabular-nums">{expired ? expiry : valid + ' ' + Math.floor(timer.expires / 60) + ':' + String(timer.expires % 60).padStart(2, '0')}</p>
        <label className="block font-semibold">{t("verify.otpPlaceholder")}
          <input key="code" disabled={expired} autoFocus ref={input} required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" readOnly={!!busy} value={code}
            onChange={e => { setCode(e.target.value.replace(/[\s-]/g, "")); setError(null); }} className={field + " text-center text-xl tracking-[0.4em]"} />
        </label>
      </> : <label className="block font-semibold">Email
        <input key="email" autoFocus required name="email" type="email" autoComplete="email" readOnly={!!busy} value={email}
          onChange={e => { setEmail(e.target.value); setError(null); }} className={field} />
        <span className="mt-2 block text-sm font-normal text-ink-muted">{hint} {help}</span>
      </label>}
      {error && <FieldError>{error === "send" ? sendError : error === "delivery" ? deliveryUnavailable[locale] : t(error)}</FieldError>}
      <button type="submit" disabled={!!busy || expired || (!sent && seconds > 0)} className={primaryAction + " mt-4"}>
        {sent ? t(busy === "verify" ? "verify.verifying" : "verify.verify") : resend}
      </button>
      {sent && <>
        <button type="button" disabled={!!busy || seconds > 0} onClick={() => void submit("request")} className="focus-ring min-h-11 w-full font-bold text-info disabled:text-ink-muted">{resend}</button>
        <button type="button" disabled={!!busy} onClick={() => { setSent(false); setError(null); setCode(""); timer.clear(); }} className="focus-ring min-h-11 w-full rounded-xl border border-border font-semibold">{change}</button>
      </>}
    </form>
  );
  if (embedded) return form;
  return <PhoneShell title={sent ? t("verify.otpLabel") : title}>
    {form}
    <ReceptionLink />
  </PhoneShell>;
}

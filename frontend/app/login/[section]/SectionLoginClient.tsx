"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { apiUrl } from "@/lib/api";
import {
  classifyFailure,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import AccessHelp from "@/components/AccessHelp";
import { Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound, Hospital, Stethoscope, KeyRound } from "lucide-react";
import { patientEmailOnly, useI18n } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import {
  LOGIN_ROUTES,
  ROLE_ROUTES,
  signOutPatientSession,
  patientLandingRoute,
  setPortalSession,
  useHydrated,
  usePatientSession,
  usePortalSession,
  type PortalRole,
} from "@/lib/auth";

const PORTAL_SECTIONS = ["admin", "hospital", "staff"] as const;

type SectionKey = "admin" | "hospital" | "staff" | "patient";

const TITLE_KEYS = {
  admin: "login.adminTitle",
  hospital: "login.hospitalTitle",
  staff: "login.staffTitle",
  patient: "login.patientTitle",
} as const;

const SUBTITLE_KEYS = {
  admin: "login.adminSubtitle",
  hospital: "login.hospitalSubtitle",
  staff: "login.staffSubtitle",
  patient: "login.patientSubtitle",
} as const;

const SECTION_NAV_KEYS = {
  admin: "nav.admin",
  hospital: "nav.hospital",
  staff: "nav.staff",
  patient: "nav.signIn",
} as const;

const SECTION_LOGIN_ROUTES = {
  admin: "/login/admin",
  hospital: "/login/hospital",
  staff: "/login/staff",
  patient: "/login/patient",
} as const;

import type { PhoneConfig } from "@/lib/firebase-phone";

const emailHint = {
  vi: "Email công việc đã đăng ký (không bắt buộc). Mã MFA lấy từ ứng dụng xác thực, không gửi qua email.",
  en: "Registered work email (optional). Use your authenticator app for MFA, not your inbox.",
  es: "Correo laboral registrado (opcional). Usa la aplicación de autenticación, no el correo.",
  fr: "E-mail professionnel enregistré (facultatif). Le code provient de l’application d’authentification.",
  hi: "पंजीकृत कार्य ईमेल (वैकल्पिक)। कोड ईमेल से नहीं, ऑथेंटिकेटर ऐप से लें।",
  zh: "已登记的工作邮箱（选填）。请从身份验证器应用获取验证码，而非邮件。",
};

type Challenge = { challenge_id: string; method: "totp" | "sms"; firebase?: PhoneConfig };
const registeredPhone = {
  vi: "Nhập số đã đăng ký với bệnh viện, gồm mã quốc gia. Số này không thay đổi hồ sơ. Firebase sẽ gửi SMS.",
  en: "Enter your registered number including country code. This does not change your profile. Firebase will send an SMS.",
  hi: "देश कोड सहित पंजीकृत नंबर डालें। प्रोफ़ाइल नहीं बदलेगी। Firebase SMS भेजेगा।",
  es: "Introduce tu número registrado con prefijo internacional. Tu perfil no cambiará. Firebase enviará un SMS.",
  fr: "Saisissez le numéro enregistré avec indicatif international. Votre profil ne changera pas. Firebase enverra un SMS.",
  zh: "请输入已登记的手机号（含国际区号）。此操作不会更改资料。Firebase 将发送短信。",
};

const factorNotice = {
  "en": "After your employee code and PIN, enter the verification code for your account.",
  "vi": "Sau khi nhập mã nhân viên và PIN, hãy nhập mã xác thực của tài khoản.",
  "es": "Después del código de empleado y el PIN, introduce el código de verificación de tu cuenta.",
  "fr": "Après votre identifiant et votre PIN, saisissez le code de vérification de votre compte.",
  "zh": "输入员工编号和 PIN 后，请输入账户验证码。",
  "hi": "कर्मचारी कोड और PIN के बाद खाते का सत्यापन कोड दर्ज करें।"
};

const MFA = {
  en: {
    totp: "Enter the current code from your authenticator app within 5 minutes.",
    sms: "Enter the code sent by SMS within 5 minutes.",
    back: "Back to sign in",
    invalid: "Incorrect or expired code. Try again or sign in again.",
    unavailable: "Verification is unavailable. Try later or contact your administrator.",
  },
  vi: {
    totp: "Trong vòng 5 phút, nhập mã hiện tại từ ứng dụng xác thực.",
    sms: "Nhập mã nhận qua SMS trong vòng 5 phút.",
    back: "Quay lại đăng nhập",
    invalid: "Mã sai hoặc hết hạn. Hãy thử lại hoặc đăng nhập lại.",
    unavailable: "Không thể xác thực. Hãy thử lại sau hoặc liên hệ quản trị viên.",
  },
  hi: {
    totp: "5 मिनट के भीतर अपने ऑथेंटिकेटर ऐप का मौजूदा कोड दर्ज करें।",
    sms: "SMS से मिला कोड 5 मिनट के भीतर दर्ज करें।",
    back: "लॉगिन पर वापस जाएँ",
    invalid: "कोड गलत है या उसकी अवधि समाप्त हो गई है। फिर से कोशिश करें या दोबारा लॉगिन करें।",
    unavailable: "सत्यापन उपलब्ध नहीं है। बाद में कोशिश करें या व्यवस्थापक से संपर्क करें।",
  },
  fr: {
    totp: "Saisissez le code actuel de votre application d’authentification dans les 5 minutes.",
    sms: "Saisissez le code reçu par SMS dans les 5 minutes.",
    back: "Retour à la connexion",
    invalid: "Code incorrect ou expiré. Réessayez ou reconnectez-vous.",
    unavailable: "Vérification indisponible. Réessayez plus tard ou contactez votre administrateur.",
  },
  es: {
    totp: "Introduce el código actual de tu aplicación de autenticación en los próximos 5 minutos.",
    sms: "Introduce el código recibido por SMS en los próximos 5 minutos.",
    back: "Volver al inicio de sesión",
    invalid: "Código incorrecto o caducado. Inténtalo de nuevo o vuelve a iniciar sesión.",
    unavailable: "Verificación no disponible. Inténtalo más tarde o contacta con tu administrador.",
  },
  zh: {
    totp: "请在 5 分钟内输入身份验证器应用中的当前验证码。",
    sms: "请在 5 分钟内输入短信验证码。",
    back: "返回登录",
    invalid: "验证码错误或已过期。请重试或重新登录。",
    unavailable: "暂时无法验证。请稍后重试或联系管理员。",
  },
};

export default function SectionLoginClient() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ section?: string }>();
  const { t, locale } = useI18n();
  const mfa = MFA[locale];

  const rawSection = params?.section ?? "";
  const isPortal = (PORTAL_SECTIONS as readonly string[]).includes(rawSection);
  const isValid = isPortal || rawSection === "patient";
  const section = (isValid ? rawSection : "patient") as SectionKey;

  const session = usePortalSession();
  const patientSession = usePatientSession();
  const hydrated = useHydrated();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [visible, show] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const otpInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const captcha = useRef<HTMLDivElement>(null);
  const confirmation = useRef<((code: string) => Promise<string>) | null>(null);
  const [smsSent, setSmsSent] = useState(false);
  const needsPhone = !!challenge?.firebase && !smsSent;
  // Also guards against two submissions before busy renders.
  const pending = useRef<AbortController | null>(null);
  const [error, setError] = useState("");
  const [netFailure, setNetFailure] = useState<FailureState | null>(null);
  const [mismatchRole, setMismatchRole] = useState<PortalRole | null>(null);

  function resetLogin() {
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setChallenge(null);
    confirmation.current = null;
    setSmsSent(false);
    show(false);
    setPin("");
    setError("");
    setNetFailure(null);
    setMismatchRole(null);
  }

  useEffect(() => {
    resetLogin();
    return () => pending.current?.abort();
  }, [section]);

  useEffect(() => {
    if (!isValid) {
      router.replace("/");
      return;
    }
    // Wait for the stored session before bouncing a signed-in employee away.
    if (hydrated && session && isPortal && session.role === section) {
      router.replace(ROLE_ROUTES[session.role]);
    }
  }, [hydrated, isValid, isPortal, section, session, router]);

  async function continueAsPatient() {
    if (!patientSession) return;
    setBusy(true);
    try {
      router.push(await patientLandingRoute(patientSession.phone));
    } finally {
      setBusy(false);
    }
  }

  function signOutPatient() {
    signOutPatientSession();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    setError("");
    setNetFailure(null);
    setMismatchRole(null);

    const trimmedCode = code.trim();
    const otp = otpInput.current?.value ?? "";
    if (needsPhone) {
      if (!/^\+[1-9]\d{7,14}$/.test(phoneInput.current?.value.trim() ?? "")) {
        setError(registeredPhone[locale]);
        return;
      }
    } else if (challenge) {
      if (!/^\d{6}$/.test(otp)) {
        setError(t("verify.otpPlaceholder"));
        return;
      }
      if (otpInput.current) otpInput.current.value = "";
    } else if (trimmedCode.length < 4 || trimmedCode.length > 40 || pin.length < 4) {
      setError(t("login.errorInvalid"));
      return;
    }

    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    try {
      if (needsPhone && challenge?.firebase && captcha.current && phoneInput.current) {
        const phone = phoneInput.current.value.trim();
        const { sendFirebase } = await import("@/lib/firebase-phone");
        if (request.signal.aborted) return;
        if (!challenge.firebase.prefixes.some(prefix => phone.startsWith(prefix))) {
          setError(mfa.unavailable);
          return;
        }
        const confirm = await sendFirebase(challenge.firebase, phone, locale, captcha.current, request.signal);
        if (request.signal.aborted) return;
        confirmation.current = confirm;
        setSmsSent(true);
        return;
      }
      const proof = challenge?.firebase ? { id_token: await confirmation.current?.(otp) } : { otp };
      if (request.signal.aborted) return;
      const endpoint = challenge ? "/auth/staff-verify" : "/auth/staff-login";
      const response = await fetch(apiUrl(endpoint), {
        method: "POST",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(challenge ? 20000 : 75000)]),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(challenge
          ? { challenge_id: challenge.challenge_id, ...proof, portal: section }
          : { employee_code: trimmedCode, pin, portal: section, email: email.trim() || undefined }),
      });

      const data = await response.json().catch(() => null);
      if (request.signal.aborted) return;

      if (response.status === 202) {
        setPin("");
        show(false);
        if (!challenge && typeof data?.challenge_id === "string" && data.challenge_id.trim() &&
            (data.method === "totp" || data.method === "sms")) {
          setChallenge({ challenge_id: data.challenge_id, method: data.method, firebase: data.firebase });
        } else {
          setError(mfa.unavailable);
        }
        return;
      }
      if (response.status === 503) {
        setError(mfa.unavailable);
        return;
      }
      if (challenge && response.status === 401) {
        setError(mfa.invalid);
        return;
      }
      if (response.status === 429) {
        setError(t("login.errorRateLimited"));
        return;
      }

      if (response.status===403 && PORTAL_SECTIONS.some(r=>r===data?.role) && data.role!==section) {
        setPin("");show(false);setMismatchRole(data.role);return;
      }
      if (!response.ok) {
        setError(t("login.errorInvalid"));
        return;
      }

      if (!challenge && process.env.NEXT_PUBLIC_REQUIRE_STAFF_MFA === "true") {
        setPin("");
        show(false);
        setError(mfa.unavailable);
        return;
      }
      const role = data?.role as PortalRole;
      const validRoles: readonly string[] = PORTAL_SECTIONS;
      if (!validRoles.includes(role) || typeof data?.access_token !== "string" || !data.access_token) {
        setError(t("login.errorInvalid"));
        return;
      }

      if (role !== section) {
        setMismatchRole(role);
        return;
      }

      setPortalSession({
        role,
        name: typeof data?.name === "string" ? data.name : "",
        token: data.access_token,
      });
      router.replace(ROLE_ROUTES[role]);
    } catch (err) {
      if (request.signal.aborted) return;
      if (challenge?.firebase) {
        setError(needsPhone ? mfa.unavailable : mfa.invalid);
        return;
      }
      const mapped = classifyFailure(err, "login.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  if (!isValid) {
    // Transient redirect state for an unknown section slug: no page landmark
    // or heading is rendered so the document never has two main landmarks.
    return (
      <div className="min-h-screen bg-background px-3 py-3 sm:px-6 sm:py-8">
        <p className="mx-auto max-w-md text-sm text-ink-subtle" role="status">{t("common.loading")}</p>
      </div>
    );
  }

  const PortalIcon = challenge ? KeyRound : { admin: ShieldCheck, hospital: Hospital, staff: Stethoscope, patient: UserRound }[section];
  return (
    <>
      <a
        href="#main"
        className="absolute left-4 top-4 z-50 -translate-y-24 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 shadow-lg transition motion-reduce:transition-none focus:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      >
        {t("a11y.skipToContent")}
      </a>
      <main id="main" className="access-shell min-h-screen bg-background px-3 py-3 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-md">
          <nav className="mb-3 flex items-center justify-between gap-2">
            <Link href="/" className="inline-flex min-h-11 items-center gap-2 py-1 text-sm font-semibold text-ink-muted transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              {t("common.backHome")}
            </Link>
            <span
              aria-current={pathname === SECTION_LOGIN_ROUTES[section] ? "page" : undefined}
              className="sr-only"
            >
              {t(SECTION_NAV_KEYS[section])}
            </span>
            <LanguageSwitcher />
          </nav>

          <div className="access-panel overflow-hidden rounded-3xl border border-border bg-surface">
            <div className="border-b border-border bg-surface p-4 sm:p-6">
              <div className="float-left mr-3 grid size-11 place-items-center rounded-2xl bg-info-surface text-info">
                <PortalIcon size={24} aria-hidden />
              </div>
              <p className="sr-only">
                {t("login.kicker")}
              </p>
              <h1 className="flex min-h-10 items-center text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-2xl">
                {t(TITLE_KEYS[section])}
              </h1>
              <p className="mt-3 clear-both text-sm leading-6 text-ink-muted">{needsPhone ? registeredPhone[locale] : challenge ? mfa[challenge.method] : t(SUBTITLE_KEYS[section])}</p>
              {isPortal && !challenge && <p className="mt-2 text-sm font-medium text-ink">{factorNotice[locale]}</p>}
            </div>

            {section === "patient" ? (
              <div className="p-4 sm:p-6">
                {patientSession && (
                  <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-900">
                    <p className="text-sm font-bold">
                      {t("login.patientSignedIn", patientEmailOnly ? undefined : { phone: "•••• " + patientSession.phone.slice(-4) }).replace("+91 ", "")}
                    </p>
                    <button
                      type="button"
                      onClick={continueAsPatient}
                      disabled={busy}
                      className="mt-3 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition motion-reduce:transition-none hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busy ? t("common.loading") : t("login.continueToken")}
                    </button>
                    <button
                      type="button"
                      onClick={signOutPatient}
                      className="mt-2 w-full rounded-xl border border-emerald-200 bg-surface px-4 py-2.5 text-xs font-bold text-success transition motion-reduce:transition-none hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      {t("login.signOut")}
                    </button>
                  </div>
                )}

                <p className="text-sm leading-6 text-ink-muted">{t("login.patientHint")}</p>

                <div className="mt-5 rounded-2xl border border-slate-100 bg-canvas/70 p-4">
                  <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
                    {t("login.patientHow")}
                  </p>
                  <ol className="mt-3 space-y-3">
                    {([
                      "login.patientStep1",
                      "login.patientStep2",
                      "login.patientStep3",
                    ] as const).map((key, index) => (
                      <li key={key} className="flex items-start gap-3 text-sm text-ink-muted">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                          {index + 1}
                        </span>
                        <span className="min-w-0">{t(key)}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <Link
                  href="/verify"
                  className="mt-6 block w-full rounded-xl bg-blue-600 px-6 py-3.5 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("login.patientCta")}
                </Link>
                <Link
                  href="/check-token"
                  className="mt-3 block w-full rounded-xl border border-border px-6 py-3.5 text-center text-sm font-bold text-slate-700 transition motion-reduce:transition-none hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("nav.checkToken")}
                </Link>
                <Link
                  href="/sections"
                  className="mt-3 block w-full px-6 py-2 text-center text-xs font-semibold text-ink-muted underline-offset-2 hover:text-blue-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {t("login.otherSections")}
                </Link>
              </div>
            ) : (
              <form id="section-login-form" onSubmit={handleSubmit} aria-busy={busy} className="space-y-4 p-4 sm:p-6">
                {needsPhone ? (
                  <div>
                    <label htmlFor="staff-phone" className="mb-2 block text-sm font-semibold text-ink">{t("check.phoneLabel")}</label>
                    <input ref={phoneInput} id="staff-phone" type="tel" autoComplete="tel" readOnly={busy} autoFocus
                      placeholder="+84…" maxLength={16} className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-ink" />
                    <div ref={captcha} />
                  </div>
                ) : challenge ? (
                  <div>
                    <label htmlFor="staff-otp" className="mb-2 block text-sm font-semibold text-ink">
                      {t("verify.otpLabel")}
                    </label>
                    <input
                      ref={otpInput}
                      id="staff-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder={t("verify.otpPlaceholder")}
                      onChange={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); }}
                      readOnly={busy}
                      autoFocus
                      className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-ink focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ) : (
                  <>
                    <AccessHelp />
                    <div>
                      <label htmlFor="staff-email" className="mb-2 block text-sm font-semibold text-ink">Email</label>
                      <input id="staff-email" name="email" type="email" autoComplete="email" maxLength={254}
                        value={email} onChange={e => { setEmail(e.target.value); setError(""); }} disabled={busy}
                        aria-describedby="staff-email-help" className="focus-ring w-full rounded-xl border border-border bg-surface px-4 py-3 text-ink" />
                      <p id="staff-email-help" className="mt-1 text-xs leading-5 text-ink-muted">{emailHint[locale]}</p>
                    </div>
                    <div>
                      <label htmlFor="employee-code" className="mb-2 block text-sm font-semibold text-slate-700">
                        {t("login.employeeCode")}
                      </label>
                      <input
                        id="employee-code"
                        name="employee_code"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        placeholder={t("login.employeeCode")}
                        disabled={busy}
                        className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold uppercase tracking-wide text-ink outline-none transition motion-reduce:transition-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                        autoFocus
                      />
                    </div>

                    <div>
                      <label htmlFor="pin" className="mb-2 block text-sm font-semibold text-slate-700">
                        {t("login.pin")}
                      </label>
                      <div className="relative"><input
                        id="pin"
                        name="pin"
                        type={visible ? "text" : "password"}
                        inputMode="numeric"
                        autoComplete="current-password"
                        maxLength={8}
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                        placeholder={t("login.pinPlaceholder")}
                        disabled={busy}
                        className="w-full rounded-xl border border-border bg-surface pl-4 pr-12 py-3 text-base tracking-[0.25em] text-ink outline-none transition motion-reduce:transition-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                      />
                        <button type="button" aria-label={t("login.pin")} aria-pressed={visible} onClick={()=>show(!visible)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-info">
                          {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {error && (
                  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                    {error}
                  </div>
                )}

                {netFailure && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left"
                  >
                    <p className="text-sm font-bold text-rose-700">
                      {failureText(netFailure, t).title}
                    </p>
                    <p className="mt-1 text-xs font-medium text-rose-700">
                      {failureText(netFailure, t).body}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNetFailure(null);
                        // Re-submit through the form so validation and the
                        // single-flight guard run exactly as on a fresh submit.
                        const form = document.getElementById(
                          "section-login-form"
                        ) as HTMLFormElement | null;
                        form?.requestSubmit();
                      }}
                      disabled={busy}
                      className="mt-3 min-h-11 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {t("common.retry")}
                    </button>
                  </div>
                )}

                {mismatchRole && (
                  <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-warning">
                    <p>
                      {t("login.roleMismatch", { role: t(`login.role.${mismatchRole}`) })}
                    </p>
                    <Link
                      href={LOGIN_ROUTES[mismatchRole]}
                      className="mt-2 inline-flex min-h-6 items-center font-bold text-blue-600 underline hover:text-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      {t("login.openSection", { section: t(`login.role.${mismatchRole}`) })}
                    </Link>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {needsPhone ? t("verify.sendOtp") : challenge
                    ? t(busy ? "verify.verifying" : "verify.verify")
                    : t(busy ? "login.signingIn" : "login.submit")}
                </button>
                {challenge && (
                  <button type="button" onClick={resetLogin} className="min-h-11 w-full text-sm font-semibold text-info hover:underline">
                    {mfa.back}
                  </button>
                )}
              </form>
            )}
          </div>

          <div className="mt-5 flex items-start justify-center gap-2 text-xs leading-5 text-ink-muted">
            <LockKeyhole aria-hidden size={15} className="mt-0.5 shrink-0" />
            {t(section === "patient" ? "login.patientSecurity" : "login.security").replace(/^🔒 +/, "")}
          </div>
        </div>
      </main>
    </>
  );
}

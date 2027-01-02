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

const emailLogin = {
  vi: {
    assigned: "Dùng mã do quản trị viên cấp và email đã xác minh trong Hồ sơ. Email bệnh nhân không tự liên kết với tài khoản nhân viên.",
    conditional: "Chỉ gửi OTP nếu mã, cổng đăng nhập và email đã xác minh khớp nhau. Đồng hồ không xác nhận đã gửi thư.",
    missing: "Chưa nhận mã? Kiểm tra thư rác và thông tin đã nhập. Nếu chưa có mã hoặc chưa liên kết email, hãy liên hệ quản trị viên để cấp lại quyền truy cập.",
    edit: "Sửa mã hoặc email",
    badOtp: "OTP không đúng hoặc đã hết hạn. Hãy dùng mã mới nhất.",
    pinNotice: "PIN không bao giờ được gửi qua email. Ô PIN sẽ tự xóa sau 5 phút.",
    forgot: "Quên PIN?",
    recovery: "Đăng nhập bằng mã gửi tới email đã xác minh và mã TOTP từ ứng dụng xác thực, sau đó đặt lại PIN trong Hồ sơ. Nếu không thể đăng nhập, hãy liên hệ quản trị viên.",
    remaining: "Thời gian còn lại",
    expired: "Hết hạn",
    resend: "Gửi lại mã",
    email: "Mã qua email", register: "Đăng ký email",
    hint: "Nhập email đã đăng ký. Sau mã 6 chữ số qua email, bạn vẫn cần xác thực MFA.",
    instructions: "Đăng nhập bằng mã nhân viên, PIN hiện tại và MFA đã thiết lập. Sau đó thêm và xác minh email trong Hồ sơ.",
  },
  en: {
    assigned: "Use your assigned code and the email verified in Profile. Patient email does not automatically link to staff accounts.",
    conditional: "An OTP is sent only if the code, portal and verified email match. The timer does not confirm delivery.",
    missing: "No code? Check spam and your details. If you have no code or linked email, contact your administrator for access.",
    edit: "Edit code or email",
    badOtp: "Invalid or expired OTP. Use the latest code.",
    pinNotice: "Your PIN is never emailed. The PIN field clears after 5 minutes.",
    forgot: "Forgot PIN?",
    recovery: "Sign in with a code sent to your verified email and the TOTP from your authenticator app. Then reset your PIN in Profile. If you can’t sign in, contact your administrator.",
    remaining: "Time remaining",
    expired: "Expired",
    resend: "Resend code",
    email: "Email code", register: "Register email",
    hint: "Use your registered email. After the 6-digit email code, complete your usual MFA step.",
    instructions: "Sign in with your existing employee code, PIN and enrolled MFA method. Then add and verify your email in Profile.",
  },
  es: {
    assigned: "Usa el código asignado y el correo verificado en Perfil. El correo de paciente no se vincula automáticamente.",
    conditional: "Solo se envía un código si coinciden el portal, el código y el correo verificado. El contador no confirma el envío.",
    missing: "Revisa el spam y los datos. Si no tienes código o correo vinculado, contacta al administrador.",
    edit: "Editar código o correo",
    badOtp: "Código incorrecto o caducado. Usa el más reciente.",
    pinNotice: "Nunca enviamos tu PIN por correo. El campo se borra tras 5 minutos.",
    forgot: "¿Olvidaste tu PIN?",
    recovery: "Accede con el código enviado a tu correo verificado y el TOTP de la aplicación de autenticación. Restablece tu PIN en Perfil. Si no puedes acceder, contacta con el administrador.",
    remaining: "Tiempo restante",
    expired: "Caducado",
    resend: "Reenviar código",
    email: "Código por correo", register: "Registrar correo",
    hint: "Usa tu correo registrado. Tras introducir el código de 6 dígitos, completa la MFA habitual.",
    instructions: "Accede con tu código de empleado, PIN actual y método de MFA configurado. Luego añade y verifica tu correo en Perfil.",
  },
  fr: {
    assigned: "Utilisez votre identifiant attribué et le courriel vérifié dans Profil. Le courriel patient n’est pas lié automatiquement.",
    conditional: "Envoi uniquement si le portail, l’identifiant et le courriel vérifié correspondent. Le compteur ne confirme pas l’envoi.",
    missing: "Vérifiez les indésirables et vos données. Sans identifiant ou courriel associé, contactez l’administrateur.",
    edit: "Modifier l’identifiant ou le courriel",
    badOtp: "Code incorrect ou expiré. Utilisez le dernier code.",
    pinNotice: "Votre PIN n’est jamais envoyé par e-mail. Le champ se vide après 5 minutes.",
    forgot: "PIN oublié ?",
    recovery: "Connectez-vous avec le code envoyé à votre adresse vérifiée et le TOTP de votre application d’authentification. Réinitialisez votre PIN dans Profil. Si vous ne pouvez pas vous connecter, contactez votre administrateur.",
    remaining: "Temps restant",
    expired: "Expiré",
    resend: "Renvoyer le code",
    email: "Code par e-mail", register: "Enregistrer un e-mail",
    hint: "Utilisez votre adresse enregistrée. Après le code à 6 chiffres reçu par e-mail, effectuez la vérification MFA habituelle.",
    instructions: "Connectez-vous avec votre matricule, votre PIN actuel et votre méthode MFA configurée. Ajoutez et vérifiez ensuite votre adresse dans Profil.",
  },
  hi: {
    assigned: "जारी किया गया कोड और प्रोफ़ाइल में सत्यापित ईमेल इस्तेमाल करें। रोगी का ईमेल अपने आप नहीं जुड़ता।",
    conditional: "पोर्टल, कोड और सत्यापित ईमेल मिलने पर ही OTP भेजा जाता है। टाइमर ईमेल भेजे जाने की पुष्टि नहीं है।",
    missing: "स्पैम और अपना विवरण जाँचें। कोड या लिंक किया हुआ ईमेल न हो तो व्यवस्थापक से संपर्क करें।",
    edit: "कोड या ईमेल बदलें",
    badOtp: "OTP गलत है या समय समाप्त हुआ। नया कोड इस्तेमाल करें।",
    pinNotice: "PIN कभी ईमेल से नहीं भेजा जाता। 5 मिनट बाद दर्ज PIN मिट जाएगा।",
    forgot: "PIN भूल गए?",
    recovery: "सत्यापित ईमेल पर मिले कोड और ऑथेंटिकेटर ऐप के TOTP से साइन इन करें। फिर प्रोफ़ाइल में PIN रीसेट करें। साइन इन न कर पाएँ तो व्यवस्थापक से संपर्क करें।",
    remaining: "शेष समय",
    expired: "समय समाप्त",
    resend: "कोड फिर भेजें",
    email: "ईमेल कोड", register: "ईमेल पंजीकृत करें",
    hint: "पंजीकृत ईमेल का उपयोग करें। ईमेल से मिला 6 अंकों का कोड डालने के बाद सामान्य MFA सत्यापन पूरा करें।",
    instructions: "अपने मौजूदा कर्मचारी कोड, PIN और पंजीकृत MFA विधि से साइन इन करें। फिर प्रोफ़ाइल में ईमेल जोड़ें और सत्यापित करें।",
  },
  zh: {
    assigned: "请使用管理员分配的工号和个人资料中验证过的邮箱。患者邮箱不会自动绑定。",
    conditional: "仅当入口、工号和已验证邮箱匹配时才发送验证码。倒计时不代表已发送。",
    missing: "未收到？请检查垃圾邮件和填写的信息。没有工号或未绑定邮箱，请联系管理员。",
    edit: "修改工号或邮箱",
    badOtp: "验证码错误或已过期，请使用最新验证码。",
    pinNotice: "PIN 绝不会通过电子邮件发送。输入的 PIN 将在 5 分钟后清空。",
    forgot: "忘记 PIN？",
    recovery: "请使用已验证邮箱收到的验证码和身份验证器应用中的动态密码（TOTP）登录，然后在个人资料中重置 PIN。若无法登录，请联系管理员。",
    remaining: "剩余时间",
    expired: "已过期",
    resend: "重新发送验证码",
    email: "邮箱验证码", register: "绑定邮箱",
    hint: "请使用已绑定的邮箱。输入邮件中的 6 位验证码后，仍需完成常用的多因素验证。",
    instructions: "请使用现有员工编号、PIN 和已设置的多因素验证方式登录，然后在个人资料中添加并验证邮箱。",
  },
};

const activationCopy = {
  vi: ["Kích hoạt tài khoản", "Kích hoạt quản trị viên", "Trên máy quản trị, mở QueueLess-MFA.cmd do người vận hành cung cấp. Liên kết Authenticator theo hướng dẫn, sau đó đăng nhập bằng PIN và mã mới trong ứng dụng. Nếu đã liên kết, không cần chạy lại."],
  en: ["Activate account", "Activate administrator", "On the admin device, open QueueLess-MFA.cmd supplied by your operator. Follow the steps to link Authenticator, then sign in with your PIN and a fresh app code. Skip setup if already linked."],
  es: ["Activar cuenta", "Activar administrador", "En el equipo de administración abre QueueLess-MFA.cmd del operador. Vincula Authenticator y entra con tu PIN y un código nuevo. No repitas la configuración si ya está vinculado."],
  fr: ["Activer le compte", "Activer le compte administrateur", "Sur le poste administrateur, ouvrez QueueLess-MFA.cmd fourni par l’opérateur. Associez Authenticator puis utilisez votre PIN et un nouveau code. Inutile de refaire une association existante."],
  hi: ["खाता सक्रिय करें", "एडमिन सक्रिय करें", "एडमिन डिवाइस पर ऑपरेटर की दी हुई QueueLess-MFA.cmd खोलें। Authenticator जोड़कर PIN और नए ऐप कोड से लॉगिन करें। पहले से जुड़ा है तो दोबारा न चलाएँ।"],
  zh: ["激活账户", "激活管理员账户", "在管理员设备上打开运营方提供的 QueueLess-MFA.cmd。按提示绑定身份验证器，再用 PIN 和新的应用验证码登录。已绑定则无需重复操作。"],
};
const activateStyle = "focus-ring flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-primary bg-surface px-3 py-2 text-center text-sm font-semibold text-ink hover:bg-canvas";

const credentialErrors = {
  vi: ["Kiểm tra mã nhân viên và PIN mới nhất. PIN cũ không còn hiệu lực sau khi cấp lại. Không cần email.", "Chờ mã mới của đúng tài khoản trong Authenticator. Bật giờ tự động trên điện thoại. Nếu vẫn lỗi, đăng nhập lại."],
  en: ["Check your employee code and latest PIN. A reset replaces the old PIN. No email required.", "Wait for a fresh Authenticator code for this account. Enable automatic time on your phone. If needed, sign in again."],
  es: ["Comprueba tu código y el PIN más reciente. Al cambiarlo, el anterior deja de funcionar. No necesitas correo.", "Espera un código nuevo de esta cuenta en Authenticator. Activa la hora automática y vuelve a iniciar sesión si es necesario."],
  fr: ["Vérifiez votre identifiant et le dernier PIN. Après réinitialisation, l’ancien PIN ne fonctionne plus. Aucun e-mail requis.", "Attendez le prochain code Authenticator de ce compte. Activez l’heure automatique et reconnectez-vous si nécessaire."],
  hi: ["कर्मचारी कोड और नया PIN जाँचें। रीसेट के बाद पुराना PIN अमान्य है। ईमेल ज़रूरी नहीं है।", "इस खाते का नया Authenticator कोड आने दें। फ़ोन पर समय स्वचालित करें। ज़रूरत हो तो फिर लॉगिन करें।"],
  zh: ["请核对员工编号和最新 PIN。重置后旧 PIN 失效，无需邮箱。", "请等待此账户在身份验证器中的新验证码，开启手机自动校时，必要时重新登录。"],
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

const FIVE_MINUTES = 300_000;

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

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

  const [method, setMethod] = useState<"pin" | "email" | "register">("pin");
  const [emailSent, setEmailSent] = useState(false);
  const emailOtpInput = useRef<HTMLInputElement>(null);
  const viaEmail = method === "email";
  const registering = method === "register";
  const [adminSetup, setAdminSetup] = useState(false);
  const [linkExisting, setLinkExisting] = useState(false);
  const chooseSetup = registering && section !== "admin" && !linkExisting;
  const [retryAt, setRetryAt] = useState(0);
  const guidance = {
    vi: ["Đã có PIN và ứng dụng xác thực? Liên kết email", "Chờ rồi thử lại với mã hiện tại nếu còn hạn"],
    en: ["Already have a PIN and authenticator? Link email", "Wait, then retry with the current code if still valid"],
    es: ["¿Ya tienes PIN y autenticador? Vincular correo", "Espera y vuelve a usar el código si sigue vigente"],
    fr: ["Déjà un PIN et une application d’authentification ? Lier un e-mail", "Patientez puis réessayez le code s’il est encore valide"],
    hi: ["PIN और प्रमाणक है? ईमेल जोड़ें", "प्रतीक्षा करें, फिर मान्य कोड से दोबारा प्रयास करें"],
    zh: ["已有 PIN 和身份验证器？绑定邮箱", "请稍候，若验证码仍有效，可再次使用"],
  }[locale];
  const delivery = {
    vi: ["Không gửi được email. Hãy yêu cầu mã mới khi nút gửi bật lại.", "Có thể gửi lại sau"],
    en: ["Email delivery failed. Request a new code when sending is available again.", "Send again in"],
    es: ["No se pudo enviar el correo. Solicita un nuevo código cuando se habilite el envío.", "Volver a enviar en"],
    fr: ["Échec de l’envoi de l’e-mail. Demandez un nouveau code dès que l’envoi est possible.", "Nouvel envoi dans"],
    hi: ["ईमेल नहीं भेजा जा सका। बटन सक्रिय होने पर नया कोड माँगें।", "दोबारा भेजने में समय"],
    zh: ["邮件发送失败。请在按钮恢复可用后重新获取验证码。", "距离可重新发送还有"],
  }[locale];
  const copy = emailLogin[locale];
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

  const [recovering, setRecovering] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const waitingToSend = viaEmail && !emailSent && !challenge && cooldown > 0;
  const expired = !!deadline && !remaining;
  const retry = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const ticking = remaining > 0 || cooldown > 0 || retry > 0;

  function startTimer(duration: number, resendSeconds = 0) {
    const start = Date.now();
    setNow(start);
    setDeadline(start + duration);
    setResendAt(resendSeconds ? start + resendSeconds * 1000 : 0);
  }

  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline, ticking]);

  useEffect(() => {
    if (!expired) return;
    setPin("");
    show(false);
    if (emailOtpInput.current) emailOtpInput.current.value = "";
    if (otpInput.current) otpInput.current.value = "";
  }, [expired]);

  function resetLogin() {
    setLinkExisting(false);
    setRetryAt(0);
    setRecovering(false);
    setDeadline(0);
    setResendAt(0);
    pending.current?.abort();
    pending.current = null;
    setBusy(false);
    setChallenge(null);
    setEmailSent(false);
    setMethod("pin");
    setEmail("");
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
      router.replace(recovering ? "/profile?as=portal#pin-reset" : registering ? "/profile?as=portal" : ROLE_ROUTES[session.role]);
    }
  }, [hydrated, isValid, isPortal, section, session, router, registering, recovering]);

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

  async function handleSubmit(e: React.SyntheticEvent, resend = false) {
    e.preventDefault();
    if (pending.current || chooseSetup || Date.now() < retryAt) return;
    const verifyingEmail = emailSent && !resend;
    if (viaEmail && !emailSent && Date.now() < resendAt) return;
    if (resend && (!viaEmail || challenge || !emailSent || Date.now() < resendAt)) return;
    if (!resend && deadline && Date.now() >= deadline) {
      setNow(Date.now());
      return;
    }
    setError("");
    setNetFailure(null);
    setMismatchRole(null);

    const trimmedCode = code.trim();
    const emailCode = emailOtpInput.current?.value ?? "";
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
    } else if (trimmedCode.length < 4 || trimmedCode.length > 40 || (viaEmail ? !email.trim() : pin.length < 4)) {
      setError(t("login.errorInvalid"));
      return;
    }

    if (!challenge && viaEmail && verifyingEmail && !/^\d{6}$/.test(emailCode)) {
      setError(t("verify.otpPlaceholder"));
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
      const endpoint = challenge ? "/auth/staff-verify"
        : !viaEmail ? "/auth/staff-login"
        : verifyingEmail ? "/auth/staff-email/verify" : "/auth/staff-email/request";
      const identity = { employee_code: trimmedCode, portal: section, ...(viaEmail ? { email: email.trim() } : {}) };
      const response = await fetch(apiUrl(endpoint), {
        method: "POST",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(challenge ? 20000 : 75000)]),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(challenge
          ? { challenge_id: challenge.challenge_id, ...proof, portal: section }
          : viaEmail ? { ...identity, code: verifyingEmail ? emailCode : undefined }
          : { ...identity, pin }),
      });

      const data = await response.json().catch(() => null);
      if (request.signal.aborted) return;

      if (!challenge && viaEmail && !verifyingEmail && response.ok) {
        if (response.status === 200 && data?.delivery === "email" &&
            Number.isFinite(data.expires_in_seconds) && data.expires_in_seconds > 0) {
          if (emailOtpInput.current) emailOtpInput.current.value = "";
          startTimer(data.expires_in_seconds * 1000, Number.isSafeInteger(data.resend_after_seconds) && data.resend_after_seconds > 0 ? data.resend_after_seconds : 30);
          setEmailSent(true);
        } else {
          setError(mfa.unavailable);
        }
        return;
      }
      if (response.status === 202) {
        setPin("");
        show(false);
        if (!viaEmail && !challenge) setDeadline(0);
        if (!challenge && typeof data?.challenge_id === "string" && data.challenge_id.trim() &&
            (data.method === "totp" || data.method === "sms")) {
          startTimer(Number.isFinite(data.expires_in) && data.expires_in > 0
            ? data.expires_in * 1000 : FIVE_MINUTES);
          setChallenge({ challenge_id: data.challenge_id, method: data.method, firebase: data.firebase });
        } else {
          setError(mfa.unavailable);
        }
        return;
      }
      const seconds = Number(response.headers.get("Retry-After"));
      const retrySeconds = Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 300 ? seconds : 0;
      if (viaEmail && !challenge && !verifyingEmail && (response.status === 503 || response.status === 429)) {
        // A failed delivery invalidates the previous generation; a rate-limited
        // resend does not. Neither response starts a new OTP lifetime.
        const start = Date.now();
        setNow(start);
        setResendAt(start + (retrySeconds || 30) * 1000);
        if (response.status === 503) {
          setDeadline(0);
          setEmailSent(false);
          if (emailOtpInput.current) emailOtpInput.current.value = "";
          setError(delivery[0]);
        }
        return;
      }
      if (response.status === 503) {
        setError(mfa.unavailable);
        return;
      }
      if (!challenge && !viaEmail && response.status === 401) {
        setPin("");
        show(false);
        setDeadline(0);
        setError(credentialErrors[locale][0]);
        return;
      }
      if (challenge && response.status === 401) {
        setError(challenge.method === "totp" ? credentialErrors[locale][1] : mfa.invalid);
        return;
      }
      if (response.status === 429) {
        if (!challenge && retrySeconds) {
          const start = Date.now();
          setNow(start);
          setRetryAt(start + retrySeconds * 1000);
        } else setError(t("login.errorRateLimited"));
        return;
      }

      if (response.status===403 && PORTAL_SECTIONS.some(r=>r===data?.role) && data.role!==section) {
        if (!viaEmail && !challenge) setDeadline(0);
        setPin("");show(false);setMismatchRole(data.role);return;
      }
      if (!response.ok) {
        if (!challenge && viaEmail && verifyingEmail && response.status === 400) {
          setError(copy.badOtp);
          if (emailOtpInput.current) emailOtpInput.current.value = "";
          return;
        }
        setError(t("login.errorInvalid"));
        return;
      }

      if (!challenge && (viaEmail || registering || process.env.NEXT_PUBLIC_REQUIRE_STAFF_MFA === "true")) {
        if (!viaEmail) setDeadline(0);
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
      router.replace(recovering ? "/profile?as=portal#pin-reset" : registering ? "/profile?as=portal" : ROLE_ROUTES[role]);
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
              {isPortal && !challenge && !viaEmail && !chooseSetup && <p className="mt-2 text-sm font-medium text-ink">{factorNotice[locale]} {copy.pinNotice}</p>}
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
                    <input ref={phoneInput} id="staff-phone" type="tel" autoComplete="tel" readOnly={busy || expired} autoFocus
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
                      readOnly={busy || expired}
                      autoFocus
                      className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-ink focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ) : (
                  <>
                    {!emailSent && (section === "admin" ? (
                      <div>
                        <button type="button" data-activate className={activateStyle} disabled={busy}
                          aria-expanded={adminSetup} aria-controls="admin-activation" onClick={() => setAdminSetup(open => !open)}>
                          <ShieldCheck size={18} aria-hidden />{activationCopy[locale][1]}
                        </button>
                        <p id="admin-activation" hidden={!adminSetup} className="mt-2 rounded-xl bg-canvas p-3 text-sm leading-6 text-ink">
                          {activationCopy[locale][2]}
                        </p>
                      </div>
                    ) : !busy && (
                      <Link data-activate className={activateStyle} href="/activate">
                        <ShieldCheck size={18} aria-hidden />{activationCopy[locale][0]}
                      </Link>
                    ))}
                    <AccessHelp />
                    <div className="flex flex-wrap gap-2">
                      {(["pin", "email", "register"] as const).map(option => (
                        <button key={option} type="button" disabled={busy} aria-pressed={method === option}
                          onClick={() => {
                            if (option === method) return;
                            resetLogin();
                            setMethod(option);
                          }}
                          className="focus-ring min-h-11 rounded-xl border border-border px-3 text-sm font-semibold text-ink aria-pressed:bg-blue-600 aria-pressed:text-white">
                          {option === "pin" ? t("login.pin") : copy[option]}
                        </button>
                      ))}
                    </div>
                    {recovering && !emailSent && <p role="status" className="text-sm text-ink">{copy.recovery}</p>}
                    {viaEmail && emailSent && (
                      <div role="status" data-email-request className="rounded-xl border border-border bg-surface p-3 text-sm leading-5 text-ink">
                        <p className="font-semibold">{copy.conditional}</p>
                        <p className="mt-2 text-ink-muted">{copy.missing}</p>
                      </div>
                    )}
                    {registering ? <>
                      {chooseSetup ? <button type="button" data-link-existing className="w-full min-h-11 rounded-lg border border-border p-3 text-info" onClick={() => setLinkExisting(true)}>{guidance[0]}</button>
                        : <p className="text-sm text-ink-muted">{copy.instructions}</p>}
                    </> : viaEmail && (
                    <div>
                      <label htmlFor="staff-email" className="mb-2 block text-sm font-semibold text-ink">Email</label>
                      <input id="staff-email" name="email" type="email" autoComplete="email" maxLength={254}
                        required={viaEmail} readOnly={emailSent} value={email} onChange={e => { setEmail(e.target.value); setError(""); }} disabled={busy}
                        aria-describedby="staff-email-help" className="focus-ring w-full rounded-xl border border-border bg-surface px-4 py-3 text-ink" />
                      <p id="staff-email-help" className="mt-1 text-xs leading-5 text-ink-muted">{emailSent ? copy.hint : copy.assigned}</p>
                    </div>
                    )}
                    {!chooseSetup && <>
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
                        readOnly={emailSent}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        placeholder={t("login.employeeCode")}
                        disabled={busy}
                        className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold uppercase tracking-wide text-ink outline-none transition motion-reduce:transition-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                        autoFocus
                      />
                    </div>

                    {viaEmail ? emailSent && (
                      <div>
                        <label htmlFor="email-otp" className="mb-2 block text-sm font-semibold text-ink">{copy.email}</label>
                        <input ref={emailOtpInput} id="email-otp" type="text" inputMode="numeric" required disabled={expired}
                          autoComplete="one-time-code" maxLength={6} autoFocus readOnly={busy}
                          placeholder={t("verify.otpPlaceholder")}
                          onChange={e => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); }}
                          className="focus-ring w-full rounded-xl border border-border bg-surface px-4 py-3 text-ink" />
                        <button type="button" disabled={busy || cooldown > 0 || retry > 0} onClick={e => handleSubmit(e, true)}
                          className="mr-4 min-h-11 text-sm font-semibold text-info disabled:opacity-60">
                          {copy.resend}{cooldown > 0 && ` (${clock(cooldown)})`}
                        </button>
                        <button type="button" disabled={busy} onClick={() => {
                          resetLogin();
                          setMethod("email");
                          setEmail(email);
                          setRecovering(recovering);
                          requestAnimationFrame(() => document.getElementById("employee-code")?.focus());
                        }} className="min-h-11 text-sm font-semibold text-info">{copy.edit}</button>
                      </div>
                    ) : (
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
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, "");
                          if (pin && Date.now() >= deadline) {
                            setNow(Date.now());
                            return;
                          }
                          if (!value) setDeadline(0);
                          else if (!pin || expired) startTimer(FIVE_MINUTES);
                          setPin(value);
                        }}
                        placeholder={t("login.pinPlaceholder")}
                        disabled={busy}
                        className="w-full rounded-xl border border-border bg-surface pl-4 pr-12 py-3 text-base tracking-[0.25em] text-ink outline-none transition motion-reduce:transition-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                      />
                        <button type="button" aria-label={t("login.pin")} aria-pressed={visible} onClick={()=>show(!visible)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-info">
                          {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
                        </button>
                      </div>
                      <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-info hover:underline"
                        onClick={() => {
                          resetLogin();
                          setMethod("email");
                          setEmail(email);
                          setRecovering(true);
                        }}>{copy.forgot}</button>
                    </div>
                    )}
                    </>}
                  </>
                )}

                {waitingToSend && <p role="status" className="text-sm text-ink">{delivery[1]} · {clock(cooldown)}</p>}
                {retry > 0 && <p role="status" className="text-sm text-ink">{viaEmail && emailSent && !expired ? guidance[1] : t("login.errorRateLimited")} · {clock(retry)}</p>}
                {deadline > 0 && (
                  <p role={expired ? "alert" : "timer"} className="text-sm font-semibold tabular-nums text-ink">
                    {expired ? copy.expired : `${copy.remaining}: ${clock(remaining)}`}
                  </p>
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

                {!chooseSetup && <button
                  type="submit"
                  disabled={busy || expired || retry > 0 || waitingToSend}
                  className="w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {needsPhone || (viaEmail && !challenge && !emailSent) ? t("verify.sendOtp") : challenge || emailSent
                    ? t(busy ? "verify.verifying" : "verify.verify")
                    : t(busy ? "login.signingIn" : "login.submit")}
                </button>}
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

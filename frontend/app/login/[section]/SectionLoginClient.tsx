"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { apiUrl, fetchWithTimeout } from "@/lib/api";
import {
  classifyFailure,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";
import AccessHelp from "@/components/AccessHelp";
import { Eye, EyeOff } from "lucide-react";
import { useI18n } from "@/lib/i18n";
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

export default function SectionLoginClient() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ section?: string }>();
  const { t } = useI18n();

  const rawSection = params?.section ?? "";
  const isPortal = (PORTAL_SECTIONS as readonly string[]).includes(rawSection);
  const isValid = isPortal || rawSection === "patient";
  const section = (isValid ? rawSection : "patient") as SectionKey;

  const session = usePortalSession();
  const patientSession = usePatientSession();
  const hydrated = useHydrated();

  const [code, setCode] = useState("");
  const [visible, show] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  // Synchronous single-flight guard: `busy` state is not visible to a second
  // click/Enter in the same tick, so a fast double submit would burn two
  // staff-login attempts against the per-IP rate limit.
  const submitInFlight = useRef(false);
  const [error, setError] = useState("");
  const [netFailure, setNetFailure] = useState<FailureState | null>(null);
  const [mismatchRole, setMismatchRole] = useState<PortalRole | null>(null);

  // Same client component is reused when navigating between sections
  // (e.g. the role-mismatch link /login/admin -> /login/staff); without
  // this reset the previous section's PIN/error/mismatch box (linking
  // to itself) would leak into the new section's form.
  useEffect(() => {
    show(false);
    setPin("");
    setError("");
    setNetFailure(null);
    setMismatchRole(null);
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
      submitInFlight.current = false;
      setBusy(false);
    }
  }

  function signOutPatient() {
    signOutPatientSession();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNetFailure(null);
    setMismatchRole(null);

    const trimmedCode = code.trim();
    // Mirror backend StaffLoginRequest bounds (min_length=4, max_length=40)
    // so out-of-range codes fail locally with the same generic error
    // instead of a guaranteed-reject round trip.
    if (!trimmedCode || trimmedCode.length < 4 || trimmedCode.length > 40 || pin.length < 4) {
      setError(t("login.errorInvalid"));
      return;
    }

    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setBusy(true);
    try {
      const response = await fetchWithTimeout(apiUrl("/auth/staff-login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employee_code: trimmedCode, pin, portal: section }),
      });

      const data = await response.json().catch(() => null);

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
      const mapped = classifyFailure(err, "login.errorUnreachable");
      if (mapped) setNetFailure(mapped);
    } finally {
      // Release the synchronous single-flight guard, or every later submit on
      // this mounted form (new PIN, section switch) is silently swallowed.
      submitInFlight.current = false;
      setBusy(false);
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

  return (
    <>
      <a
        href="#main"
        className="absolute left-4 top-4 z-50 -translate-y-24 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 shadow-lg transition motion-reduce:transition-none focus:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      >
        {t("a11y.skipToContent")}
      </a>
      <main id="main" className="min-h-screen bg-background px-3 py-3 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-md">
          <nav className="mb-3 flex items-center justify-between gap-2">
            <Link href="/" className="inline-block py-1 text-sm font-semibold text-ink-muted transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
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

          <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            <div className="border-b border-border bg-canvas p-4 sm:p-6">
              <div className="float-left mr-3 mt-0.5 grid size-9 place-items-center rounded-xl bg-blue-600 text-lg font-black text-white">
                Q
              </div>
              <p className="sr-only">
                {t("login.kicker")}
              </p>
              <h1 className="flex min-h-10 items-center text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-2xl">
                {t(TITLE_KEYS[section])}
              </h1>
              <p className="mt-2 text-sm text-ink-subtle">{t(SUBTITLE_KEYS[section])}</p>
            </div>

            {section === "patient" ? (
              <div className="px-8 py-8">
                {patientSession && (
                  <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-900">
                    <p className="text-sm font-bold">
                      {t("login.patientSignedIn", { phone: "•••• " + patientSession.phone.slice(-4) }).replace("+91 ", "")}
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
                  className="mt-6 block w-full rounded-xl bg-blue-600 px-6 py-3.5 text-center text-sm font-bold text-white shadow-lg shadow-blue-200 transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                <AccessHelp />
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
                  className="w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? t("login.signingIn") : t("login.submit")}
                </button>
              </form>
            )}
          </div>

          <div className="mt-5 text-center text-xs text-ink-subtle">
            {t(section === "patient" ? "login.patientSecurity" : "login.security")}
          </div>
        </div>
      </main>
    </>
  );
}

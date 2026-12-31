"use client";
import VisitHistory from '@/components/VisitHistory';

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FamilyVisits, familyCopy } from "@/components/FamilyVisits";
import { displayPhone } from "@/lib/phone";
import { BadgeCheck, HeartPulse, ClipboardCheck } from "lucide-react";
import { guide, outpatient } from "./intake";
import { primaryAction, ReceptionLink } from "@/components/PhoneField";
import Link from "next/link";
import { DEPARTMENT_KEYS, useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import EmailVerification from "@/components/EmailVerification";
import { clearPatientSession, getPatientSession, patientFetch, patientLandingRoute, useHydrated, usePatientSession } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";
import {
  classifyFailure,
  failureText,
  isTransportFailure,
  type FailureState,
} from "@/lib/fetch-state";

// Pure error mapping: every non-2xx status resolves to a key that already
// exists in both dictionaries, so no backend `detail` string is ever rendered.
function registerErrorKey(status: number): TranslationKey {
  return status === 429 ? "login.errorRateLimited" : "register.errorGeneric";
}

function registerErrorMessage(
  error: unknown,
  t: (key: TranslationKey) => string
): string {
  if (isNetworkError(error)) return t("login.errorUnreachable");
  if (isTimeoutError(error)) return t("common.errorTimeout");
  if (error instanceof Error && error.message) return error.message;
  return t("register.errorGeneric");
}

export default function RegisterPage() {
  const patient = usePatientSession();
  return <RegistrationForm key={patient?.phone} />;
}

function RegistrationForm() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const copy = guide[locale];
  const family = familyCopy[locale];
  const [mode,setMode] = useState<"single"|"member"|"visits">("single");
  const [consent,setConsent] = useState(false);

  const hydrated = useHydrated();
  const patient = usePatientSession();
  const [checkedPatient, setCheckedPatient] = useState<typeof patient>(null);
  const verifiedPhone = patient && checkedPatient === patient ? patient.phone : "";

  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [department, setDepartment] = useState("");
  const [known, setKnown] = useState(false);
  const [active, setActive] = useState<string[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const resolved = known ? department : "general";
  const ready = active && (known ? active.length > 0 : active.includes("general"));
  useEffect(() => {
    if (!verifiedPhone) return;
    const controller = new AbortController();
    void patientFetch("/departments", { signal: controller.signal, cache: "no-store" })
      .then(r => r.ok ? r.json() : [])
      .then(data => {
        if (controller.signal.aborted) return;
        const choices = outpatient.filter(code => Array.isArray(data) && data.some(d => d?.code === code && d.is_active === true));
        setActive(choices);
        setDepartment(old => choices.includes(old) ? old : "");
      }).catch(() => { if (!controller.signal.aborted) setActive([]); });
    return () => controller.abort();
  }, [verifiedPhone, refresh]);
  const [symptoms, setSymptoms] = useState("");

  const [errors, setErrors] = useState<{
    name?: string;
    age?: string;
    department?: string;
  }>({});

  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [netFailure, setNetFailure] = useState<FailureState | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const ageInputRef = useRef<HTMLInputElement | null>(null);
  const departmentInputRef = useRef<HTMLSelectElement | null>(null);

  // --------------------------------------------------
  // CHECK MOBILE VERIFICATION
  // --------------------------------------------------

  useEffect(() => {
    if (!hydrated) return;
    const code = new URLSearchParams(window.location.search).get("department");
    const selected = code && outpatient.includes(code) ? code : "";
    if (!patient) {
      router.replace(selected ? "/verify?department=" + selected : "/verify");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("visits") === "1" || params.get("member") === "1") {
      setMode(params.has("visits") ? "visits" : "member");
      setCheckedPatient(patient);
      return;
    }
    let cancelled = false;
    void patientLandingRoute(patient.phone).then((route) => {
      if (cancelled || getPatientSession() !== patient) return;
      if (route === "/register?visits=1") {
        setMode("visits");
        setCheckedPatient(patient);
        return;
      }
      if (route !== "/register") {
        router.replace(route);
        return;
      }
      if (selected) { setDepartment(selected); setKnown(true); }
      setCheckedPatient(patient);
    });
    return () => { cancelled = true; };
  }, [hydrated, patient, router]);

  // --------------------------------------------------
  // VALIDATION
  // --------------------------------------------------

  const validateForm = () => {
    const newErrors: {
      name?: string;
      age?: string;
      department?: string;
    } = {};

    if (!name.trim()) {
      newErrors.name = t("register.errorName");
    }

    if (!age) {
      newErrors.age = t("register.errorAge");
    } else if (
      !/^\d+$/.test(age.trim()) ||
      Number(age) < 1 ||
      Number(age) > 120
    ) {
      // Digits only: Number() alone let "1.5"/"1e2"/"0x1e" through and
      // "abc" as NaN (both comparisons false), but the API contract is
      // `age: int` (backend/schemas/patient.py) so those 422'd late.
      newErrors.age = t("register.errorAgeValid");
    }

    if (!active?.includes(resolved)) {
      newErrors.department = t("register.errorDepartment");
    }

    setErrors(newErrors);

    const valid = Object.keys(newErrors).length === 0;
    if (!valid) {
      // Move focus to the first invalid field so a keyboard/screen-reader user
      // is placed where the error is instead of staying on the submit button
      // (the inline role="alert" still announces the messages).
      if (newErrors.name) nameInputRef.current?.focus();
      else if (newErrors.age) ageInputRef.current?.focus();
      else if (newErrors.department) departmentInputRef.current?.focus();
    }
    return valid;
  };

  // --------------------------------------------------
  // SUBMIT REGISTRATION
  // --------------------------------------------------

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if ((mode === "member" && !consent) || !ready || submitting.current || !verifiedPhone || getPatientSession() !== patient) return;

    const isValid = validateForm();

    if (!isValid) {
      return;
    }

    setServerError("");
    setNetFailure(null);
    submitting.current = true;
    setIsSubmitting(true);

    // A timeout can occur *after* commit. Reconcile once without replaying the POST.
    async function recoverTicket() {
      if (!patient || patient !== getPatientSession()) return false;
      try {
        const res = await patientFetch('/patients/mine/active', {cache:'no-store'});
        const rows = res.ok ? await res.json() : null;
        if (!Array.isArray(rows) || getPatientSession() !== patient) return false;
        const matches = rows.filter(row => row?.name === name.trim() && row.age === Number(age)
          && row.department === resolved && Number.isSafeInteger(row.id) && row.id > 0);
        if (matches.length !== 1) return false;
        router.replace('/queue/' + matches[0].id);
        return true;
      } catch { return false; }
    }
    try {
      const response = await patientFetch("/patients", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          phone: verifiedPhone,
          additional_member: mode === "member" && consent,
          department: resolved,
          symptoms: symptoms.replace(/\s+/g, " ").trim() || null,
        }),
      });

      const data =
        await response.json().catch(() => null);

      const current = getPatientSession();
      if (current !== patient && (current || response.status !== 401)) return;
      if (!response.ok) {
        if (response.status === 401) {
          // The OTP session expired — verify again, then come back.
          clearPatientSession();
          try { sessionStorage.setItem("pendingVerifyPhone", verifiedPhone); } catch { /* Enter it again. */ }
          router.replace(known ? `/verify?department=${department}` : "/verify");
          return;
        }

        if (response.status === 422) {
          setRefresh(v => v + 1);
          setServerError(copy.unavailable);
          return;
        }
        const detail = data?.detail;

        // 409: this mobile number already holds a live token.
        if (
          response.status === 409 &&
          detail &&
          typeof detail === "object" &&
          typeof detail.patient_id === "number"
        ) {
          router.push(`/queue/${detail.patient_id}`);
          return;
        }

        if (response.status === 409) {
          setServerError(family[3]);
          return;
        }
        if (response.status >= 500 && await recoverTicket()) return;
        throw new Error(t(registerErrorKey(response.status)));
      }

      if (!Number.isSafeInteger(data?.id) || data.id <= 0 || data.phone !== verifiedPhone) {
        if (await recoverTicket()) return;
        throw new Error(t("register.errorGeneric"));
      }
      router.push(`/queue/${data.id}`);

    } catch (error) {
      // Transport/timeout failures get the shared state card with Retry; real
      // server rejections keep their specific localized message below.
      if (isTransportFailure(error)) {
        if (await recoverTicket() || getPatientSession() !== patient) return;
        const mapped = classifyFailure(error, "register.errorGeneric");
        if (mapped) {
          setNetFailure(mapped);
          setServerError("");
          return;
        }
      }
      console.error(
        "Registration error:",
        error
      );

      setServerError(registerErrorMessage(error, t));

    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  // --------------------------------------------------
  // PAGE
  // --------------------------------------------------

  if (mode === "visits" && verifiedPhone) return <main id="main" className="mx-auto min-h-screen max-w-2xl px-4 py-6"><FamilyVisits /></main>;
  if (!verifiedPhone) return (
    <main id="main" className="p-6">
      <h1 className="text-xl font-bold">{t("register.title")}</h1>
      <p role="status">{t("common.loading")}</p>
    </main>
  );

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-canvas px-3 py-4 text-ink sm:px-6 sm:py-7">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{mode === "member" ? family[1] : t("register.title")}</h1>
          <LanguageSwitcher />
        </div>
        {mode === "single" && <VisitHistory/>}
        {mode === "member" && <a className="mb-3 inline-flex min-h-11 items-center font-semibold text-blue-700 underline" href="/register?visits=1">← {family[0]}</a>}
        <p className="mb-4 flex gap-3 rounded-xl border-l-4 border-danger bg-surface px-4 py-3 text-sm leading-6"><HeartPulse aria-hidden className="mt-0.5 shrink-0 text-danger" size={21} />{copy.urgent}</p>
        <div className="access-panel rounded-2xl border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-t-2xl border-b border-success-border bg-success-surface px-4 py-4 text-sm sm:px-6">
            <BadgeCheck aria-hidden size={20} className="text-success" />
            <span>{t("register.verified")}</span>
            <strong className="tabular-nums">{displayPhone(verifiedPhone, true)}</strong>
          </div>
          {/* FORM — noValidate keeps the styled bilingual inline errors as the
              single feedback channel (the number input's native min/max bubble
              would otherwise pre-empt them in the browser's language). */}

          {verifiedPhone && <EmailVerification key={verifiedPhone} />}
          <form
            id="register-form"
            onSubmit={handleSubmit}
            noValidate
            className="space-y-5 p-4 sm:p-6"
          >

            {mode === "member" && <label className="flex items-start gap-3 rounded-xl bg-canvas p-3 text-sm leading-6">
              <input required type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} className="mt-1 size-5 shrink-0" />{family[2]}
            </label>}
            <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">

            <div>

              <label
                htmlFor="name"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.nameLabel")}
              </label>

              <input
                ref={nameInputRef}
                id="name"
                name="name"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "name-error" : undefined}
                type="text"
                maxLength={120}
                value={name}
                onChange={(e) =>
                  setName(e.target.value)
                }
                placeholder={t("register.namePlaceholder")}
                className={`w-full rounded-xl border ${
                  errors.name
                    ? "border-rose-400"
                    : "border-border"
                } bg-surface px-4 py-3 text-base font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100`}
              />

              {errors.name && (
                <p
                  id="name-error"
                  role="alert"
                  className="mt-1.5 text-xs font-semibold text-rose-600"
                >
                  {errors.name}
                </p>
              )}

            </div>

            {/* AGE */}

            <div>

              <label
                htmlFor="age"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.ageLabel")}
              </label>

              <input
                ref={ageInputRef}
                id="age"
                name="age"
                aria-invalid={Boolean(errors.age)}
                aria-describedby={errors.age ? "age-error" : undefined}
                type="text"
                maxLength={3}
                inputMode="numeric"
                value={age}
                onChange={(e) =>
                  setAge(e.target.value)
                }
                placeholder={t("register.agePlaceholder")}
                className={`w-full rounded-xl border ${
                  errors.age
                    ? "border-rose-400"
                    : "border-border"
                } bg-surface px-4 py-3 text-base font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100`}
              />

              {errors.age && (
                <p
                  id="age-error"
                  role="alert"
                  className="mt-1.5 text-xs font-semibold text-rose-600"
                >
                  {errors.age}
                </p>
              )}

            </div>

            </div>
            <fieldset disabled={isSubmitting} className="min-w-0">
              <legend className="mb-2 font-bold">{copy.route}</legend>
              {[false, true].map(specific => (
                <label key={String(specific)} className="mb-2 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-checked:border-info has-checked:bg-canvas">
                  <input className="mt-1 shrink-0 accent-blue-700" type="radio" name="path" value={specific ? "known" : "unsure"} checked={specific === known}
                    onChange={() => { setKnown(specific); setErrors(prev => ({ ...prev, department: undefined })); setServerError(""); }} />
                  <span className="font-semibold">{specific ? copy.known : copy.unsure}
                    {!specific && !known && active?.includes("general") && <span className="mt-1 block font-normal leading-5 text-ink-muted">{copy.explain}</span>}
                  </span>
                </label>
              ))}
              {!active ? <p role="status">{t("common.loading")}</p> : !ready ? (
                <div role="status" className="text-sm">
                  {copy.unavailable}
                  <button className="focus-ring min-h-11 px-2 font-bold text-info" type="button" onClick={() => { setActive(null); setRefresh(v => v + 1); }}>{t("common.retry")}</button>
                  <ReceptionLink />
                </div>
              ) : known && (
                <div className="mt-4">
                  <label className="mb-2 block text-sm font-semibold" htmlFor="department">{t("register.departmentLabel")}</label>
                  <select className="focus-ring min-h-12 w-full rounded-xl border border-border-strong bg-surface px-3 text-base text-ink" ref={departmentInputRef} id="department" name="department" required value={department}
                    aria-invalid={!!errors.department} aria-describedby={errors.department ? "department-error" : undefined}
                    onChange={e => { setDepartment(e.target.value); setErrors(prev => ({ ...prev, department: undefined })); }}>
                    <option value="">{t("register.departmentPlaceholder")}</option>
                    {active.map(code => <option key={code} value={code}>{t(DEPARTMENT_KEYS[code])}</option>)}
                  </select>
                  {errors.department && <p id="department-error" role="alert" className="mt-2 text-sm text-danger">{errors.department}</p>}
                </div>
              )}
            </fieldset>

            <div>

              <label
                htmlFor="symptoms"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {copy.reason}
                <span className="ml-1 font-semibold text-ink-subtle">
                  {t("register.optional")}
                </span>
              </label>

              <textarea
                id="symptoms"
                name="symptoms"
                maxLength={1000}
                value={symptoms}
                onChange={(e) =>
                  setSymptoms(e.target.value)
                }
                rows={2}
                placeholder={t("register.symptomsPlaceholder")}
                className="w-full resize-y rounded-xl border border-border bg-surface px-4 py-3 text-base font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />

            </div>

            {/* SERVER ERROR */}

            {serverError && (
              <div
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3"
                role="alert"
                aria-live="polite"
              >

                <p className="text-sm font-medium text-rose-700">
                  {serverError}
                </p>

              </div>
            )}

            {netFailure && (
              <div
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left"
                role="alert"
                aria-live="polite"
              >
                <p className="text-sm font-bold text-rose-700">
                  {failureText(netFailure, t).title}
                </p>
                <p className="mt-1 text-xs font-medium text-rose-700">
                  {failureText(netFailure, t).body}
                </p>
                <a className="inline-flex min-h-11 items-center font-bold underline" href="/register?visits=1">{family[0]}</a>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setNetFailure(null);
                      const form = document.getElementById(
                        "register-form"
                      ) as HTMLFormElement | null;
                      form?.requestSubmit();
                    }}
                    className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t("common.retry")}
                  </button>
                  <Link
                    href="/verify"
                    className="inline-flex min-h-11 items-center rounded-lg border border-rose-300 bg-surface px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("verify.changeNumber")}
                  </Link>
                </div>
              </div>
            )}

            <p className="flex gap-2 border-t border-border pt-4 text-sm leading-6 text-ink-muted"><ClipboardCheck size={19} aria-hidden className="mt-0.5 shrink-0" />{copy.policy}</p>
            <button type="submit" disabled={isSubmitting || !verifiedPhone || !ready || (mode === "member" && !consent)} className={primaryAction + " disabled:opacity-60"}>
              {isSubmitting ? t("register.submitting") : t("register.submit")}
              {!isSubmitting && active?.includes(resolved) && <span>· {t(DEPARTMENT_KEYS[resolved])}</span>}
            </button>
            {/* DPDP consent notice: registering is the consent act. */}
            <p className="rounded-xl border border-border bg-canvas px-4 py-3 text-center text-xs leading-5 text-ink-muted">
              {t("register.consent")}{" "}
              <Link
                href="/privacy"
                className="inline-flex min-h-6 items-center font-bold text-blue-600 underline hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("register.consentLink")}
              </Link>
            </p>

          </form>

        </div>

        <ReceptionLink />

      </div>

      </main>
    </>
  );
}

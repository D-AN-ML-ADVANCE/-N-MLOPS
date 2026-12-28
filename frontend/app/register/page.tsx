"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { idempotencyKey } from "@/lib/rooms";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import { clearPatientSession, patientFetch } from "@/lib/auth";
import { isNetworkError, isTimeoutError } from "@/lib/api";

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
  const router = useRouter();
  const { t } = useI18n();

  // Hydrate-safe: sessionStorage is unavailable during SSR, so reading it in a
  // useState initializer makes the server HTML ("") differ from the client's
  // first render (the stored phone) and React regenerates the whole tree.
  // Start empty and adopt the value inside the verification effect below —
  // it already gates the page on `phoneVerified` anyway.
  const [verifiedPhone, setVerifiedPhone] = useState("");

  const [dispatch, setDispatch] = useState(true);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [department, setDepartment] = useState("");
  const [priority, setPriority] = useState("regular");
  const [symptoms, setSymptoms] = useState("");

  const [errors, setErrors] = useState<{
    name?: string;
    age?: string;
    department?: string;
  }>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  // --------------------------------------------------
  // CHECK MOBILE VERIFICATION
  // --------------------------------------------------

  useEffect(() => {
    const phoneVerified =
      sessionStorage.getItem("phoneVerified");

    const phone =
      sessionStorage.getItem("verifiedPhone");

    if (phoneVerified !== "true" || !phone) {
      router.replace("/verify");
      return;
    }

    setVerifiedPhone(phone);
  }, [router]);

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

    if (!department) {
      newErrors.department = t("register.errorDepartment");
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // --------------------------------------------------
  // SUBMIT REGISTRATION
  // --------------------------------------------------

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    // Re-entry guard beyond the disabled button: a second submit fired
    // before React re-renders (double-click/Enter) must not POST twice;
    // the 409 path only rescues a token already committed server-side.
    if (isSubmitting) return;

    const isValid = validateForm();

    if (!isValid) {
      return;
    }

    setServerError("");
    setIsSubmitting(true);

    try {
      const response = await patientFetch(dispatch ? "/rooms/my-visits" : "/patients", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          name: name.trim(),
          age: Number(age),
          phone: verifiedPhone,
          ...(dispatch
            ? { service: department, idempotency_key: idempotencyKey("self") }
            : { department, priority }),
          symptoms: symptoms.trim() || null,
        }),
      });

      const data =
        await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 401) {
          // The OTP session expired — verify again, then come back.
          clearPatientSession();
          router.replace(`/verify?phone=${verifiedPhone}`);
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
          sessionStorage.setItem("phoneVerified", "true");
          sessionStorage.setItem("verifiedPhone", verifiedPhone);
          router.push(`/queue/${detail.patient_id}`);
          return;
        }

        throw new Error(t(registerErrorKey(response.status)));
      }

      if (typeof data?.id !== "number") {
        throw new Error(t("register.errorGeneric"));
      }
      router.push(dispatch ? `/journey?visit=${data.id}` : `/queue/${data.id}`);

    } catch (error) {
      console.error(
        "Registration error:",
        error
      );

      setServerError(registerErrorMessage(error, t));

    } finally {
      setIsSubmitting(false);
    }
  };

  // --------------------------------------------------
  // PAGE
  // --------------------------------------------------

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f6f9fc] px-3 py-4 sm:px-6 sm:py-10">

      <div className="mx-auto max-w-3xl">

        {/* HEADER */}

        <div className="mb-8">

          <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
            QUEUELESS
          </p>

          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-950">
            {t("register.title")}
          </h1>

          <p className="mt-3 text-sm font-medium text-ink-muted">
            {t("register.subtitle")}
          </p>

          <div className="mt-4">
            <LanguageSwitcher />
          </div>

        </div>

        {/* REGISTRATION CARD */}

        <div className="overflow-hidden rounded-[28px] border border-border bg-surface shadow-xl shadow-slate-200/50">

          {/* VERIFIED MOBILE */}

          <div className="border-b border-slate-100 bg-emerald-50 px-6 py-5 sm:px-8">

            <div className="flex items-center gap-3">

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                ✓
              </div>

              <div>

                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  {t("register.verified")}
                </p>

                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {verifiedPhone}
                </p>

              </div>

            </div>

          </div>

          {/* FORM — noValidate keeps the styled bilingual inline errors as the
              single feedback channel (the number input's native min/max bubble
              would otherwise pre-empt them in the browser's language). */}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="space-y-6 p-4 sm:p-8"
          >

            {/* NAME */}

            <div>

              <label
                htmlFor="name"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.nameLabel")}
              </label>

              <input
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
                } bg-surface px-4 py-3 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100`}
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
                id="age"
                name="age"
                aria-invalid={Boolean(errors.age)}
                aria-describedby={errors.age ? "age-error" : undefined}
                type="number"
                min="1"
                max="120"
                step="1"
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
                } bg-surface px-4 py-3 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100`}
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

            {/* DEPARTMENT */}

            <div>

              <label
                htmlFor="department"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.departmentLabel")}
              </label>

              <select
                id="department"
                name="department"
                aria-invalid={Boolean(errors.department)}
                aria-describedby={
                  errors.department ? "department-error" : undefined
                }
                value={department}
                onChange={(e) =>
                  setDepartment(e.target.value)
                }
                className={`w-full rounded-xl border ${
                  errors.department
                    ? "border-rose-400"
                    : "border-border"
                } bg-surface px-4 py-3 text-sm font-semibold text-ink outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100`}
              >

                <option value="">
                  {t("register.departmentPlaceholder")}
                </option>

                <option value="general">
                  {t("dept.general")}
                </option>

                <option value="dental">
                  {t("dept.dental")}
                </option>

                <option value="cardiology">
                  {t("dept.cardiology")}
                </option>

                <option value="gastro">
                  {t("dept.gastro")}
                </option>

                <option value="orthopedics">
                  {t("dept.orthopedics")}
                </option>

                <option value="neurology">
                  {t("dept.neurology")}
                </option>

                <option value="emergency">
                  {t("dept.emergency")}
                </option>

                <option value="surgery">
                  {t("dept.surgery")}
                </option>

                <option value="general_medicine">
                  {t("dept.general_medicine")}
                </option>

                <option value="icu">
                  {t("dept.icu")}
                </option>

              </select>

              {errors.department && (
                <p
                  id="department-error"
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-rose-600"
                >
                  {errors.department}
                </p>
              )}

            </div>

            <label className="flex gap-3 rounded-xl bg-teal-50 p-4 font-semibold text-teal-900">
              <input type="checkbox" checked={dispatch} onChange={e => setDispatch(e.target.checked)} />
              Nhận phòng qua lễ tân và xem đường đi 2D
            </label>
            {dispatch ? <p className="text-sm">Liên hệ quầy tiếp nhận nếu cần xác nhận ưu tiên.</p> : <div>

              <label
                htmlFor="priority"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.priorityLabel")}
              </label>

              <select
                id="priority"
                name="priority"
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value)
                }
                className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-ink outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              >

                <option value="regular">
                  {t("priority.regular")}
                </option>

                <option value="emergency">
                  {t("priority.emergency")}
                </option>

                <option value="elderly">
                  {t("priority.elderly")}
                </option>

                <option value="pregnant">
                  {t("priority.pregnant")}
                </option>

                <option value="follow_up">
                  {t("priority.follow_up")}
                </option>

              </select>

              <p className="mt-2 text-xs font-medium leading-5 text-ink-muted">
                {t("register.priorityNote")}
              </p>

            </div>}

            {/* SYMPTOMS */}

            <div>

              <label
                htmlFor="symptoms"
                className="mb-2 block text-sm font-bold text-ink"
              >
                {t("register.symptomsLabel")}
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
                rows={4}
                placeholder={t("register.symptomsPlaceholder")}
                className="w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-ink placeholder:text-ink-subtle outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />

            </div>

            {/* SERVER ERROR */}

            {serverError && (
              <div
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3"
                role="alert"
              >

                <p className="text-sm font-medium text-rose-700">
                  {serverError}
                </p>

              </div>
            )}

            {/* SUBMIT */}

            <button
              type="submit"
              disabled={
                isSubmitting || !verifiedPhone
              }
              className="w-full rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 active:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            >

              {isSubmitting
                ? t("register.submitting")
                : t("register.submit")}

            </button>

            <p className="text-center text-xs font-medium text-ink-muted">
              {t("register.linkNote")}
            </p>

            {/* DPDP consent notice: registering is the consent act. */}
            <p className="rounded-xl border border-border bg-canvas px-4 py-3 text-center text-xs leading-5 text-ink-muted">
              {t("register.consent")}{" "}
              <Link
                href="/privacy"
                className="font-bold text-blue-600 underline hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("register.consentLink")}
              </Link>
            </p>

          </form>

        </div>

        {/* FOOTER */}

        <div className="mt-5 text-center text-xs font-medium text-ink-subtle">
          {t("register.security")}
        </div>

      </div>

      </main>
    </>
  );
}

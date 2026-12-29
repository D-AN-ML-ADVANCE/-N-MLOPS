"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PhoneField, { PhoneShell, ReceptionLink, primaryAction, usePhoneCountry } from "@/components/PhoneField";
import { patientPhone } from "@/lib/phone";
import { useI18n } from "@/lib/i18n";
import SkipLink from "@/components/SkipLink";
import { getPatientSession, patientFetch } from "@/lib/auth";
import {
  classifyFailure,
  failureFromStatus,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";

export default function CheckTokenPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { country, setCountry } = usePhoneCountry();

  const [draft, setDraft] = useState("");
  const phone = patientPhone(draft, country);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [notFound, setNotFound] = useState(false);

  function rememberPhone() {
    try {
      if (phone) sessionStorage.setItem("pendingVerifyPhone", phone);
      else sessionStorage.removeItem("pendingVerifyPhone");
    } catch { /* Verification can continue without a prefilled number. */ }
  }

  const runLookup = async (cleanPhone: string) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError(false);
    setFailure(null);
    setNotFound(false);
    setLoading(true);

    try {
      const response = await patientFetch(`/patients/by-phone/${encodeURIComponent(cleanPhone)}`, { signal: controller.signal });
      if (controller.signal.aborted) return;

      if (response.status === 404) {
        setNotFound(true);
        return;
      }

      if (!response.ok) {
        setFailure(failureFromStatus(response.status, "verify.errorUnreachable"));
        return;
      }

      const patient = await response.json();
      if (controller.signal.aborted) return;

      const active = getPatientSession();
      const verifiedForThisPhone = Boolean(active && active.phone === cleanPhone);

      if (!Number.isSafeInteger(patient?.id) || patient.id <= 0 || (patient.phone && patient.phone !== cleanPhone)) {
        setNotFound(true);
        return;
      }
      if (verifiedForThisPhone && !patient.requires_verification) {
        router.push(`/queue/${patient.id}`);
        return;
      }

      // A record exists, but this browser has not proven the number yet.
      rememberPhone();
      router.push(`/verify?next=/queue/${patient.id}`);
    } catch (err) {
      const mapped = classifyFailure(err, "verify.errorUnreachable");
      if (!mapped) return;
      setFailure(mapped);
    } finally {
      request.current = null;
      setLoading(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.trim();

    if (!cleanPhone) {
      setError(true);
      return;
    }

    await runLookup(cleanPhone);
  };

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-canvas">
        <PhoneShell title={t("check.title")}>
          <form onSubmit={handleLookup} className="space-y-5" aria-busy={loading}>
            <div>
              <PhoneField
                country={country}
                setCountry={setCountry}
                invalid={error}
                disabled={loading}
                value={draft}
                onChange={(value) => {
                  setDraft(value);
                  setError(false);
                  setFailure(null);
                  setNotFound(false);
                }}
              />
            </div>

            {notFound && (
              <div aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
                <p>{t("check.notFound")}</p>
                <Link
                  href="/verify" onNavigate={rememberPhone}
                  className="mt-2 inline-block py-1 font-bold text-blue-600 underline hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                >
                  {t("check.registerNow")}
                </Link>
              </div>
            )}

            {error && (
              <div role="alert" aria-live="polite" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
                <p>{t("verify.errorPhone")}</p>
              </div>
            )}

            {failure && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-left"
              >
                <p className="text-xs font-bold text-rose-800">
                  {failureText(failure, t).title}
                </p>
                <p className="mt-1 text-xs font-medium text-rose-700">
                  {failureText(failure, t).body}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-11 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {t("common.retry")}
                  </button>
                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center rounded-lg border border-rose-300 bg-surface px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {t("common.backHome")}
                  </Link>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              aria-live="polite"
              className={primaryAction}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  {t("check.searching")}
                </span>
              ) : (
                t("check.submit")
              )}
            </button>
            <p role="status" aria-live="polite" className="sr-only">
              {loading ? t("check.searching") : ""}
            </p>
          </form>

          {!notFound && <div className="mt-4 border-t border-border pt-3 text-center">
            <p className="text-xs font-medium text-ink-muted">
              {t("check.newHere")}{" "}
              <Link
                href="/verify" onNavigate={rememberPhone}
                className="inline-block py-1 font-bold text-blue-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              >
                {t("check.getNew")}
              </Link>
            </p>
          </div>}
          <ReceptionLink />
        </PhoneShell>
      </main>
    </>
  );
}

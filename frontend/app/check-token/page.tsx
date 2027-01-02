"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PhoneField, { FieldError, PhoneShell, ReceptionLink, primaryAction, usePhoneCountry } from "@/components/PhoneField";
import { patientPhone } from "@/lib/phone";
import { useI18n } from "@/lib/i18n";
import SkipLink from "@/components/SkipLink";
import { familyDestination, getPatientSession, patientFetch, patientLandingRoute } from "@/lib/auth";
import {
  classifyFailure,
  failureFromStatus,
  failureText,
  type FailureState,
} from "@/lib/fetch-state";

export default function CheckTokenPage() {
  return process.env.NEXT_PUBLIC_EMAIL_ONLY === "true" ? <MyTickets /> : <LegacyLookup />;
}

function MyTickets() {
  const router = useRouter();
  const { t } = useI18n();
  useEffect(() => {
    let active = true;
    const session = getPatientSession();
    if (!session) router.replace('/verify?next=/check-token');
    else void patientLandingRoute(session.phone).then(route => {
      if (active && session === getPatientSession()) router.replace(route === '/register' ? '/register?visits=1' : route);
      else if (active) router.replace('/verify?next=/check-token');
    });
    return () => { active = false; };
  }, [router]);
  return <main role="status" className="p-6">{t("common.loading")}</main>;
}

function LegacyLookup() {
  const router = useRouter();
  const { t } = useI18n();
  const { country, setCountry } = usePhoneCountry();

  const [draft, setDraft] = useState("");
  const phone = patientPhone(draft, country);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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
        const destination = await familyDestination(cleanPhone, `/queue/${patient.id}`);
        if (!controller.signal.aborted && active === getPatientSession()) router.push(destination);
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
      input.current?.focus();
      return;
    }

    await runLookup(cleanPhone);
  };

  return (
    <>
      <SkipLink />
      <main id="main" className="access-shell min-h-screen bg-canvas">
        <PhoneShell title={t("check.title")}>
          <p className="-mt-3 mb-5 text-sm leading-6 text-ink-muted">{t("check.subtitle")}</p>
          <form onSubmit={handleLookup} className="space-y-5" aria-busy={loading}>
            <div>
              <PhoneField
                country={country}
                setCountry={setCountry}
                inputRef={input}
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
              {error && <FieldError>{t("verify.errorPhone")}</FieldError>}
            </div>

            {notFound && (
              <div role="status" className="text-sm leading-6 text-ink-muted">
                <p>{t("check.notFound")}</p>
                <Link
                  href="/verify" onNavigate={rememberPhone}
                  className="focus-ring inline-flex min-h-11 items-center font-bold text-info underline underline-offset-4"
                >
                  {t("check.registerNow")}
                </Link>
              </div>
            )}

            {failure && (
              <div role="alert" className="text-sm leading-6">
                <p className="font-bold text-danger">{failureText(failure, t).title}</p>
                <p className="text-ink-muted">{failureText(failure, t).body}</p>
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
                  <span className="h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-white border-t-transparent" />
                  {t("check.searching")}
                </span>
              ) : (
                t(failure ? "common.retry" : "check.submit")
              )}
            </button>
            <p role="status" aria-live="polite" className="sr-only">
              {loading ? t("check.searching") : ""}
            </p>
          </form>

          {!notFound && <div className="mt-4 border-t border-border pt-3 text-center">
            <p className="text-sm font-medium text-ink-muted">
              {t("check.newHere")}{" "}
              <Link
                href="/verify" onNavigate={rememberPhone}
                className="focus-ring inline-flex min-h-11 items-center text-info font-bold underline underline-offset-4"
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

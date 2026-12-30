"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChartColumn, Hospital, MapPin, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import {
  LOGIN_ROUTES,
  ROLE_ROUTES,
  signOutPatientSession,
  signOutPortalSession,
  patientLandingRoute,
  useHydrated,
  usePatientSession,
  usePortalSession,
  type PortalRole,
} from "@/lib/auth";

type SectionCard = {
  key: "patient" | PortalRole;
  icon: LucideIcon;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  criteriaKeys: readonly [TranslationKey, TranslationKey];
  accent: { chip: string; badge: string };
};

const SECTIONS: SectionCard[] = [
  {
    key: "patient",
    icon: UserRound,
    titleKey: "sections.patient.title",
    descriptionKey: "sections.patient.description",
    criteriaKeys: ["sections.patient.criterion1", "sections.patient.criterion2"],
    accent: {
      chip: "border-emerald-200 bg-emerald-50 text-success",
      badge: "bg-emerald-100 text-success",
    },
  },
  {
    key: "staff",
    icon: Stethoscope,
    titleKey: "sections.staff.title",
    descriptionKey: "sections.staff.description",
    criteriaKeys: ["sections.staff.criterion1", "sections.staff.criterion2"],
    accent: {
      chip: "border-blue-200 bg-blue-50 text-info",
      badge: "bg-blue-100 text-info",
    },
  },
  {
    key: "hospital",
    icon: Hospital,
    titleKey: "sections.hospital.title",
    descriptionKey: "sections.hospital.description",
    criteriaKeys: ["sections.hospital.criterion1", "sections.hospital.criterion2"],
    accent: {
      chip: "border-violet-200 bg-violet-50 text-violet-700",
      badge: "bg-violet-100 text-violet-700",
    },
  },
  {
    key: "admin",
    icon: ChartColumn,
    titleKey: "sections.admin.title",
    descriptionKey: "sections.admin.description",
    criteriaKeys: ["sections.admin.criterion1", "sections.admin.criterion2"],
    accent: {
      chip: "border-border-strong bg-surface-muted text-slate-700",
      badge: "bg-slate-900 text-white",
    },
  },
];

export default function SectionsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const hydrated = useHydrated();
  const portalSession = usePortalSession();
  const patientSession = usePatientSession();

  const [busy, setBusy] = useState(false);

  // Until the stored sessions are readable (SSR + hydrating render) every card
  // is shown in its signed-out state, so nothing flashes a wrong role.
  const activePortal = hydrated ? portalSession : null;
  const activePatient = hydrated ? patientSession : null;

  async function openPatientQueue() {
    if (!activePatient) return;
    setBusy(true);
    try {
      router.push(await patientLandingRoute(activePatient.phone));
    } finally {
      setBusy(false);
    }
  }

  function signOutPortal() {
    signOutPortalSession();
  }

  function signOutPatient() {
    signOutPatientSession();
  }

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-background text-ink">
        <header className="border-b border-border bg-surface/90 backdrop-blur-xl">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className="flex min-h-11 min-w-0 items-center gap-2 transition motion-reduce:transition-none hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-lg shadow-blue-200">
                Q
              </div>
              <div>
                <p className="text-lg font-extrabold leading-tight tracking-tight">QueueLess</p>
                <p className="hidden text-[11px] font-semibold uppercase tracking-widest text-ink-subtle sm:block">
                  {t("brand.tagline")}
                </p>
              </div>
            </Link>

            <div className="flex min-w-0 items-center gap-2 sm:gap-4">
              <span
                aria-current={pathname === "/sections" ? "page" : undefined}
                className="sr-only"
              >
                {t("sections.title")}
              </span>
              <LanguageSwitcher />
            </div>
          </nav>
        </header>

        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              {t("sections.kicker")}
            </p>
            <h1 className="mt-2 text-3xl font-black leading-[1.15] tracking-tight text-ink sm:text-4xl">
              {t("sections.title")}
            </h1>
            <p className="mt-3 text-body text-ink-muted">
              {t("sections.subtitle")}
            </p>
            <div className="mt-4 text-center">
              <Link
                href="/clinic-2d"
                prefetch={false}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 sm:px-4 focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <MapPin size={18} aria-hidden="true" className="shrink-0" />
                {t("clinic.mapLink")}
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {SECTIONS.map((section) => {
              const isPortalCard = section.key !== "patient";
              const role = isPortalCard ? (section.key as PortalRole) : null;
              const signedInPortal = role && activePortal?.role === role;
              const signedInPatient = section.key === "patient" && Boolean(activePatient);

              return (
                <section
                  key={section.key}
                  className="panel flex min-w-0 flex-col p-4 [overflow-wrap:anywhere] sm:p-6"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      aria-hidden="true"
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${section.accent.badge}`}
                    >
                      <section.icon size={20} />
                    </div>

                    <h2 className="text-xl font-extrabold leading-snug tracking-tight text-ink">
                      {t(section.titleKey)}
                    </h2>
                    {signedInPortal && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
                        {t("sections.signedInAs", { name: activePortal?.name || role || "" })}
                      </span>
                    )}
                    {signedInPatient && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
                        {t("sections.patientSignedIn", { phone: `•••• ${activePatient?.phone.slice(-4) ?? ""}` })}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm leading-6 text-ink-muted">
                    {t(section.descriptionKey)}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {section.criteriaKeys.map((criterionKey) => (
                      <li
                        key={criterionKey}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold ${section.accent.chip}`}
                      >
                        {t(criterionKey)}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto flex flex-col gap-2 pt-5">
                    {section.key === "patient" ? (
                      activePatient ? (
                        <>
                          <button
                            type="button"
                            onClick={openPatientQueue}
                            disabled={busy}
                            className="flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {busy ? t("common.loading") : t("sections.patientContinue")}
                          </button>
                          <button
                            type="button"
                            onClick={signOutPatient}
                            aria-label={`${t("login.signOut")}: ${t("sections.patient.title")}`}
                            className="flex min-h-11 items-center justify-center rounded-xl border border-border px-5 py-2.5 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          >
                            {t("login.signOut")}
                          </button>
                        </>
                      ) : (
                        <>
                          <Link
                            href="/login/patient"
                            className="flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {t("sections.patient.cta")}
                          </Link>
                          <Link
                            href="/check-token"
                            className="flex min-h-11 items-center justify-center rounded-xl border border-border px-5 py-2.5 text-center text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-emerald-300 hover:text-success focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {t("sections.patient.secondary")}
                          </Link>
                        </>
                      )
                    ) : signedInPortal && role ? (
                      <>
                        <Link
                          href={ROLE_ROUTES[role]}
                          className="flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("sections.continue")}
                        </Link>
                        <button
                          type="button"
                          onClick={signOutPortal}
                          aria-label={`${t("login.signOut")}: ${t(section.titleKey)}`}
                          className="flex min-h-11 items-center justify-center rounded-xl border border-border px-5 py-2.5 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("login.signOut")}
                        </button>
                      </>
                    ) : (
                      <Link
                        href={role ? LOGIN_ROUTES[role] : "/login/patient"}
                        className="flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t(
                          section.key === "staff"
                            ? "sections.staff.cta"
                            : section.key === "hospital"
                              ? "sections.hospital.cta"
                              : "sections.admin.cta"
                        )}
                      </Link>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-5 text-ink-muted">
            {t("sections.issuedNote")}
          </p>

          <p className="mt-3 text-center text-xs">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center py-1 font-semibold text-ink-subtle underline transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("common.backHome")}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}

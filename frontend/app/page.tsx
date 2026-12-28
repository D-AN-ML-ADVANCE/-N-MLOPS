"use client";

import { displayLabel } from "@/lib/display";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import {
  LOGIN_ROUTES,
  ROLE_ROUTES,
  clearPatientSession,
  clearPortalSession,
  patientLandingRoute,
  useHydrated,
  usePatientSession,
  usePortalSession,
  type PortalRole,
} from "@/lib/auth";

type SectionCard = {
  key: "patient" | PortalRole;
  badge: string;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  criteriaKeys: readonly [TranslationKey, TranslationKey];
  accent: { chip: string; badge: string };
};

const SECTIONS: SectionCard[] = [
  {
    key: "patient",
    badge: "🧑‍🦽",
    titleKey: "sections.patient.title",
    descriptionKey: "sections.patient.description",
    criteriaKeys: ["sections.patient.criterion1", "sections.patient.criterion2"],
    accent: {
      chip: "border-emerald-200 bg-emerald-50 text-success",
      badge: "bg-emerald-100 text-success",
    },
  },
  {
    key: "reception",
    badge: "2D",
    titleKey: "sections.reception.title",
    descriptionKey: "sections.reception.description",
    criteriaKeys: ["sections.reception.criterion1", "sections.reception.criterion2"],
    accent: {
      chip: "border-teal-200 bg-teal-50 text-teal-800",
      badge: "bg-teal-100 text-teal-800",
    },
  },
  {
    key: "staff",
    badge: "🩺",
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
    badge: "🏥",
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
    badge: "📊",
    titleKey: "sections.admin.title",
    descriptionKey: "sections.admin.description",
    criteriaKeys: ["sections.admin.criterion1", "sections.admin.criterion2"],
    accent: {
      chip: "border-border-strong bg-surface-muted text-slate-700",
      badge: "bg-slate-900 text-white",
    },
  },
];

export default function HomePage() {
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
    clearPortalSession();
  }

  function signOutPatient() {
    clearPatientSession();
  }

  return (
    <>
      <a
        href="#main"
        className="absolute left-4 top-4 z-50 -translate-y-24 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 shadow-lg transition motion-reduce:transition-none focus:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      >
        {t("a11y.skipToContent")}
      </a>
      <main id="main" className="min-h-screen bg-background text-ink">
        <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className="flex items-center gap-3 transition motion-reduce:transition-none hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-lg shadow-blue-200">
                Q
              </div>
              <div>
                <p className="text-lg font-extrabold tracking-tight">QueueLess</p>
                <p className="hidden text-[11px] font-semibold uppercase tracking-widest text-ink-subtle sm:block">
                  {t("brand.tagline")}
                </p>
              </div>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/clinic-2d" className="whitespace-nowrap text-sm font-bold text-teal-800">Bản đồ 2D</Link>
              <Link
                href="/opds"
                className="py-1 text-xs font-semibold text-ink-muted transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hidden sm:inline"
              >
                {t("nav.liveOpds")}
              </Link>
              <Link
                href="/check-token"
                className="py-1 text-xs font-semibold text-blue-600 transition motion-reduce:transition-none hover:text-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hidden sm:inline"
              >
                {t("nav.checkToken")}
              </Link>
              <LanguageSwitcher />
            </div>
          </nav>
        </header>

        <div className="mx-auto max-w-5xl px-6 py-10">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              {t("sections.kicker")}
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
              {t("sections.title")}
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-ink-subtle">
              {t("sections.subtitle")}
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {SECTIONS.map((section) => {
              const isPortalCard = section.key !== "patient";
              const role = isPortalCard ? (section.key as PortalRole) : null;
              const signedInPortal = role && activePortal?.role === role;
              const signedInPatient = section.key === "patient" && Boolean(activePatient);

              return (
                <section
                  key={section.key}
                  className="flex flex-col rounded-3xl border border-border bg-surface p-6 shadow-sm shadow-slate-200/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      aria-hidden="true"
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${section.accent.badge}`}
                    >
                      {section.badge}
                    </div>

                    {signedInPortal && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
                        {t("sections.signedInAs", { name: displayLabel(activePortal?.name || role) })}
                      </span>
                    )}
                    {signedInPatient && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-success">
                        {t("sections.patientSignedIn", { phone: activePatient?.phone || "" })}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-xl font-extrabold tracking-tight text-slate-950">
                    {t(section.titleKey)}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-ink-subtle">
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

                  <div className="mt-5 flex flex-col gap-2">
                    {section.key === "patient" ? (
                      activePatient ? (
                        <>
                          <button
                            type="button"
                            onClick={openPatientQueue}
                            disabled={busy}
                            className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {busy ? t("common.loading") : t("sections.patientContinue")}
                          </button>
                          <button
                            type="button"
                            onClick={signOutPatient}
                            aria-label={`${t("login.signOut")}: ${t("sections.patient.title")}`}
                            className="rounded-xl border border-border px-5 py-2.5 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          >
                            {t("login.signOut")}
                          </button>
                        </>
                      ) : (
                        <>
                          <Link
                            href="/login/patient"
                            className="rounded-xl bg-primary px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {t("sections.patient.cta")}
                          </Link>
                          <Link
                            href="/check-token"
                            className="rounded-xl border border-border px-5 py-2.5 text-center text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-emerald-300 hover:text-success focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {t("sections.patient.secondary")}
                          </Link>
                        </>
                      )
                    ) : signedInPortal && role ? (
                      <>
                        <Link
                          href={ROLE_ROUTES[role]}
                          className="rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("sections.continue")}
                        </Link>
                        <button
                          type="button"
                          onClick={signOutPortal}
                          aria-label={`${t("login.signOut")}: ${t(section.titleKey)}`}
                          className="rounded-xl border border-border px-5 py-2.5 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t("login.signOut")}
                        </button>
                      </>
                    ) : (
                      <Link
                        href={role ? LOGIN_ROUTES[role] : "/login/patient"}
                        className="rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        {t(
                          section.key === "reception" ? "sections.reception.cta" : section.key === "staff"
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

          <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-5 text-ink-subtle">
            {t("sections.issuedNote")}
          </p>

          <p className="mt-3 text-center text-xs">
            <Link
              href="/privacy"
              className="inline-block py-1 font-semibold text-ink-subtle underline transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("features.privacy.title")}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}

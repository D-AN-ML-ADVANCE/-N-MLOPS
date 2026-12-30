"use client";
import VisitHistory from '@/components/VisitHistory';
import AccessHelp from "@/components/AccessHelp";
import MyAftercare from "@/components/MyAftercare";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import RegionPicker from "@/components/RegionPicker";
import MyVisit, { useMapVisit } from "./clinic-2d/MyVisit";
import { Clock3, Ticket, Search, ChartColumn, Hospital, MapPin, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";
import {
  ROLE_ROUTES,
  signOutPatientSession,
  signOutPortalSession,
  patientLandingRoute,
  useHydrated,
  usePatientSession,
  usePortalSession,
  type PortalRole,
} from "@/lib/auth";

type PortalCard = {
  key: "patient" | PortalRole;
  icon: LucideIcon;
  titleKey: TranslationKey;
  oneLineKey: TranslationKey;
  ctaKey: TranslationKey;
  href: string;
  accent: { badge: string; edge: string };
};

const PORTALS: PortalCard[] = [
  {
    key: "patient",
    icon: UserRound,
    titleKey: "sections.patient.title",
    oneLineKey: "portals.patient.oneLine",
    ctaKey: "sections.patient.cta",
    href: "/login/patient",
    accent: {
      badge: "bg-emerald-100 text-success",
      edge: "border-t-emerald-600",
    },
  },
  {
    key: "staff",
    icon: Stethoscope,
    titleKey: "sections.staff.title",
    oneLineKey: "portals.staff.oneLine",
    ctaKey: "sections.staff.cta",
    href: "/login/staff",
    accent: {
      badge: "bg-blue-100 text-info",
      edge: "border-t-blue-600",
    },
  },
  {
    key: "hospital",
    icon: Hospital,
    titleKey: "sections.hospital.title",
    oneLineKey: "portals.hospital.oneLine",
    ctaKey: "sections.hospital.cta",
    href: "/login/hospital",
    accent: {
      badge: "bg-violet-100 text-violet-700",
      edge: "border-t-violet-600",
    },
  },
  {
    key: "admin",
    icon: ChartColumn,
    titleKey: "sections.admin.title",
    oneLineKey: "portals.admin.oneLine",
    ctaKey: "sections.admin.cta",
    href: "/login/admin",
    accent: {
      badge: "bg-slate-900 text-white",
      edge: "border-t-slate-500",
    },
  },
];

const STEPS: readonly {
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}[] = [
  { titleKey: "landing.step1.title", bodyKey: "landing.step1.body" },
  { titleKey: "landing.step2.title", bodyKey: "landing.step2.body" },
  { titleKey: "landing.step3.title", bodyKey: "landing.step3.body" },
];

export default function HomePage() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const hydrated = useHydrated();
  const portalSession = usePortalSession();
  const patientSession = usePatientSession();
  const visit = useMapVisit();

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

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-background text-ink">
        <header className="border-b border-border bg-surface/90 backdrop-blur-xl">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className="flex min-h-11 min-w-0 items-center gap-2 transition motion-reduce:transition-none hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:gap-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-sm">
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
              <LanguageSwitcher />
            </div>
          </nav>
        </header>

        <div className="mx-auto max-w-5xl px-4 pb-8 sm:px-6">
          <RegionPicker />
          <MyVisit model={visit} onLocate={id => router.push(`/clinic-2d?room=${encodeURIComponent(id)}`)} />
          <section className="mt-2 grid items-center gap-5 rounded-3xl border border-border bg-surface p-4 shadow-sm sm:p-6 md:grid-cols-[1fr_42%] lg:gap-8 lg:p-8">
            <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              {t("landing.kicker")}
            </p>
            <h1 className="mt-2 text-2xl font-black leading-[1.15] tracking-tight text-ink sm:text-4xl">
              {t("landing.title")}
            </h1>
            <p className="mt-2 text-sm leading-6 text-ink-muted sm:mt-3 sm:text-body">
              {t("landing.subtitle")}
            </p>

            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 [&>a]:min-h-16 [&>a]:flex-col [&>a]:text-center [&>a]:leading-snug md:[&>a]:min-h-20">
              <Link
                href={visit?.selected ? `/queue/${visit.selected.id}` : visit?.choices.length ? "/register?visits=1" : "/verify"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold bg-primary text-white hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Ticket size={22} aria-hidden />
                {visit?.choices.length ? t("sections.patientContinue") : t("landing.primaryCta")}
              </Link>
              <Link
                href="/check-token"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold border border-border bg-surface text-ink hover:border-border-strong focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Search size={21} aria-hidden />
                {t("nav.checkToken")}
              </Link>
              <Link
                href="/clinic-2d"
                prefetch={false}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 sm:px-4 focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <MapPin size={18} aria-hidden="true" className="shrink-0" />
                <span>{t("clinic.mapLink")} · 3D</span>
              </Link>
              <Link
                href="/opds"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold border border-border bg-surface text-ink hover:border-border-strong focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <Clock3 size={21} aria-hidden />
                {t("landing.liveBoardLink")}
              </Link>
            </div>
          </section>

          {activePatient && <><VisitHistory/><MyAftercare /></>}
          <section aria-labelledby="portals-heading" className="mt-6 sm:mt-8">
            <h2
              id="portals-heading"
              className="text-base font-extrabold tracking-tight text-ink"
            >
              {t("portals.title")}
            </h2>

            <div className="mt-3 grid min-[380px]:grid-cols-2 gap-3 sm:mt-4 lg:grid-cols-4">
              {PORTALS.map((portal) => {
                const isPortalCard = portal.key !== "patient";
                const role = isPortalCard ? (portal.key as PortalRole) : null;
                const signedInPortal = role && activePortal?.role === role;
                const signedInPatient = portal.key === "patient" && Boolean(activePatient);

                return (
                  <section
                    key={portal.key}
                    className={`flex min-w-0 flex-col rounded-2xl border border-border border-t-4 bg-surface p-3 shadow-sm sm:p-4 ${portal.accent.edge}`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        aria-hidden="true"
                        className={`flex h-8 w-8 shrink-0 max-[359px]:hidden items-center justify-center rounded-xl text-base ${portal.accent.badge}`}
                      >
                        <portal.icon size={20} />
                      </div>
                      <h3 className="min-w-0 [overflow-wrap:anywhere] text-base font-extrabold leading-tight tracking-tight text-ink">
                        {t(portal.titleKey)}
                      </h3>
                    </div>

                    <p className="mt-2 text-sm leading-5 text-ink-muted">
                      {t(portal.oneLineKey)}
                    </p>

                    {(signedInPortal || signedInPatient) && (
                      <p className="mt-2 truncate rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-success">
                        {signedInPortal
                          ? t("sections.signedInAs", { name: activePortal?.name || role || "" })
                          : t("sections.patientSignedIn", { phone: `•••• ${activePatient?.phone.slice(-4) ?? ""}` })}
                      </p>
                    )}

                    <div className="mt-auto flex flex-col gap-2 pt-3">
                      {portal.key === "patient" ? (
                        activePatient ? (
                          <>
                            <button
                              type="button"
                              onClick={openPatientQueue}
                              disabled={busy}
                              className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                            >
                              {busy ? t("common.loading") : t("sections.patientContinue")}
                            </button>
                            <button
                              type="button"
                              onClick={signOutPatientSession}
                              aria-label={`${t("login.signOut")}: ${t("sections.patient.title")}`}
                              className="flex min-h-11 items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {t("login.signOut")}
                            </button>
                          </>
                        ) : (
                          <Link
                            href="/login/patient"
                            className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-1 py-2 text-center text-xs font-bold text-white shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {t("sections.patient.cta")}
                          </Link>
                        )
                      ) : signedInPortal && role ? (
                        <>
                          <Link
                            href={ROLE_ROUTES[role]}
                            className="flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface-muted px-1 py-2 text-center text-sm font-bold text-ink transition motion-reduce:transition-none hover:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          >
                            {t("sections.continue")}
                          </Link>
                          <button
                            type="button"
                            onClick={signOutPortalSession}
                            aria-label={`${t("login.signOut")}: ${t(portal.titleKey)}`}
                            className="flex min-h-11 items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          >
                            {t("login.signOut")}
                          </button>
                        </>
                      ) : (
                        <Link
                          href={portal.href}
                          className="flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface-muted px-1 py-2 text-center text-sm font-bold text-ink transition motion-reduce:transition-none hover:border-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {t(portal.ctaKey)}
                        </Link>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
            <div className="mt-3"><AccessHelp home /></div>
            <div className="mt-2 text-center">
              <Link
                href="/sections"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold text-blue-700 underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {t("landing.secondaryCta")}
              </Link>
            </div>
          </section>

          <section aria-labelledby="how-heading" className="mt-6 sm:mt-8">
            <h2
              id="how-heading"
              className="text-center text-xl font-black tracking-tight text-ink sm:text-2xl"
            >
              {t("landing.howTitle")}
            </h2>

            <ol className="mt-4 grid gap-3 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.titleKey} className="panel p-4 sm:p-5">
                  <span className="text-xs font-black tracking-wider text-blue-600">
                    {t("how.stepLabel", { number: String(index + 1).padStart(2, "0") })}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-ink">
                    {t(step.titleKey)}
                  </h3>
                  <p className="mt-1 text-xs leading-6 text-ink-muted">
                    {t(step.bodyKey)}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-5 text-ink-muted">
            {t("sections.issuedNote")}
          </p>

          <p className="mt-3 text-center text-xs">
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center py-1 font-semibold text-ink-subtle underline transition motion-reduce:transition-none hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {t("features.privacy.title")}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}

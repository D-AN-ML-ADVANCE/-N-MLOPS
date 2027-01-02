"use client";
import dynamic from "next/dynamic";
import AccessHelp from "@/components/AccessHelp";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import RegionPicker from "@/components/RegionPicker";
import { useMapVisit } from "./clinic-2d/useMapVisit";
import { Clock3, Ticket, Search, ChartColumn, Hospital, MapPin, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { patientEmailOnly, useI18n, type TranslationKey } from "@/lib/i18n";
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

const MyVisit = dynamic(() => import("./clinic-2d/MyVisit"));
const VisitHistory = dynamic(() => import("@/components/VisitHistory"));
const MyAftercare = dynamic(() => import("@/components/MyAftercare"));

type PortalCard = {
  key: "patient" | PortalRole;
  icon: LucideIcon;
  titleKey: TranslationKey;
  oneLineKey: TranslationKey;
  ctaKey: TranslationKey;
  href: string;
};

const PORTALS: PortalCard[] = [
  {
    key: "patient",
    icon: UserRound,
    titleKey: "sections.patient.title",
    oneLineKey: "portals.patient.oneLine",
    ctaKey: "sections.patient.cta",
    href: "/login/patient",
  },
  {
    key: "staff",
    icon: Stethoscope,
    titleKey: "sections.staff.title",
    oneLineKey: "portals.staff.oneLine",
    ctaKey: "sections.staff.cta",
    href: "/login/staff",
  },
  {
    key: "hospital",
    icon: Hospital,
    titleKey: "sections.hospital.title",
    oneLineKey: "portals.hospital.oneLine",
    ctaKey: "sections.hospital.cta",
    href: "/login/hospital",
  },
  {
    key: "admin",
    icon: ChartColumn,
    titleKey: "sections.admin.title",
    oneLineKey: "portals.admin.oneLine",
    ctaKey: "sections.admin.cta",
    href: "/login/admin",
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
  const { locale, t } = useI18n();
  const hydrated = useHydrated();
  const portalSession = usePortalSession();
  const patientSession = usePatientSession();
  const visit = useMapVisit();

  const [busy, setBusy] = useState(false);

  // Until the stored sessions are readable (SSR + hydrating render) every card
  // is shown in its signed-out state, so nothing flashes a wrong role.
  const activePortal = hydrated ? portalSession : null;
  const activePatient = hydrated ? patientSession : null;

  const hasVisit = Boolean(activePatient && (visit?.visit || visit?.choices.length || visit?.unavailable));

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
          <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:px-6 sm:py-3">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className="flex min-h-11 min-w-0 items-center gap-2 transition motion-reduce:transition-none hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:gap-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-black text-on-primary shadow-sm">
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

        <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
          <RegionPicker />
          <section className="home-intro mt-3 grid items-center gap-5 rounded-2xl border border-border bg-surface p-4 sm:p-6 md:grid-cols-2 lg:gap-8 lg:p-7">
            {hasVisit ? <div className="min-w-0">
              <h1 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink-muted">
                <Ticket size={18} aria-hidden />{{ vi: "Lượt khám của tôi", en: "My visit", fr: "Ma visite", es: "Mi visita", zh: "我的就诊", hi: "मेरी विज़िट" }[locale]}
              </h1>
              {visit?.visit?.refreshing && <p role="status">{t("common.loading")}</p>}
              <MyVisit home model={visit} onLocate={id => router.push(`/clinic-2d?room=${encodeURIComponent(id)}`)} />
            </div> : <div>
              <p className="text-xs font-bold uppercase tracking-widest text-info">
                {t("landing.kicker")}
              </p>
              <h1 className="mt-2 text-2xl font-black leading-[1.15] tracking-tight text-ink sm:text-4xl">
                {t("landing.title")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-ink-muted sm:mt-3 sm:text-body">
                {t("landing.subtitle")}
              </p>
            </div>}
            <div className="grid min-w-0 grid-cols-1 gap-2 min-[380px]:grid-cols-3 sm:gap-3">
              {visit?.visit?.refreshing ? null : <Link
                href={visit?.selected ? `/queue/${visit.selected.id}` : visit?.choices.length ? "/register?visits=1" : "/verify"}
                className="col-span-full flex min-h-14 items-center justify-center gap-3 rounded-xl px-3 py-3 text-center text-base font-bold bg-primary text-on-primary hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Ticket size={22} aria-hidden />
                {visit?.choices.length ? t("sections.patientContinue") : t("landing.primaryCta")}
              </Link>}
              <Link
                href="/check-token"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted px-2 py-3 text-center text-sm font-semibold leading-snug hover:border-primary focus-visible:ring-2 focus-visible:ring-focus min-[380px]:flex-col [&>svg]:text-info"
              >
                <Search size={21} aria-hidden />
                {t("nav.checkToken")}
              </Link>
              <Link
                href="/clinic-2d"
                prefetch={false}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted px-2 py-3 text-center text-sm font-semibold leading-snug hover:border-primary focus-visible:ring-2 focus-visible:ring-focus min-[380px]:flex-col [&>svg]:text-info"
              >
                <MapPin size={18} aria-hidden="true" className="shrink-0" />
                <span>{t("clinic.mapLink")} · 3D</span>
              </Link>
              <Link
                href="/opds"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted px-2 py-3 text-center text-sm font-semibold leading-snug hover:border-primary focus-visible:ring-2 focus-visible:ring-focus min-[380px]:flex-col [&>svg]:text-info"
              >
                <Clock3 size={21} aria-hidden />
                {t("landing.liveBoardLink")}
              </Link>
            </div>
          </section>

          {activePatient && <div className="mt-3 grid items-start gap-3 sm:grid-cols-2 [&>section]:my-0 [&>section]:min-w-0 [&>section>button]:min-h-12">
            <VisitHistory />
            <MyAftercare />
          </div>}
          <section aria-labelledby="portals-heading" className="mt-6 sm:mt-8">
            <h2
              id="portals-heading"
              className="text-lg font-extrabold tracking-tight text-ink"
            >
              {t("portals.title")}
            </h2>

            <div className="mt-3 grid gap-3 min-[560px]:grid-cols-2 sm:mt-4 sm:gap-4 min-[1080px]:grid-cols-4">
              {PORTALS.map((portal) => {
                const isPortalCard = portal.key !== "patient";
                const role = isPortalCard ? (portal.key as PortalRole) : null;
                const signedInPortal = role && activePortal?.role === role;
                const signedInPatient = portal.key === "patient" && Boolean(activePatient);

                return (
                  <section
                    key={portal.key}
                    className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-sm focus-within:border-primary hover:border-border-strong"
                  >
                    <div className="flex items-center gap-2">
                      <div
                        aria-hidden="true"
                        className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info-surface text-info"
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
                      <p className="mt-2 [overflow-wrap:anywhere] rounded-lg border border-success-border bg-success-surface px-2 py-0.5 text-[11px] font-bold text-success">
                        {signedInPortal
                          ? t("sections.signedInAs", { name: activePortal?.name || role || "" })
                          : t("sections.patientSignedIn", patientEmailOnly ? undefined : { phone: `•••• ${activePatient?.phone.slice(-4) ?? ""}` })}
                      </p>
                    )}

                    <div className="mt-auto grid gap-2 pt-4 min-[560px]:max-[1079px]:has-[button+button]:grid-cols-2">
                      {portal.key === "patient" ? (
                        activePatient ? (
                          <>
                            <button
                              type="button"
                              onClick={openPatientQueue}
                              disabled={busy}
                              className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-bold text-on-primary shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                            >
                              {busy ? t("common.loading") : t("sections.patientContinue")}
                            </button>
                            <button
                              type="button"
                              onClick={signOutPatientSession}
                              aria-label={`${t("login.signOut")}: ${t("sections.patient.title")}`}
                              className="flex min-h-11 items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                            >
                              {t("login.signOut")}
                            </button>
                          </>
                        ) : (
                          <Link
                            prefetch={false} href="/login/patient"
                            className="flex min-h-11 items-center justify-center rounded-lg bg-primary px-1 py-2 text-center text-sm font-bold text-on-primary shadow-sm transition motion-reduce:transition-none hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          >
                            {t("sections.patient.cta")}
                          </Link>
                        )
                      ) : signedInPortal && role ? (
                        <>
                          <Link
                            prefetch={false} href={ROLE_ROUTES[role]}
                            className="flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface-muted px-1 py-2 text-center text-sm font-bold text-ink transition motion-reduce:transition-none hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          >
                            {t("sections.continue")}
                          </Link>
                          <button
                            type="button"
                            onClick={signOutPortalSession}
                            aria-label={`${t("login.signOut")}: ${t(portal.titleKey)}`}
                            className="flex min-h-11 items-center justify-center rounded-lg border border-border px-3 py-2 text-xs font-bold text-ink-muted transition motion-reduce:transition-none hover:border-border-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          >
                            {t("login.signOut")}
                          </button>
                        </>
                      ) : (
                        <Link
                          prefetch={false} href={portal.href}
                          className="flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface-muted px-1 py-2 text-center text-sm font-bold text-ink transition motion-reduce:transition-none hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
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
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm font-bold text-info underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-focus"
              >
                {t("landing.secondaryCta")}
              </Link>
            </div>
          </section>

          <section aria-labelledby="how-heading" className="mt-6 sm:mt-8">
            <h2
              id="how-heading"
              className="text-base font-extrabold tracking-tight text-ink"
            >
              {t("landing.howTitle")}
            </h2>

            <ol className="mt-4 grid gap-3 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.titleKey} className="border-t border-border pt-3">
                  <span className="text-xs font-black tracking-wider text-info">
                    {t("how.stepLabel", { number: String(index + 1).padStart(2, "0") })}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-ink">
                    {t(step.titleKey)}
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-ink-muted">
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
              className="inline-flex min-h-11 items-center py-1 font-semibold text-ink-subtle underline transition motion-reduce:transition-none hover:text-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {t("features.privacy.title")}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}

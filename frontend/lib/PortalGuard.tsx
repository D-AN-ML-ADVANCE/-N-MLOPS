"use client";

import { Fragment, useEffect, type ReactNode } from "react";
import DutyGate, { allowed, useDuty } from "./DutyGate";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LOGIN_ROUTES, ROLE_ROUTES, useHydrated, usePortalSession, type PortalRole } from "./auth";
import { useI18n } from "./i18n";

type Access = PortalRole | "roomLoad";

function permits(role: PortalRole, access: Access, path: string) {
  return (role === "admin" && (access !== "staff" || path === "/reception")) || role === access || access === "roomLoad";
}

// Keep the visible links and direct-route checks on the same capability matrix.
const destinations = [
  ["/doctor", "staff", "admin.doctorConsole"],
  ["/reception", "staff", "reception.title"],
  ["/doctor/room", "staff", "doctorRoom.title"],
  ["/reception/twin", "roomLoad", "twin.title"],
  ["/hospital", "hospital", "hospital.title"],
  ["/admin/rooms", "admin", "rooms.title"],
  ["/admin", "admin", "admin.title"],
] as const;

export function PortalNavigation() {
  const session = usePortalSession();
  const path = usePathname();
  const duty = useDuty();
  const { t } = useI18n();
  if (!session) return null;
  return (
    <nav aria-label={t("sections.title")} className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 text-sm">
      <strong className="mr-1 text-ink-muted">{t(`login.role.${session.role}`)}</strong>
      {destinations.map(([href, scope, label]) => permits(session.role, scope, href) && (!duty || allowed(duty.job, href)) && path !== href && (
        <Link key={href} href={href} prefetch={false} className="focus-ring inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-3 font-semibold text-ink hover:border-blue-500">
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}

export default function PortalGuard({ access, children }: { access: Access; children: ReactNode }) {
  const session = usePortalSession();
  const hydrated = useHydrated();
  const router = useRouter();
  const { t } = useI18n();
  const path = usePathname();
  const redirect = !session ? LOGIN_ROUTES[access === "roomLoad" ? "staff" : access]
    : permits(session.role, access, path) ? null : ROLE_ROUTES[session.role];

  useEffect(() => {
    if (hydrated && redirect) router.replace(redirect);
  }, [hydrated, redirect, router]);

  if (!hydrated || !session || redirect) {
    return <main id="main" aria-busy="true" className="p-12 text-center" role="status">{t("common.loading")}</main>;
  }
  // Discard previous operator's data and pending forms on account changes.
  if (session.role === "staff" && access === "staff") return <DutyGate key={session.token}>{children}</DutyGate>;
  return <Fragment key={session.token}>{children}</Fragment>;
}

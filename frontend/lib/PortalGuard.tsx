"use client";

import { useOperationContext, type OperationContext } from "@/components/OperationContext";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LOGIN_ROUTES, ROLE_ROUTES, useHydrated, usePortalSession, type PortalRole } from "./auth";
import { useI18n } from "./i18n";

type Access = PortalRole | "roomLoad";

const Operations = createContext<OperationContext | null>(null);
export const usePortalOperations = () => useContext(Operations);

function permits(role: PortalRole, access: Access, path: string, ops: OperationContext) {
  if (ops.enabled) {
    if (access === "roomLoad") return true;
    if (role !== access) return false;
    if (path === "/doctor/room") {
      return ops.capabilities.some(cap => ["queue", "doctor", "clinical"].includes(cap));
    }
    return true;
  }
  return role === "admin" || role === access || access === "roomLoad";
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
  const { t } = useI18n();
  const ops = usePortalOperations();
  if (!session || !ops) return null;
  return (
    <nav aria-label={t("sections.title")} className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 text-sm">
      <strong className="mr-1 text-ink-muted">{t(`login.role.${session.role}`)}</strong>
      {destinations.map(([href, scope, label]) => permits(session.role, scope, href, ops) && path !== href && (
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
  const ops = useOperationContext();
  const redirect = !session ? LOGIN_ROUTES[access === "roomLoad" ? "staff" : access]
    : !ops || permits(session.role, access, path, ops) ? null : ROLE_ROUTES[session.role];

  useEffect(() => {
    if (hydrated && redirect) router.replace(redirect);
  }, [hydrated, redirect, router]);

  if (hydrated && session && ops === null) {
    return <main id="main" role="alert" className="p-12 text-center">
      {t("hospital.errorLoad")} <button type="button" className="min-h-11 underline" onClick={() => window.location.reload()}>{t("common.retry")}</button>
    </main>;
  }
  if (!hydrated || !session || redirect || !ops) {
    return <main id="main" aria-busy="true" className="p-12 text-center" role="status">{t("common.loading")}</main>;
  }
  // Discard previous operator's data and pending forms on account changes.
  return <Operations.Provider key={session.token + JSON.stringify(ops)} value={ops}>{children}</Operations.Provider>;
}

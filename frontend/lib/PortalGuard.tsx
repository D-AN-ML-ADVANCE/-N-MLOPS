"use client";

import { useOperationContext, type OperationContext } from "@/components/OperationContext";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { Activity, Building2, CalendarDays, ChartColumn, ClipboardList, DoorOpen, Stethoscope } from "lucide-react";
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

const icons = {
  "/doctor": Stethoscope, "/reception": ClipboardList, "/doctor/room": DoorOpen,
  "/reception/twin": Activity, "/hospital": Building2, "/admin/rooms": CalendarDays, "/admin": ChartColumn,
};

export function PortalNavigation() {
  const session = usePortalSession();
  const path = usePathname();
  const { t } = useI18n();
  const ops = usePortalOperations();
  if (!session || !ops) return null;
  const visible = destinations.filter(([href, scope]) => permits(session.role, scope, href, ops));
  const item = "last:odd:col-span-2 sm:last:odd:col-span-1 focus-ring flex min-h-11 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 font-semibold leading-snug [overflow-wrap:anywhere]";
  return (
    <nav aria-label={t("sections.title")} className="mx-auto max-w-7xl px-3 py-3 text-sm sm:px-6 print:hidden">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {visible.map(([href, , label]) => {
          const Icon = icons[href];
          const content = <><Icon size={17} className="shrink-0" aria-hidden /><span>{t(label).replace(/\s*→$/, "")}</span></>;
          return path === href
            ? <span key={href} aria-current="page" className={item + " border-primary bg-primary text-on-primary"}>{content}</span>
            : <Link key={href} href={href} prefetch={false} className={item + " border-border bg-surface text-ink hover:border-info hover:bg-info-surface"}>{content}</Link>;
        })}
      </div>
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

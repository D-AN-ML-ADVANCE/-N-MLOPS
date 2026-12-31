"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LogIn, LogOut, Users } from "lucide-react";
import { signOutPatientSession, signOutPortalSession, usePatientSession, usePortalSession, watchOtherTabs } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export default function SessionBar({ fullscreen = false }: { fullscreen?: boolean }) {
  const patient = usePatientSession();
  const portal = usePortalSession();
  const path = usePathname();
  const { t } = useI18n();
  useEffect(() => fullscreen ? undefined : watchOtherTabs(), [fullscreen]);

  const active = Boolean(patient || portal);
  function exit(kind: "patient" | "portal") {
    if (kind === "patient") signOutPatientSession();
    else signOutPortalSession();
    window.location.replace("/sections");
  }

  const action = "focus-ring inline-flex items-center gap-1.5 min-h-11 rounded-lg px-2 hover:bg-blue-50 hover:text-blue-900";
  return (
    <div data-session-bar className="shrink-0 border-b border-border bg-surface text-xs font-semibold text-ink sm:text-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-x-2 px-2 sm:px-5">
        {patient && <button type="button" className={action} onClick={() => exit("patient")}>
          <LogOut size={15} aria-hidden />{t("login.signOut")}: {t("sections.patient.title")} · •••{patient.phone.slice(-3)}
        </button>}
        {portal && <button type="button" className={action} onClick={() => exit("portal")}>
          <LogOut size={15} aria-hidden />{t("login.signOut")}: {t(`login.role.${portal.role}`)}
        </button>}
        {path !== "/sections" && <Link prefetch={false} href="/sections" className={action + " text-blue-700 dark:text-blue-300"}>
          {active ? <Users size={16} aria-hidden /> : <LogIn size={16} aria-hidden />}
          {active ? t("sections.title") : t("login.submit")}
        </Link>}
      </div>
    </div>
  );
}

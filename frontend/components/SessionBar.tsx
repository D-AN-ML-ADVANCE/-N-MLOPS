"use client";

import { openDirectory } from "@/app/clinic-2d/RoomDirectory";
import { profileTitle } from "@/app/profile/title";
import ThemePicker from "./ThemePicker";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LogIn, LogOut, Users } from "lucide-react";
import { signOutPatientSession, signOutPortalSession, usePatientSession, usePortalSession, watchOtherTabs } from "@/lib/auth";
import { patientEmailOnly, useI18n } from "@/lib/i18n";

export default function SessionBar({ fullscreen = false }: { fullscreen?: boolean }) {
  const patient = usePatientSession();
  const portal = usePortalSession();
  const path = usePathname();
  const { t, locale } = useI18n();
  useEffect(() => fullscreen ? undefined : watchOtherTabs(), [fullscreen]);

  const active = Boolean(patient || portal);
  function exit(kind: "patient" | "portal") {
    if (kind === "patient") signOutPatientSession();
    else signOutPortalSession();
    window.location.replace("/sections");
  }

  const action = "focus-ring inline-flex items-center gap-1.5 min-h-11 rounded-xl px-2.5 hover:bg-surface-muted focus-visible:bg-surface-muted";
  return (
    <div data-session-bar className="print:hidden shrink-0 border-b border-border bg-surface text-xs font-semibold text-ink sm:text-sm">
      {!fullscreen && path === "/clinic-2d/classic" && (
        <a
          lang={locale}
          href="#clinic-room-list"
          onClick={event => { event.preventDefault(); openDirectory(); }}
          className="skip-link focus-ring absolute left-4 top-4 z-50 inline-flex min-h-11 -translate-y-24 items-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow transition-transform motion-reduce:transition-none focus:translate-y-0"
        >
          {t("clinic.skipRoomList")}
        </a>
      )}
      <div className={`mx-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 py-1 ${path === "/" ? "max-w-5xl px-4 sm:px-6" : "max-w-7xl px-2 sm:px-5"}`}>
        {patient && <Link prefetch={false} href="/profile?as=patient" className={action}>
          {profileTitle[locale]}: {t("sections.patient.title")}
        </Link>}
        {patient && <button type="button" className={action} onClick={() => exit("patient")}>
          <LogOut size={15} aria-hidden />{t("login.signOut")}: {t("sections.patient.title")}{!patientEmailOnly && ` · •••${patient.phone.slice(-3)}`}
        </button>}
        {portal && <Link prefetch={false} href="/profile?as=portal" className={action}>
          {profileTitle[locale]}: {t(`login.role.${portal.role}`)}
        </Link>}
        {portal && <button type="button" className={action} onClick={() => exit("portal")}>
          <LogOut size={15} aria-hidden />{t("login.signOut")}: {t(`login.role.${portal.role}`)}
        </button>}
        {path !== "/sections" && <Link prefetch={false} href="/sections" className={action + " bg-info-surface text-info"}>
          {active ? <Users size={16} aria-hidden /> : <LogIn size={16} aria-hidden />}
          {active ? t("sections.title") : t("login.submit")}
        </Link>}
        <ThemePicker locale={locale} />
      </div>
    </div>
  );
}

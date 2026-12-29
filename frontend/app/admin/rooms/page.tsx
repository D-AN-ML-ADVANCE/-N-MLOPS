"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import RoomShifts from "../RoomShifts";
import SkipLink from "@/components/SkipLink";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

/**
 * Admin dispatch setup (UC05/UC09 minimal): mount point for RoomShifts.
 * The legacy /admin dashboard is untouched; this route wraps the standalone
 * shifts component with the same staff gate the other portals use.
 */
export default function AdminRoomsPage() {
  const router = useRouter();
  const session = usePortalSession();
  const hydrated = useHydrated();
  const { t } = useI18n();
  const authorized =
    hydrated && Boolean(session) && (session?.role === "admin" || session?.role === "staff");

  useEffect(() => {
    if (hydrated && !authorized) router.replace("/login/staff");
  }, [hydrated, authorized, router]);

  return (
    <>
      <SkipLink />
      <main
        id="main"
        className="min-h-screen bg-[#f8fafc] text-ink"
        aria-busy={!authorized || undefined}
      >
      {!authorized ? (
        <>
        <h1 className="sr-only">{t("rooms.title")}</h1>
        <p
          role="status"
          aria-live="polite"
          className="mx-auto max-w-7xl px-6 py-16 text-center text-sm font-semibold"
        >
          {t("rooms.loadingRooms")}
        </p>
        </>
      ) : (
        <>
        <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
                {t("rooms.kicker")}
              </p>
              <h1 className="text-lg font-black text-slate-950">{t("rooms.title")}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-subtle">
              <Link href="/reception" className="inline-flex min-h-11 items-center hover:text-blue-600">
                {t("rooms.navReception")}
              </Link>
              <Link href="/reception/twin" className="inline-flex min-h-11 items-center hover:text-blue-600">
                {t("rooms.navTwin")}
              </Link>
              <button
                type="button"
                onClick={() => {
                  clearPortalSession();
                  router.replace("/login/staff");
                }}
                className="inline-flex min-h-11 items-center hover:text-rose-600"
              >
                {t("login.signOut")}
              </button>
              <LanguageSwitcher />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl px-6 py-8">
          <RoomShifts />
        </div>
        </>
      )}
      </main>
    </>
  );
}

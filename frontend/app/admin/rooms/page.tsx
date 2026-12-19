"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import RoomShifts from "../RoomShifts";
import SkipLink from "@/components/SkipLink";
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

  if (hydrated && (!session || (session.role !== "admin" && session.role !== "staff"))) {
    router.replace("/login/staff");
    return null;
  }

  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f8fafc] text-ink">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              {t("rooms.kicker")}
            </p>
            <h1 className="text-lg font-black text-slate-950">{t("rooms.title")}</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-ink-subtle">
            <Link href="/reception" className="hover:text-blue-600">
              {t("rooms.navReception")}
            </Link>
            <Link href="/reception/twin" className="hover:text-blue-600">
              {t("rooms.navTwin")}
            </Link>
            <button
              onClick={() => {
                clearPortalSession();
                router.replace("/login/staff");
              }}
              className="hover:text-rose-600"
            >
              {t("login.signOut")}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <RoomShifts />
      </div>
      </main>
    </>
  );
}

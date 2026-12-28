"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import RoomShifts from "../RoomShifts";
import { clearPortalSession, useHydrated, usePortalSession } from "@/lib/auth";

/**
 * Admin dispatch setup (UC05/UC09 minimal): mount point for RoomShifts.
 * The legacy /admin dashboard is untouched; this route wraps the standalone
 * shifts component with the same staff gate the other portals use.
 */
export default function AdminRoomsPage() {
  const router = useRouter();
  const session = usePortalSession();
  const hydrated = useHydrated();

  if (hydrated && (!session || (session.role !== "admin" && session.role !== "staff"))) {
    router.replace("/login/staff");
    return null;
  }

  return (
    <main className="min-h-screen bg-[#f8fafc] text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
              Admin · dispatch setup
            </p>
            <h1 className="text-lg font-black text-slate-950">Rooms &amp; shifts</h1>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
            <Link href="/reception" className="hover:text-blue-600">
              Reception desk ↗
            </Link>
            <Link href="/reception/twin" className="hover:text-blue-600">
              Coordination map ↗
            </Link>
            <button
              onClick={() => {
                clearPortalSession();
                router.replace("/login/staff");
              }}
              className="hover:text-rose-600"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <RoomShifts />
      </div>
    </main>
  );
}

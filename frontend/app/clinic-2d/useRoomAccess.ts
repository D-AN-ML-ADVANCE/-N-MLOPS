import { useEffect, useState } from "react";
import { portalFetch, usePortalSession, type PortalSession } from "@/lib/auth";

// Patient mode takes precedence on shared devices. Never union independent identities.
export function useRoomAccess(patientMode: boolean) {
  const portal = usePortalSession();
  const owner = patientMode ? null : portal;
  const [snapshot, set] = useState<{
    owner: PortalSession;
    rooms: string[];
  } | null>(null);
  useEffect(() => {
    if (!owner) return;
    let controller: AbortController | undefined, timer: number | undefined;
    function stop() {
      controller?.abort();
      window.clearTimeout(timer);
    }
    async function sync() {
      stop();
      if (!owner || document.hidden || !navigator.onLine) {
        set(null);
        return;
      }
      controller = new AbortController();
      const { signal } = controller;
      try {
        const res = await portalFetch("/auth/map-access", {
          cache: "no-store",
          signal,
        });
        const data = res.ok ? await res.json() : null;
        if (!signal.aborted)
          set(
            data?.role === owner.role &&
              Array.isArray(data.rooms) &&
              data.rooms.every(
                (code: unknown) =>
                  typeof code === "string" &&
                  /^(P[0-7]0[1-6]|[BC](0[1-9]|[12][0-9]|3[0-6]))$/.test(code),
              )
              ? { owner, rooms: data.rooms }
              : null,
          );
      } catch {
        if (!signal.aborted) set(null);
      }
      if (!signal.aborted) timer = window.setTimeout(sync, 15000);
    }
    const reset = () => {
      set(null);
      void sync();
    };
    void sync();
    window.addEventListener("online", reset);
    window.addEventListener("offline", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      stop();
      window.removeEventListener("online", reset);
      window.removeEventListener("offline", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [owner]);
  return owner && snapshot?.owner === owner ? snapshot.rooms : null;
}

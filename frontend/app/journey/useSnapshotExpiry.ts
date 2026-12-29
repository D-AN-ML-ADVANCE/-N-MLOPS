import { useEffect, useState } from "react";
import type { FailureState } from "@/lib/fetch-state";

// Allow three missed 8s polls. Reconnecting alone cannot validate old directions.
export function useSnapshotExpiry(updated?: Date | null, enabled = true) {
  const [expired, setExpired] = useState<{ stamp: Date; failure: FailureState } | null>(null);
  useEffect(() => {
    if (!updated || !enabled) return;
    const offline = () => setExpired({ stamp: updated, failure: {
      kind: "offline", titleKey: "state.offlineTitle", bodyKey: "state.offlineBody",
    } });
    const check = () => {
      if (!navigator.onLine) offline();
      else if (Date.now() - updated.getTime() >= 24000) {
        setExpired({ stamp: updated, failure: {
          kind: "timeout", titleKey: "state.staleTitle", bodyKey: "state.timeoutBody",
        } });
      }
    };
    check();
    const timer = setTimeout(check, Math.max(0, updated.getTime() + 24001 - Date.now()));
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", check);
    };
  }, [updated, enabled]);
  return enabled && expired && expired.stamp === updated ? expired.failure : null;
}

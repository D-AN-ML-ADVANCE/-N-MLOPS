"use client";

import { useSyncExternalStore } from "react";

// The selected country is a display preference, not a hospital or authentication scope.
export const REGIONS = [
  { code: "IN", dial: "+91", zone: "Asia/Kolkata" },
  { code: "VN", dial: "+84", zone: "Asia/Ho_Chi_Minh" },
  { code: "US", dial: "+1", zone: "America/New_York" },
  { code: "CA", dial: "+1", zone: "America/Toronto" },
  { code: "GB", dial: "+44", zone: "Europe/London" },
  { code: "FR", dial: "+33", zone: "Europe/Paris" },
  { code: "ES", dial: "+34", zone: "Europe/Madrid" },
  { code: "CN", dial: "+86", zone: "Asia/Shanghai" },
  { code: "SG", dial: "+65", zone: "Asia/Singapore" },
  { code: "JP", dial: "+81", zone: "Asia/Tokyo" },
  { code: "KR", dial: "+82", zone: "Asia/Seoul" },
  { code: "AU", dial: "+61", zone: "Australia/Sydney" },
  { code: "DE", dial: "+49", zone: "Europe/Berlin" },
  { code: "PH", dial: "+63", zone: "Asia/Manila" },
  { code: "TH", dial: "+66", zone: "Asia/Bangkok" },
  { code: "ID", dial: "+62", zone: "Asia/Jakarta" },
  { code: "BR", dial: "+55", zone: "America/Sao_Paulo" },
  { code: "MX", dial: "+52", zone: "America/Mexico_City" },
];

const labels = new Map<string, Intl.DisplayNames>();
export function regionName(code: string, locale: string) {
  if (!Intl.DisplayNames) return code;
  if (!labels.has(locale)) labels.set(locale, new Intl.DisplayNames(locale, { type: "region" }));
  return labels.get(locale)?.of(code) ?? code;
}

const key = "queueless.region";
let memory: string | undefined;
function read() {
  let code = memory;
  try { code ??= localStorage.getItem(key) ?? undefined; } catch { /* Private mode */ }
  return REGIONS.find(region => region.code === code) ?? REGIONS[0];
}
function subscribe(update: () => void) {
  function sync(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    memory = undefined;
    update();
  }
  window.addEventListener("storage", sync);
  window.addEventListener(key, update);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(key, update);
  };
}
function setRegion(code: string) {
  if (!REGIONS.some(region => region.code === code)) return;
  memory = code;
  try { localStorage.setItem(key, code); } catch { /* This tab only. */ }
  window.dispatchEvent(new Event(key));
}
export function useRegion() {
  const region = useSyncExternalStore(subscribe, read, () => REGIONS[0]);
  return { region, setRegion };
}

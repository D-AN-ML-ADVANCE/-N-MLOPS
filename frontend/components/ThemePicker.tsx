"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";

const labels = {
  vi: ["Giao diện", "Hệ thống", "Sáng", "Tối"],
  en: ["Theme", "System", "Light", "Dark"],
  es: ["Tema", "Sistema", "Claro", "Oscuro"],
  fr: ["Thème", "Système", "Clair", "Sombre"],
  hi: ["थीम", "सिस्टम", "हल्की", "गहरी"],
  zh: ["主题", "跟随系统", "浅色", "深色"],
} satisfies Record<Locale, string[]>;
const key = "ql.theme";
const modes = ["system", "light", "dark"] as const;
const subscribers = new Set<() => void>();
const initial = () => "system";
const current = () => document.documentElement.dataset.preference || "system";

function apply(value: string | null) {
  const mode = value === "dark" || value === "light" ? value : "system";
  const root = document.documentElement;
  root.dataset.preference = mode;
  root.dataset.theme = mode === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : mode;
  subscribers.forEach(notify => notify());
}
function subscribe(notify: () => void) {
  subscribers.add(notify);
  const query = matchMedia("(prefers-color-scheme: dark)");
  const sync = () => apply(current());
  const storage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  };
  query.addEventListener("change", sync);
  window.addEventListener("storage", storage);
  if (!document.documentElement.dataset.preference) {
    try { apply(localStorage.getItem(key)); } catch { sync(); }
  } else sync();
  return () => {
    subscribers.delete(notify);
    query.removeEventListener("change", sync);
    window.removeEventListener("storage", storage);
  };
}

export default function ThemePicker({ locale }: { locale: Locale }) {
  const mode = useSyncExternalStore(subscribe, current, initial);
  const text = labels[locale];
  const Icon = mode === "system" ? Monitor : mode === "light" ? Sun : Moon;
  return (
    <label className="relative inline-flex min-w-0 items-center">
      <Icon className="pointer-events-none absolute left-3 text-ink-muted" size={17} aria-hidden />
    <select aria-label={text[0]} title={text[0]} lang={locale} value={mode}
      className="focus-ring min-h-11 w-32 min-w-0 max-w-full rounded-xl border border-border-strong pl-9 pr-1 text-sm font-semibold"
      onChange={event => {
        const next = event.target.value;
        apply(next);
        try { localStorage.setItem(key, next); } catch { /* Session only. */ }
      }}>
      {modes.map((value, i) => <option key={value} value={value}>{text[i+1]}</option>)}
    </select>
    </label>
  );
}

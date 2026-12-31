"use client";

import { Languages } from "lucide-react";
import { useHydrated } from "@/lib/auth";
import { LOCALES, LOCALE_LABELS, useI18n, type Locale } from "@/lib/i18n";

export default function LanguageSwitcher({ className = "" }: { className?: string }) {
  const ready = useHydrated();
  const { locale, setLocale, t } = useI18n();
  return (
    <label className={`relative inline-flex min-w-0 max-w-full items-center text-ink ${className}`}>
      <Languages size={16} className="pointer-events-none absolute left-2.5 text-ink-muted" aria-hidden />
      <select disabled={!ready}
        aria-label={t("language.label")}
        className="focus-ring min-h-11 w-32 min-w-0 max-w-full rounded-xl border border-border-strong bg-surface pl-8 pr-1 text-sm font-semibold"
        value={locale}
        onChange={event => setLocale(event.target.value as Locale)}
      >
        {LOCALES.map(code => <option key={code} value={code} lang={code}>{LOCALE_LABELS[code]}</option>)}
      </select>
    </label>
  );
}

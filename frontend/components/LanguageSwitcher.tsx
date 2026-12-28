"use client";

import { LOCALES, LOCALE_LABELS, useI18n } from "@/lib/i18n";

export default function LanguageSwitcher({
  className = "",
}: {
  className?: string;
}) {
  const { locale, setLocale, t } = useI18n();

  return (
    <select
      aria-label={t("language.label")}
      value={locale}
      onChange={event => setLocale(event.target.value as typeof locale)}
      className={`min-h-10 max-w-full cursor-pointer rounded-xl border border-border bg-surface px-2 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-blue-600 ${className}`}
    >
      {LOCALES.map(code => (
        <option key={code} lang={code} value={code}>{LOCALE_LABELS[code]}</option>
      ))}
    </select>
  );
}

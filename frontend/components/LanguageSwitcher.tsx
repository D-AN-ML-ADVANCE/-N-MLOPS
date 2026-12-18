"use client";

import { LOCALES, LOCALE_LABELS, useI18n } from "@/lib/i18n";

export default function LanguageSwitcher({
  className = "",
}: {
  className?: string;
}) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className={`inline-flex items-center rounded-full border border-border bg-surface p-0.5 shadow-sm ${className}`}
    >
      {LOCALES.map((code) => {
        const active = locale === code;

        return (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            aria-pressed={active}
            aria-label={t("language.switchTo", {
              language: LOCALE_LABELS[code],
            })}
            className={`min-h-6 min-w-11 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold transition motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
              active
                ? "bg-blue-600 text-white shadow-sm"
                : "text-ink-subtle hover:text-blue-600 focus-visible:text-blue-600"
            }`}
          >
            <span lang={code}>{LOCALE_LABELS[code]}</span>
          </button>
        );
      })}
    </div>
  );
}

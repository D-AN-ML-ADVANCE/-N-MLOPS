"use client";

import { LOCALES, LOCALE_LABELS, useI18n } from "@/lib/i18n";

/**
 * Locale switcher.
 *
 * Each option is a real <button> inside a labelled group. The active option
 * carries aria-pressed, so screen readers hear "English, pressed" rather than
 * having to infer state from colour. The visible text is the language's own
 * name (lang="hi" on the Hindi label), while aria-label expands to the full
 * "Switch language to ..." sentence so the control is never unnamed.
 *
 * Targets are 44px tall on touch screens (mobile-first) and tighten to 32px
 * from the sm breakpoint, where pointer precision is higher. The 44px target
 * is carried by height only: forcing a minimum width on both labels made the
 * pill 147px wide, which overflowed the 320px viewport. Focus uses the shared
 * focus-ring utility so the ring is visible on both colour schemes.
 */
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
      className={`inline-flex max-w-full items-center gap-0.5 rounded-full border border-border bg-surface p-0.5 shadow-sm ${className}`}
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
            className={`focus-ring inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold transition-colors motion-reduce:transition-none sm:min-h-8 sm:px-2.5 sm:py-1 ${
              active
                ? "bg-blue-600 text-white shadow-sm"
                : "text-ink-subtle hover:bg-surface-muted hover:text-blue-600"
            }`}
          >
            <span lang={code}>{LOCALE_LABELS[code]}</span>
          </button>
        );
      })}
    </div>
  );
}

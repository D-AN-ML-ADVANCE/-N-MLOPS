"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

/**
 * The legal text on /privacy is authored in English only. When the UI locale
 * is Hindi the surrounding nav is Hindi while this body stays English, so the
 * body container must declare lang="en" (WCAG 3.1.2 Language of Parts) for
 * screen readers. In English mode no attribute is emitted.
 */
export default function PrivacyContent({ children }: { children: ReactNode }) {
  const { locale } = useI18n();

  return (
    <div lang={locale === "hi" ? "en" : undefined} className="contents">
      {children}
    </div>
  );
}

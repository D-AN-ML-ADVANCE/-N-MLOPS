import { formatMessage, type Locale, type TranslationKey } from "./i18n";
import { hi } from "./hi";
import { fr } from "./fr";
import { es } from "./es";
import { zh } from "./zh";

// Only direct synchronous callers need every dictionary in their bundle.
export function translate(locale: Locale, key: TranslationKey, vars?: Record<string, string | number>) {
  return formatMessage(locale === "vi" || locale === "en" ? locale : { hi, fr, es, zh }[locale] ?? "en", key, vars);
}

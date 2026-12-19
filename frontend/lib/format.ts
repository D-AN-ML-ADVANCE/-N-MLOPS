const HOSPITAL_TIME_ZONE = "Asia/Kolkata";

/**
 * Formatters are built once per module instead of per call. Constructing an
 * Intl.DateTimeFormat costs ~85µs, so creating one inside the two helpers
 * below made every formatted cell in a list pay for a fresh ICU lookup.
 * The options are constant, so a single instance is safe to reuse.
 */
const CLOCK_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: HOSPITAL_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: HOSPITAL_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Deterministic clock formatting.
 *
 * `Date.prototype.toLocaleTimeString([])` uses the runtime's default locale, so
 * the server and the browser can disagree ("09:41:02 PM" vs "09:41:02 pm") and
 * React reports a hydration mismatch. Pinning the locale and hospital timezone
 * keeps both renders identical.
 */
export function formatClock(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return "";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return CLOCK_FORMAT.format(date);
}

/** 24 Oct 2026, 09:41 (hospital time). */
export function formatDateTime(value: Date | string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return "";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return DATE_TIME_FORMAT.format(date);
}

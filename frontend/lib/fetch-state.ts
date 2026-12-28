import {
  fetchWithTimeout,
  isAbortError,
  isNetworkError,
  isTimeoutError,
} from "@/lib/api";
import type { TranslationKey } from "@/lib/i18n";

/**
 * One place to turn a failed request into a consistent, plain-language state.
 *
 * Screens own their own markup, but the classification (timeout vs offline vs
 * generic server error) and the i18n key mapping stay identical everywhere so
 * the same failure never reads differently on two pages.
 *
 * `fetchWithTimeout` (AbortSignal.timeout in lib/api.ts) is re-exported here so
 * call sites have a single import for both the timeout fetch and its errors.
 */
export { fetchWithTimeout };

export type FailureKind = "timeout" | "offline" | "error";

export type FailureState = {
  kind: FailureKind;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  /** HTTP status when the failure came from a non-OK response. */
  status?: number;
};

/** Thrown by JSON helpers so a non-OK status survives into classifyFailure. */
export class HttpStatusError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.name = "HttpStatusError";
    this.status = status;
  }
}

export function httpStatusOf(error: unknown): number | null {
  return error instanceof HttpStatusError ? error.status : null;
}

/** True when the failure is a transport/timeout problem (not an HTTP rejection). */
export function isTransportFailure(error: unknown): boolean {
  return isTimeoutError(error) || isNetworkError(error);
}

/**
 * Maps a thrown fetch error to a failure card state.
 *
 * Returns null for a deliberate abort (navigation or unmount) so callers can
 * ignore it rather than flashing an error card while leaving the page.
 */
export function classifyFailure(
  error: unknown,
  fallbackBodyKey: TranslationKey = "state.errorBody"
): FailureState | null {
  if (isAbortError(error)) return null;
  if (isTimeoutError(error)) {
    return {
      kind: "timeout",
      titleKey: "state.timeoutTitle",
      bodyKey: "state.timeoutBody",
    };
  }
  if (isNetworkError(error)) {
    return {
      kind: "offline",
      titleKey: "state.offlineTitle",
      bodyKey: "state.offlineBody",
    };
  }
  const status = httpStatusOf(error);
  if (status !== null) {
    return {
      kind: "error",
      titleKey: "state.errorTitle",
      bodyKey: fallbackBodyKey,
      status,
    };
  }
  return {
    kind: "error",
    titleKey: "state.errorTitle",
    bodyKey: fallbackBodyKey,
  };
}

/** Maps a non-OK HTTP response status to a failure card state. */
export function failureFromStatus(
  status: number,
  bodyKey: TranslationKey
): FailureState {
  if (status === 429) {
    return {
      kind: "error",
      titleKey: "state.errorTitle",
      bodyKey: "login.errorRateLimited",
      status,
    };
  }
  return {
    kind: "error",
    titleKey: "state.errorTitle",
    bodyKey,
    status,
  };
}

/** Translates a failure state through the current locale. */
export function failureText(
  failure: FailureState,
  translate: (key: TranslationKey) => string
): { title: string; body: string } {
  return {
    title: translate(failure.titleKey),
    body: translate(failure.bodyKey),
  };
}

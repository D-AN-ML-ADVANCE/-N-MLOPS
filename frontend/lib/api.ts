// Bases must never resolve to a non-HTTP(S) scheme: `apiUrl()` output is fed
// straight to fetch()/links, so a configured `javascript:` or `data:` base
// would be a navigation/SSRF foot-gun. Schemeless bases stay deferred as-is.
const UNSAFE_SCHEME = /^(?:javascript|data|file|vbscript|blob):/i;

/**
 * Drops embedded credentials from an absolute base URL. `https://user:pass@host`
 * in a configured base would otherwise be carried into every fetch target and
 * printed by `API_BASE_URL`, leaking the secret. A path base cannot hold
 * userinfo, so non-absolute values are returned unchanged.
 */
function stripUserInfo(base: string): string {
  if (!/^https?:\/\//i.test(base)) return base;
  try {
    const url = new URL(base);
    if (!url.username && !url.password) return base;
    url.username = "";
    url.password = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return base;
  }
}

/**
 * Resolved base cache. Next injects env once per runtime, so re-trimming and
 * re-testing the base on every apiUrl() call is waste. Keyed on runtime plus
 * the env values it reads, so a changed env still resolves fresh.
 */
let baseCache: { key: string; base: string } | null = null;

/**
 * Parsed absolute base, reused between calls. `pathname` is the virgin base path
 * (never the value left over from the previous call), because the URL object is
 * mutated in place. apiUrl() is synchronous and returns a string, so this is safe.
 */
let parsedBaseCache: { base: string; url: URL; pathname: string } | null = null;

/**
 * Splits a caller path into pathname/search/hash so a `?query` is not encoded
 * into the pathname by the URL setter (which would turn `?a=1` into `%3Fa=1`).
 */
function splitPathQuery(path: string): { pathname: string; search: string; hash: string } {
  const hashAt = path.indexOf("#");
  const beforeHash = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const hash = hashAt >= 0 ? path.slice(hashAt) : "";
  const queryAt = beforeHash.indexOf("?");
  const pathname = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const search = queryAt >= 0 ? beforeHash.slice(queryAt) : "";
  return { pathname, search, hash };
}

/**
 * Resolves the backend base URL for API requests.
 *
 * 1. Runtime server functions / SSR:
 *    Uses the internal service binding URL injected by Vercel into `process.env.API_URL`
 *    (or fallback `process.env.QUEUELESS_API_URL`).
 *
 * 2. Explicit public environment variable:
 *    Uses `process.env.NEXT_PUBLIC_API_URL` when provided (e.g. for external deployments).
 *
 * 3. Browser runtime on Vercel:
 *    When deployed as multiple services under a single Vercel project, public API traffic
 *    is routed to the backend via `/api`. Client-side calls use `/api` as base URL.
 *
 * 4. Local standalone development fallback:
 *    Falls back to `http://127.0.0.1:8000`.
 */
export function getApiBaseUrl(): string {
  const runtimeKey =
    typeof window === "undefined"
      ? "server"
      : `client:${window.location.hostname}:${window.location.port}`;
  const key =
    runtimeKey +
    `\u0000${process.env.API_URL ?? ""}\u0000${process.env.QUEUELESS_API_URL ?? ""}\u0000${process.env.NEXT_PUBLIC_API_URL ?? ""}`;
  if (baseCache && baseCache.key === key) return baseCache.base;
  const base = resolveApiBaseUrl();
  baseCache = { key, base };
  return base;
}

function resolveApiBaseUrl(): string {
  // In server runtime (Vercel Functions / Node.js):
  // Check the bound variable injected by Vercel service binding
  const boundServiceUrl = process.env.API_URL || process.env.QUEUELESS_API_URL;
  const trimmedBound = boundServiceUrl?.trim().replace(/\/+$/, "");
  if (trimmedBound && !UNSAFE_SCHEME.test(trimmedBound)) {
    return stripUserInfo(trimmedBound);
  }

  // Check explicit public API URL (browser or server)
  const rawPublicApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (rawPublicApiUrl && !UNSAFE_SCHEME.test(rawPublicApiUrl)) {
    const publicApiUrl = rawPublicApiUrl;
    if (publicApiUrl.startsWith("/")) {
      return publicApiUrl;
    }
    const withProtocol = /^https?:\/\//i.test(publicApiUrl)
      ? publicApiUrl
      : `https://${publicApiUrl}`;
    return stripUserInfo(withProtocol);
  }

  // In browser runtime on Vercel (same-origin service routing)
  if (typeof window !== "undefined") {
    // If running in local standalone Next.js dev server without Vercel proxy, fallback to local backend port.
    // 127.0.0.1 is the documented dev origin (next.config allowedDevOrigins), so it must match too;
    // otherwise static-export/local dev calls hit same-origin /api with no backend proxy.
    if (
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
      window.location.port === "3000"
    ) {
      return "http://127.0.0.1:8000";
    }
    return "/api";
  }

  // Local fallback for SSR/server when binding is not injected
  return "http://127.0.0.1:8000";
}

export const API_BASE_URL = getApiBaseUrl();

/**
 * Builds the full target URL for an API endpoint.
 * Ensures compatibility with service bindings and public path prefixes.
 */
export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  // Defence in depth: never build a javascript:/data:/file: URL even if a
  // caller hands apiUrl() a hostile base directly.
  if (!base || UNSAFE_SCHEME.test(base)) return cleanPath;

  // Defensive: getApiBaseUrl never returns "" after env trimming, but an
  // empty base must not silently drop the configured prefix/host logic.
  // Path prefix of the base without any ?query/#hash, used for the duplicate
  // /api guard and for path-base concatenation.
  const basePath = base.split(/[?#]/, 1)[0].replace(/\/+$/, "");

  // Avoid duplicate /api prefix if base is /api and path already starts with /api
  if (basePath === "/api" && cleanPath.startsWith("/api/")) {
    return cleanPath;
  }

  // If base is a full absolute URL (e.g. from service binding http://queueless-api...)
  // reuse the parsed URL while the base is unchanged; a cache hit also makes the
  // per-call absolute-URL regex unnecessary.
  let target: URL | null = null;
  let basePathname = "";
  if (parsedBaseCache && parsedBaseCache.base === base) {
    target = parsedBaseCache.url;
    basePathname = parsedBaseCache.pathname;
  } else if (/^https?:\/\//i.test(base)) {
    const url = new URL(base);
    basePathname = url.pathname.replace(/\/+$/, "");
    parsedBaseCache = { base, url, pathname: basePathname };
    target = url;
  }

  if (target) {
    // Keep the base pathname: it is a real endpoint prefix (/api). Resolving a
    // relative path against a base that has ?query or #hash silently drops that
    // prefix (request then hits the wrong endpoint), so append to pathname
    // explicitly. The base's own query/hash are deliberately dropped; any
    // query/hash in the caller path is applied to the URL, not the pathname.
    const { pathname, search, hash } = splitPathQuery(cleanPath);
    // Same duplicate guard as the path-base branch: a caller path of "/api/..."
    // against an absolute base whose pathname is already "/api" must not become
    // "/api/api/...".
    target.pathname =
      basePathname === "/api" && pathname.startsWith("/api/")
        ? pathname
        : `${basePathname}${pathname}`;
    target.search = search;
    target.hash = hash;
    // Defence in depth: never carry base userinfo into the final fetch target.
    target.username = "";
    target.password = "";
    return target.toString();
  }

  // Otherwise base is a path prefix like '/api' (its own ?query/#hash dropped).
  return `${basePath}${cleanPath}`;
}

/**
 * Hard ceiling for one API request. `fetch` has no application-level timeout,
 * so a dead socket otherwise leaves the promise pending forever. 30 s keeps a
 * Render free-tier cold start (~20-30 s) inside the budget while still
 * bounding an indefinitely hung connection.
 */
export const API_FETCH_TIMEOUT_MS = 30_000;

/**
 * `fetch` bounded by `API_FETCH_TIMEOUT_MS`.
 *
 * A caller signal (page change / unmount abort) is combined with the timeout,
 * so either can cancel the request. The two stay distinguishable: a timeout
 * rejects with a DOMException named "TimeoutError" (AbortSignal.timeout's
 * reason) while a caller abort rejects with "AbortError".
 */
export function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const timeout = AbortSignal.timeout(API_FETCH_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
}

/**
 * Reads only the DOM-standard `name` of an error. Never inspects `message` or
 * a stringified value, so a message that happens to contain "AbortError"
 * cannot change classification.
 */
function errorName(value: unknown): string {
  if (typeof value !== "object" || value === null) return "";
  const name = (value as { name?: unknown }).name;
  return typeof name === "string" ? name : "";
}

/** True only for a deliberate abort (navigation/unmount), not a timeout. */
export function isAbortError(error: unknown): boolean {
  return errorName(error) === "AbortError";
}

/** True for the DOMException reason produced by AbortSignal.timeout(). */
export function isTimeoutError(error: unknown): boolean {
  return errorName(error) === "TimeoutError";
}

/** True for the TypeError fetch() throws when the request never reached a server. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || errorName(error) === "TypeError";
}

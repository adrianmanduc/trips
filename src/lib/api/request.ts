/**
 * Public origin of the current request. Behind a proxy the forwarded headers are
 * authoritative; otherwise the origin of the request URL is used.
 */
export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();

  if (!forwardedHost) {
    return url.origin;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto || url.protocol.replace(":", "");

  return `${protocol}://${forwardedHost}`;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard for cookie-authenticated routes. Safe methods always pass. For
 * other methods the browser-set `Sec-Fetch-Site` header must say
 * `same-origin`; without it, the `Origin` header must match this site.
 * Requests that carry neither are rejected.
 */
export function isSameOriginRequest(request: Request): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  const fetchSite = request.headers.get("sec-fetch-site");

  if (fetchSite) {
    return fetchSite === "same-origin";
  }

  const origin = request.headers.get("origin");

  return origin !== null && origin === getRequestOrigin(request);
}

/**
 * Accepts only same-site absolute paths. A value such as "//host" would be read
 * as a protocol-relative URL, so it falls back to the provided default.
 */
export function sanitizeRedirectPath(value: string | null | undefined, fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  return value;
}

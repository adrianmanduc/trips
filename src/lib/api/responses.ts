import { NextResponse } from "next/server";

/**
 * JSON for per-user or private data: never stored by the browser, a CDN or
 * a proxy.
 */
export function noStoreJson(data: unknown, init: ResponseInit = {}): NextResponse {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "private, no-store");

  return NextResponse.json(data, { ...init, headers });
}

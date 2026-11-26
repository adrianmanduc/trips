import { describe, expect, it, vi } from "vitest";

const contextMock = vi.hoisted(() => ({ error: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/features/trips/server/context", () => ({
  createNewDayTitle: async () => (date: string) => date,
  memberTripRoute: {
    createContext: async () => {
      throw contextMock.error;
    },
    mapError: (error: unknown) => error,
  },
}));

import * as changesRoute from "@/app/(trips)/api/trips/[tripId]/changes/route";
import * as dateRangeConfirmRoute from "@/app/(trips)/api/trips/[tripId]/date-range/confirm/route";
import * as dateRangePreviewRoute from "@/app/(trips)/api/trips/[tripId]/date-range/preview/route";
import * as duplicateRoute from "@/app/(trips)/api/trips/[tripId]/duplicate/route";
import * as mapAccessRoute from "@/app/(trips)/api/trips/[tripId]/map/access/route";
import * as placesFindRoute from "@/app/(trips)/api/trips/[tripId]/places/find/route";
import * as placesLocateRoute from "@/app/(trips)/api/trips/[tripId]/places/locate/route";
import * as placesRefreshRoute from "@/app/(trips)/api/trips/[tripId]/places/refresh/route";
import * as placesSuggestRoute from "@/app/(trips)/api/trips/[tripId]/places/suggest/route";
import * as tripRoute from "@/app/(trips)/api/trips/[tripId]/route";
import * as todayRoute from "@/app/(trips)/api/trips/[tripId]/today/route";
import * as todoStatusRoute from "@/app/(trips)/api/trips/[tripId]/todos/[todoId]/status/route";
import * as importConfirmRoute from "@/app/(trips)/api/trips/import/confirm/route";
import * as importPreviewRoute from "@/app/(trips)/api/trips/import/preview/route";
import * as tripsRoute from "@/app/(trips)/api/trips/route";
import * as exportRoute from "@/app/(trips)/trips/[tripId]/export/route";
import { ApiError } from "@/lib/api/errors";

const trip = "10000000-0000-4000-8000-000000000000";
const todo = "10000000-0000-4000-8000-000000000080";

const handlers: [string, string, (request: Request) => Promise<Response>][] = [
  ["GET", "/api/trips", tripsRoute.GET],
  ["POST", "/api/trips", tripsRoute.POST],
  ["POST", "/api/trips/import/preview", importPreviewRoute.POST],
  ["POST", "/api/trips/import/confirm", importConfirmRoute.POST],
  ["GET", `/api/trips/${trip}`, tripRoute.GET],
  ["DELETE", `/api/trips/${trip}`, tripRoute.DELETE],
  ["POST", `/api/trips/${trip}/changes`, changesRoute.POST],
  ["POST", `/api/trips/${trip}/duplicate`, duplicateRoute.POST],
  ["POST", `/api/trips/${trip}/date-range/preview`, dateRangePreviewRoute.POST],
  ["POST", `/api/trips/${trip}/date-range/confirm`, dateRangeConfirmRoute.POST],
  ["PUT", `/api/trips/${trip}/todos/${todo}/status`, todoStatusRoute.PUT],
  ["GET", `/api/trips/${trip}/today`, todayRoute.GET],
  ["POST", `/api/trips/${trip}/map/access`, mapAccessRoute.POST],
  ["POST", `/api/trips/${trip}/places/suggest`, placesSuggestRoute.POST],
  ["POST", `/api/trips/${trip}/places/locate`, placesLocateRoute.POST],
  ["POST", `/api/trips/${trip}/places/find`, placesFindRoute.POST],
  ["POST", `/api/trips/${trip}/places/refresh`, placesRefreshRoute.POST],
  ["GET", `/trips/${trip}/export`, exportRoute.GET],
];

function request(method: string, path: string, headers: Record<string, string> = { origin: "http://localhost" }) {
  return new Request(`http://localhost${path}`, {
    body: method === "GET" ? undefined : "{}",
    headers,
    method,
  });
}

describe("trip routes", () => {
  it.each(handlers)("%s %s answers 401 when signed out", async (method, path, handler) => {
    contextMock.error = ApiError.unauthorized();

    expect((await handler(request(method, path))).status).toBe(401);
  });

  it.each(handlers)("%s %s answers 403 for an account in no workspace", async (method, path, handler) => {
    contextMock.error = ApiError.forbidden();

    expect((await handler(request(method, path))).status).toBe(403);
  });

  it.each(handlers.filter(([method]) => method !== "GET"))("%s %s rejects cross-site writes before authentication", async (method, path, handler) => {
    contextMock.error = new Error("context must not be created");

    expect((await handler(request(method, path, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
  });
});

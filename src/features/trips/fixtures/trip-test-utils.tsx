import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { NextIntlClientProvider } from "next-intl";
import { vi } from "vitest";

import commonMessages from "../../../../messages/en/common.json";
import countriesMessages from "../../../../messages/en/countries.json";
import offlineMessages from "../../../../messages/en/offline.json";
import tripsMessages from "../../../../messages/en/trips.json";
import { tripQueries } from "../api/queries";
import { projectShareable } from "../domain/project-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { richTripDocument } from "./rich-trip";

import type { TripReadModel } from "../types";
import type { ReactNode } from "react";

/**
 * Shared set-up for the trips component tests. Module mocks (`vi.mock`) stay
 * in each test file, since Vitest hoists them per file.
 */

/** The rich fixture trip, parsed as the app reads it. */
export const richTrip = tripDocumentSchema.parse(richTripDocument);

/** The rich trip as a workspace member sees it (revision 1, no record versions). */
export const memberModel: Extract<TripReadModel, { audience: "member" }> = {
  audience: "member", revision: 1, today: { state: "undated" }, trip: richTrip, versions: {},
};

/** The rich trip through a shareable link: no private content. */
export const shareableModel: TripReadModel = {
  audience: "viewer", content: "shareable", today: { state: "undated" }, trip: projectShareable(richTrip),
};

/** Renders with the app's messages and a fresh query client, optionally with the trip already cached. */
export function renderWithTrip(ui: ReactNode, { model }: { model?: TripReadModel } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  if (model) {
    queryClient.setQueryData(tripQueries.detail(richTrip.id).queryKey, model);
  }

  const result = render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider
        locale="en"
        messages={{
          common: commonMessages, countries: countriesMessages, offline: offlineMessages, trips: tripsMessages,
        }}
        timeZone="UTC"
      >
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  return { ...result, queryClient };
}

/** An HTTP error as the API client throws it, with the API's error body. */
export function httpError(status: 404 | 409 | 422, details: Record<string, unknown> = {}) {
  const statusText = { 404: "Not Found", 409: "Conflict", 422: "Unprocessable Entity" }[status];

  return new AxiosError(statusText, "ERR_BAD_REQUEST", undefined, undefined, {
    config: { headers: new AxiosHeaders() }, data: { details }, headers: {}, status, statusText,
  });
}

/** Browser APIs jsdom lacks, used by media queries and by links that scroll to a section. */
export function stubBrowserApis() {
  window.matchMedia = vi.fn(() => ({ addEventListener: vi.fn(), matches: false, removeEventListener: vi.fn() })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
}

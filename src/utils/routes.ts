export const routes = {
  home: "/",
  signIn: "/sign-in",
  devThemePlayground: "/dev/theme-playground",
  /** A trip in the Plan layout (its summary). */
  tripPlan: (tripId: string) => `/trips/${tripId}/plan`,
  /** One day of a trip in the Travel layout. */
  tripTravelDay: (tripId: string, sectionId: string) => `/trips/${tripId}/travel/days/${sectionId}`,
  /**
   * Opening a trip in the Travel layout: today's day while the trip is in
   * progress, else its summary (the `travel/today` page redirects). Also the
   * phone bar's Today tab.
   */
  tripTravel: (tripId: string) => `/trips/${tripId}/travel/today`,
  /**
   * Any page of a trip in either layout: `page` is "" (summary), "itinerary",
   * "accommodations", "driving", "restaurants", "todos", "resources" or
   * `days/<sectionId>`.
   */
  tripPage: (tripId: string, layout: "plan" | "travel", page = "") => `/trips/${tripId}/${layout}${page ? `/${page}` : ""}`,
  /** The trip's canonical Trip JSON, as a download. */
  tripExport: (tripId: string) => `/trips/${tripId}/export`,
  /** A trip as a share-link viewer at this access level sees it (planners only). */
  tripPreview: (tripId: string, accessLevel: "full" | "highlights") => `/trips/${tripId}/plan/preview/${accessLevel}`,
} as const;

/** Path prefixes used for route-group checks (proxy access rules). */
export const routePrefixes = {
  api: "/api/",
  authApi: "/api/auth/",
  /** Password-protected share links (/share/<linkId>); access is checked by the share service. */
  share: "/share/",
  /** Development-only pages and routes; 404 everywhere else. */
  dev: "/dev/",
  devApi: "/api/dev/",
} as const;

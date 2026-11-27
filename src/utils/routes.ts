export const routes = {
  home: "/",
  signIn: "/sign-in",
  /** Shown by the service worker for a page that wasn't saved, when there's no connection. */
  offline: "/offline",
  devThemePlayground: "/dev/theme-playground",
  /** A trip in the Plan layout (its summary). */
  tripPlan: (tripId: string) => `/trips/${tripId}/plan`,
  /** One day of a trip in the Travel layout. */
  tripTravelDay: (tripId: string, sectionId: string) => `/trips/${tripId}/travel/days/${sectionId}`,
  /**
   * Opening a trip in the Travel layout: today's day while the trip is in
   * progress, else its summary (the `travel/today` page redirects).
   */
  tripTravel: (tripId: string) => `/trips/${tripId}/travel/today`,
  /**
   * Any page of a trip in either layout: `page` is "" (summary), "itinerary",
   * "accommodations", "driving", "restaurants", "todos", "resources" or
   * `days/<sectionId>`.
   */
  tripPage: (tripId: string, layout: "plan" | "travel", page = "") => routes.pageUnder(routes.tripBase(tripId), layout, page),
  /**
   * Where a trip's pages live: a member's `/trips/<id>`, or a share-link
   * viewer's `/share/<linkId>`. Both trees have the same pages under it.
   */
  tripBase: (tripId: string) => `/trips/${tripId}`,
  shareBase: (linkId: string) => `/share/${linkId}`,
  /** A trip page under either base (see `tripPage` for `page`). */
  pageUnder: (base: string, layout: "plan" | "travel", page = "") => `${base}/${layout}${page ? `/${page}` : ""}`,
  /** A share link's password gate (and where its viewers land when their session ends). */
  shareGate: (linkId: string) => routes.shareBase(linkId),
  shareUnlock: (linkId: string) => `${routes.shareBase(linkId)}/unlock`,
  shareLock: (linkId: string) => `${routes.shareBase(linkId)}/lock`,
  shareDownload: (linkId: string) => `${routes.shareBase(linkId)}/download`,
  /** Where a share-link viewer's page asks for what its map needs (POST; one counted map load). */
  shareMap: (linkId: string) => `${routes.shareBase(linkId)}/map`,
  /** The same for a member's trip page. */
  tripMapAccess: (tripId: string) => `/api/trips/${tripId}/map/access`,
  /** A share-link viewer opening the trip: today's day while it's in progress, else the Summary. */
  shareTravel: (linkId: string) => routes.pageUnder(routes.shareBase(linkId), "travel", "today"),
  /** The trip's canonical Trip JSON, as a download. */
  tripExport: (tripId: string) => `/trips/${tripId}/export`,
  /** A trip as a share-link viewer at this access level sees it (planners only). */
  tripPreview: (tripId: string, accessLevel: "full" | "highlights") => routes.pageUnder(routes.tripPreviewBase(tripId, accessLevel), "travel", "today"),
  /** Where a preview's pages live: the same pages as under `/share/<linkId>`, in Travel as viewers open them. */
  tripPreviewBase: (tripId: string, accessLevel: "full" | "highlights") => `/trips/${tripId}/preview/${accessLevel}`,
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

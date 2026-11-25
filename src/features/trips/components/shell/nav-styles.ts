/**
 * One row of the trip's navigation lists (also for items added by a frame).
 * In a plain module, not the client nav: a server component importing a
 * constant from a "use client" file gets a client reference, not the string.
 */
export const NAV_ITEM_CLASS = `
  relative flex min-h-11 items-center gap-3 rounded-lg px-2.5 text-base transition-colors outline-none
  hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:text-sm motion-reduce:transition-none
`;

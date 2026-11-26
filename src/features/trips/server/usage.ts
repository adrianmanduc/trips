import "server-only";

import { Logger } from "@/lib/logger";

import type { Viewer } from "@/features/access/viewer";
import type { Database } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The application's own hard caps on what Google bills for: map loads and
 * place lookups. Google's quotas are a setting someone has to make in its
 * console; these hold whatever that setting is. Every use is claimed in the
 * database first (`usage_claim`), and a use that would pass a cap is refused
 * before the key is handed out or Google is called.
 *
 * The numbers keep a month inside Google's free allowances with room to
 * spare (10,000 map loads, 10,000 Place Details Essentials, 10,000
 * Autocomplete requests; ids-only text search is not charged). Raising one
 * can cost money: check Google's price list first.
 */
export const USAGE_LIMITS = {
  /** A map shown to a signed-in member. */
  mapLoadMember: { workspacePerDay: 150 },
  /** A map shown on a share link: one link, and all links together. */
  mapLoadLink: { allLinksPerDay: 100, linkPerDay: 50 },
  /**
   * Every map load, members' and links'. Half of Google's free allowance, not
   * nearly all of it: one counted load is one page handed the key, and that
   * page can make Google count more than one (a second map when the theme is
   * switched between light and dark).
   */
  mapLoad: { projectPerMonth: 5000 },
  placeFind: { projectPerMonth: 1000, workspacePerDay: 300 },
  placeLocate: { projectPerMonth: 1000, workspacePerDay: 300 },
  placeSuggest: { projectPerMonth: 5000, workspacePerDay: 300 },
} as const;

export type UsageKind = "map_load" | "place_find" | "place_locate" | "place_suggest";

/** One cap a claim is counted against: `limit` uses per `period` (UTC) for `scope`. */
export type UsageLimit = { scope: string, period: "day" | "month", limit: number };

export type UsageMeter = {
  /** Counts `count` uses against every limit, or against none: false when any is reached. */
  claim: (kind: UsageKind, limits: UsageLimit[], count?: number) => Promise<boolean>
};

const PROJECT = "project";

const LOOKUP_LIMITS = {
  place_find: USAGE_LIMITS.placeFind,
  place_locate: USAGE_LIMITS.placeLocate,
  place_suggest: USAGE_LIMITS.placeSuggest,
} as const satisfies Record<Exclude<UsageKind, "map_load">, { projectPerMonth: number, workspacePerDay: number }>;

/** The caps on one kind of place lookup for a workspace. Scopes are always named in this order. */
export function placeLookupLimits(kind: Exclude<UsageKind, "map_load">, workspaceId: string): UsageLimit[] {
  const { projectPerMonth, workspacePerDay } = LOOKUP_LIMITS[kind];

  return [
    { limit: workspacePerDay, period: "day", scope: `workspace:${workspaceId}` },
    { limit: projectPerMonth, period: "month", scope: PROJECT },
  ];
}

/**
 * The caps on showing this viewer a map. Members share their workspace's
 * allowance; share links have their own, so visitors can never use up the
 * members' (nor one link the others').
 */
export function mapLoadLimits(viewer: Viewer): UsageLimit[] {
  const project: UsageLimit = { limit: USAGE_LIMITS.mapLoad.projectPerMonth, period: "month", scope: PROJECT };

  return viewer.kind === "member"
    ? [{ limit: USAGE_LIMITS.mapLoadMember.workspacePerDay, period: "day", scope: `workspace:${viewer.workspaceId}` }, project]
    : [
      { limit: USAGE_LIMITS.mapLoadLink.linkPerDay, period: "day", scope: `link:${viewer.linkId}` },
      { limit: USAGE_LIMITS.mapLoadLink.allLinksPerDay, period: "day", scope: "links" },
      project,
    ];
}

/** Refuses everything: what a service without a meter gets, so nothing billed runs uncounted. */
export const refuseAllUsage: UsageMeter = { claim: () => Promise.resolve(false) };

/**
 * The meter backed by the database. It fails closed: when the count cannot
 * be taken (the database is down, the function is missing), the use is
 * refused rather than let through uncounted.
 */
export function createUsageMeter(client: SupabaseClient<Database>): UsageMeter {
  return {
    async claim(kind, limits, count = 1) {
      try {
        const { data, error } = await client.rpc("usage_claim", {
          p_count: count,
          p_kind: kind,
          p_limits: limits.map((entry) => entry.limit),
          p_periods: limits.map((entry) => entry.period),
          p_scopes: limits.map((entry) => entry.scope),
        });

        if (error) {
          Logger.error("Usage could not be counted; the use is refused", { data: { code: error.code, kind } });

          return false;
        }

        if (data !== true) {
          Logger.warn("Usage cap reached", { data: { kind } });
        }

        return data === true;
      } catch {
        Logger.error("Usage could not be counted; the use is refused", { data: { kind } });

        return false;
      }
    },
  };
}

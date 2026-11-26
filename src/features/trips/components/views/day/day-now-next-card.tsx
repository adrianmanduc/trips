"use client";

import { KeyRoundIcon } from "lucide-react";

import { useText } from "@/hooks/use-text";

import { mapsLinkFor } from "../../../domain/maps-url";
import { timelineRowKey } from "../../../domain/now-next";

import { ExternalLink } from "./day-parts";
import { MarkChip, TYPE_ICONS, timeOf } from "./day-timeline";

import type { Mark } from "./day-timeline";
import type { DayTimelineRow } from "../../../domain/day-detail";
import type { NowAndNext } from "../../../domain/now-next";

/** What one row of the card shows: time, icon, title and where to go. */
function useRowSummary(row: DayTimelineRow) {
  const tCar = useText("trips.trip.day.car");

  if (row.row === "car") {
    const { end, kind, place, rental } = row;
    const where = end.location ?? place?.name;
    const what = [rental.vehicle, rental.company].filter(Boolean).join(" · ");

    return {
      Icon: KeyRoundIcon,
      mapsHref: where ? mapsLinkFor({ googlePlaceId: place?.googlePlaceId, mapsUrl: place?.mapsUrl, query: place?.address ?? where }) : null,
      time: end.time ?? null,
      title: tCar(`${kind}Title`, { what }),
    };
  }

  const { item } = row;

  return {
    Icon: TYPE_ICONS[item.type],
    mapsHref: item.location || item.googlePlaceId ? mapsLinkFor({ googlePlaceId: item.googlePlaceId, query: item.location ?? item.title }) : null,
    time: timeOf(item),
    title: item.title,
  };
}

function NowNextRow({ mark, onJump, row }: { row: DayTimelineRow, mark: Mark, onJump: (key: string) => void }) {
  const t = useText("trips.trip.day");
  const {
    Icon, mapsHref, time, title
  } = useRowSummary(row);

  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <MarkChip mark={mark} />
        {time && <span className="text-sm font-semibold text-brand-text tabular-nums">{time}</span>}
      </div>
      {/* The title jumps to the entry on the timeline, where its notes, places and details are. */}
      <button
        className={`
          touch-target relative flex items-start gap-2 self-start rounded-md text-start text-lg leading-snug font-semibold wrap-anywhere
          outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring
        `}
        type="button"
        onClick={() => onJump(timelineRowKey(row))}
      >
        <Icon aria-hidden="true" className="mt-1 size-4.5 shrink-0 text-muted-foreground" />
        {title}
      </button>
      {mapsHref && <ExternalLink className="self-start" href={mapsHref}>{t("seeLocation")}</ExternalLink>}
    </li>
  );
}

/**
 * The first thing on today's day in Travel: the entry under way and the next
 * one, each with its time, a tap to its place on the timeline and a link to
 * the map. Renders nothing when neither exists (no timed entries, or the day
 * is over).
 */
export function DayNowNextCard({ marks, onJump, rows }: { rows: DayTimelineRow[], marks: NowAndNext | null, onJump: (key: string) => void }) {
  const t = useText("trips.trip.day.nowNext");
  const rowOf = (key: string | null) => (key ? rows.find((row) => timelineRowKey(row) === key) ?? null : null);
  const now = rowOf(marks?.now ?? null);
  const next = rowOf(marks?.next ?? null);

  if (!now && !next) {
    return null;
  }

  return (
    <section aria-label={t("label")} className="rounded-2xl border border-brand/30 bg-brand-subtle/60 p-4 shadow-xs sm:px-5">
      <ul className="flex flex-col divide-y divide-brand/15">
        {now && <NowNextRow mark="now" row={now} onJump={onJump} />}
        {next && <NowNextRow mark="next" row={next} onJump={onJump} />}
      </ul>
    </section>
  );
}

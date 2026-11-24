"use client";

import { CoffeeIcon, UtensilsIcon } from "lucide-react";

import { Link } from "@/components/ui/link";
import { useText } from "@/hooks/use-text";

import { describeDayDetail } from "../../../domain/day-detail";
import { mapsLinkFor } from "../../../domain/maps-url";
import { useTripContext } from "../../shell/trip-context";
import { useTripPage } from "../../shell/use-trip-page";
import { ExternalLink } from "../day/day-parts";
import { DayBadge } from "../day-badge";
import { useDayLabel } from "../use-day-label";

import { GuideEmpty, GuidePage } from "./guide-page";

import type { TripView } from "../../../domain/trip-days";

type Place = TripView["places"][number];

const EATING_KINDS = new Set<Place["kind"]>(["restaurant", "cafe"]);

/** One venue: name and kind, where it is and which meals it suits, the planner's note, and its links. */
function PlaceRow({ place }: { place: Place }) {
  const t = useText("trips.trip.guides.restaurants");
  const Icon = place.kind === "cafe" ? CoffeeIcon : UtensilsIcon;
  const meta = [place.locality, place.mealTypes.join(", ")].filter(Boolean).join(" · ");

  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium wrap-anywhere">{place.name}</p>
        {meta && <p className="text-sm text-muted-foreground">{meta}</p>}
        {place.notes && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere text-foreground/80">{place.notes}</p>}
        <div className="flex flex-wrap gap-x-4">
          {place.links.map((link) => <ExternalLink key={link.url} href={link.url}>{link.label || t("website")}</ExternalLink>)}
          <ExternalLink
            href={mapsLinkFor({ mapsUrl: place.mapsUrl, query: [place.name, place.address ?? place.locality].filter(Boolean).join(", ") })}
          >
            {t("seeLocation")}
          </ExternalLink>
        </div>
      </div>
    </li>
  );
}

function Group({ children, heading }: { heading: React.ReactNode, children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:px-5">
      <h2 className="mb-3 flex min-w-0 items-center gap-2.5 font-semibold">{heading}</h2>
      <ul className="divide-y divide-border/70">{children}</ul>
    </section>
  );
}

/**
 * Where to eat, in trip order: each day's meal slots with their options,
 * then restaurants and cafés not tied to a meal yet.
 */
export function RestaurantsView() {
  const t = useText("trips.trip.guides.restaurants");
  const labelOf = useDayLabel();
  const { days, layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const used = new Set<string>();

  const slots = days.flatMap((day) => {
    const detail = describeDayDetail(model.trip, day.sectionId);

    return (detail?.timeline ?? [])
      .filter((entry) => entry.item.type === "meal" && entry.places.length > 0)
      .map((entry) => {
        entry.places.forEach((place) => used.add(place.id));

        return { day, entry };
      });
  });
  const others = model.trip.places.filter((place) => EATING_KINDS.has(place.kind) && !used.has(place.id));

  return (
    <GuidePage description={t("description")} icon={UtensilsIcon} title={t("title")}>
      {slots.length === 0 && others.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {slots.map(({ day, entry }) => (
        <Group
          key={entry.item.id}
          heading={(
            <>
              <Link
                aria-label={labelOf(day).title}
                className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                href={href(`days/${day.sectionId}`)}
              >
                <DayBadge className="size-7 text-xs" isToday={day.isToday} number={day.dayNumber} />
              </Link>
              <span className="min-w-0 truncate">{entry.item.title}</span>
              {entry.item.timeLabel && <span className="shrink-0 text-sm font-normal text-muted-foreground">{entry.item.timeLabel}</span>}
            </>
          )}
        >
          {entry.places.map((place) => <PlaceRow key={place.id} place={place} />)}
        </Group>
      ))}
      {others.length > 0 && (
        <Group heading={t("otherPlaces")}>
          {others.map((place) => <PlaceRow key={place.id} place={place} />)}
        </Group>
      )}
    </GuidePage>
  );
}

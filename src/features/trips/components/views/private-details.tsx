"use client";

import { LockIcon } from "lucide-react";
import { useFormatter } from "next-intl";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { privateDetailsFor } from "../../domain/edit/private-details";
import { useOptionalTripContext } from "../shell/trip-context";

import { CopyButton } from "./copy-button";

import type { PrivateTarget } from "../../domain/edit/private-details";
import type { RecordDetail } from "../../domain/edit/private-details";
import type { TripSensitive } from "../../schema/trip-document";

/** Details with a copy button beside the value. */
const COPYABLE = new Set<TripSensitive["category"]>(["booking_reference", "personal"]);

/** One private detail as a label and its value. */
function useDetailLine() {
  const t = useText("trips.trip.private");
  const format = useFormatter();

  return (detail: RecordDetail): { label: string, value: string, note?: string } => {
    switch (detail.category) {
      case "price": {
        return {
          label: detail.fields.label ?? t("price"),
          note: detail.fields.note,
          value: format.number(detail.fields.amount, { currency: detail.fields.currency, style: "currency" }),
        };
      }
      case "booking_reference": {
        return {
          label: detail.fields.provider ? t("referenceAt", { provider: detail.fields.provider }) : t("reference"),
          note: detail.fields.note,
          value: detail.fields.reference,
        };
      }
      case "personal": {
        return { label: detail.fields.label, value: detail.fields.value };
      }
      default: {
        return { label: t("note"), value: detail.fields.text };
      }
    }
  };
}

/**
 * A record's private details (price, booking reference, personal detail,
 * private note) for viewers who hold them: workspace members and Full trip
 * viewers. Nothing renders for anyone else, or when there are none.
 */
export function PrivateDetails({ bare = false, className, target }: { target: PrivateTarget, className?: string, bare?: boolean }) {
  const t = useText("trips.trip.private");
  const trip = useOptionalTripContext()?.model.trip;
  const lineOf = useDetailLine();
  const details = trip && "sensitive" in trip ? privateDetailsFor(trip.sensitive, target) : [];

  if (details.length === 0) {
    return null;
  }

  const list = (
    <dl className={cn("flex flex-col gap-1.5", bare && className)}>
      {details.map((detail) => {
        const { label, note, value } = lineOf(detail);

        return (
          <div key={detail.id} className="flex min-w-0 flex-col gap-0.5 text-sm sm:flex-row sm:gap-3">
            <dt className="shrink-0 text-muted-foreground sm:w-40 sm:truncate">{label}</dt>
            <dd className="min-w-0 wrap-anywhere">
              {/* References and personal details are what gets typed into a check-in desk or app: one tap copies them. */}
              <span className="inline-flex max-w-full items-center gap-1">
                <span className={cn(detail.category !== "private_note" && "font-medium tabular-nums select-all")}>{value}</span>
                {COPYABLE.has(detail.category) && <CopyButton label={label} value={value} />}
              </span>
              {note && <span className="block text-muted-foreground">{note}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );

  // Bare: just the list, for a card that already says it's private (the Summary's).
  return bare
    ? list
    : (
      <section aria-label={t("title")} className={cn("rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2.5", className)}>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <LockIcon aria-hidden="true" className="size-3.5" />
          {t("title")}
        </p>
        {list}
      </section>
    );
}

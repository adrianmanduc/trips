"use client";

import { FileUpIcon, PlusIcon } from "lucide-react";
import { createContext, use, useState } from "react";

import { MobileActionBar } from "@/components/layout/mobile-action-bar";
import { Button } from "@/components/ui/button";
import { useCachedQueryData } from "@/hooks/use-cached-query-data";
import { useText } from "@/hooks/use-text";

import { tripQueries } from "../../api/queries";

import { DeleteTripDialog } from "./delete-trip-dialog";
import { DuplicateTripDialog } from "./duplicate-trip-dialog";
import { ImportTripDialog } from "./import-trip-dialog";
import { NewTripDialog } from "./new-trip-dialog";

import type { TripListItem } from "../../types";
import type { ReactNode } from "react";

type TripDialogs = {
  openCreate: () => void,
  openImport: () => void,
  openDuplicate: (trip: TripListItem) => void,
  openDelete: (trip: TripListItem) => void
};

const TripDialogsContext = createContext<TripDialogs | null>(null);

export function useTripDialogs(): TripDialogs {
  const value = use(TripDialogsContext);

  if (!value) {
    throw new Error("useTripDialogs needs a TripDialogsProvider");
  }

  return value;
}

/**
 * Owns the New trip, Import, Duplicate and Delete dialogs so any control on the page
 * (header, bottom bar, empty state, card menus) can open them.
 */
export function TripDialogsProvider({ children }: { children: ReactNode }) {
  const [isCreating, setIsCreating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [duplicating, setDuplicating] = useState<TripListItem | null>(null);
  const [deleting, setDeleting] = useState<TripListItem | null>(null);
  const [actions] = useState<TripDialogs>(() => ({
    openCreate: () => setIsCreating(true),
    openDelete: setDeleting,
    openDuplicate: setDuplicating,
    openImport: () => setIsImporting(true),
  }));

  return (
    <TripDialogsContext value={actions}>
      {children}
      <NewTripDialog open={isCreating} onOpenChange={setIsCreating} />
      <ImportTripDialog open={isImporting} onOpenChange={setIsImporting} />
      <DuplicateTripDialog trip={duplicating} onClose={() => setDuplicating(null)} />
      <DeleteTripDialog trip={deleting} onClose={() => setDeleting(null)} />
    </TripDialogsContext>
  );
}

/**
 * "Import" then "New trip" (the main action comes last), wherever the page shows them. The caller lays them
 * out (row, stacked, or sharing a bar), so the buttons carry no sizing.
 */
export function TripListActions({ className }: { className?: string }) {
  const t = useText("trips.list");
  const { openCreate, openImport } = useTripDialogs();

  return (
    <div className={className}>
      <Button
        size="lg"
        startContent={<FileUpIcon aria-hidden="true" />}
        variant="outline"
        onClick={openImport}
      >
        {t("import")}
      </Button>
      <Button size="lg" startContent={<PlusIcon aria-hidden="true" />} onClick={openCreate}>
        {t("newTrip")}
      </Button>
    </div>
  );
}

/** The phone bar's actions: hidden while loading and when the list is empty (the empty state has its own). */
export function TripListMobileActions() {
  // Reads the cache only: the list view (or the server prefetch) loads it.
  const data = useCachedQueryData<TripListItem[]>(tripQueries.list().queryKey);

  return data && data.length > 0
    ? <MobileActionBar><TripListActions className="flex flex-1 gap-2 *:flex-1" /></MobileActionBar>
    : null;
}

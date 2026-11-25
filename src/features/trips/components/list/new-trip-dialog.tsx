"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { CountryPicker } from "@/components/common/country-picker";
import { FormField } from "@/components/common/form-field";
import { TimeZonePicker } from "@/components/common/time-zone-picker";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { deviceTimeZone } from "@/utils/time-zones";

import { tripMutations, useCreateTrip } from "../../api/mutations";
import { toCreateTripRequest, validateNewTrip } from "../../domain/new-trip";

import { useBusyDialog } from "./use-dialog-guard";

import type { NewTripValues } from "../../domain/new-trip";

function NewTripForm({ onClose }: { onClose: () => void }) {
  const t = useText("trips.create");
  const router = useRouter();
  const showError = useRequestErrorToast();
  const create = useCreateTrip();
  const formId = useId();
  // One key per opened form: a retried or double-sent submit creates one trip.
  const [operationKey] = useState(() => globalThis.crypto.randomUUID());
  const [values, setValues] = useState<NewTripValues>(() => ({
    countries: [], endDate: "", name: "", rentsCar: false, startDate: "", timeZone: deviceTimeZone(),
  }));
  const [errors, setErrors] = useState<ReturnType<typeof validateNewTrip>>({});

  const set = <K extends keyof NewTripValues>(key: K, value: NewTripValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateNewTrip(values);
    setErrors(found);

    if (Object.keys(found).length > 0 || create.isPending) {
      return;
    }

    create.mutate(toCreateTripRequest(values, operationKey), {
      onError: (error) => showError(error),
      onSuccess: ({ tripId }) => {
        onClose();
        router.push(routes.tripPlan(tripId));
      },
    });
  };

  const message = (key: keyof NewTripValues) => (errors[key] ? t(`errors.${errors[key]}`) : undefined);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <form noValidate className="flex flex-col gap-5" id={formId} onSubmit={onSubmit}>
          <FormField error={message("name")} label={t("nameLabel")}>
            {(props) => (
              <Input
                {...props}
                autoFocus
                autoComplete="off"
                enterKeyHint="next"
                maxLength={200}
                placeholder={t("namePlaceholder")}
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
              />
            )}
          </FormField>

          <FormField hint={t("countriesHint")} label={t("countriesLabel")}>
            {(props) => (
              <CountryPicker {...props} value={values.countries} onChange={(codes) => set("countries", codes)} />
            )}
          </FormField>

          <FormField
            error={message("startDate") ?? message("endDate")}
            hint={t("datesHint")}
            label={t("datesLabel")}
          >
            {(props) => (
              <DateRangePicker
                {...props}
                value={{ endDate: values.endDate, startDate: values.startDate }}
                onChange={(range) => {
                  set("startDate", range.startDate);
                  set("endDate", range.endDate);
                }}
              />
            )}
          </FormField>

          <FormField hint={t("timeZoneHint")} label={t("timeZoneLabel")}>
            {(props) => (
              <TimeZonePicker {...props} value={values.timeZone} onChange={(zone) => set("timeZone", zone)} />
            )}
          </FormField>

          <Switch
            checked={values.rentsCar}
            description={t("rentsCarHint")}
            label={t("rentsCarLabel")}
            onCheckedChange={(checked) => set("rentsCar", checked)}
          />
        </form>
      </DialogPanel>
      <DialogFooter>
        <Button disabled={create.isPending} size="lg" variant="ghost" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button form={formId} loading={create.isPending} size="lg" type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </>
  );
}

type NewTripDialogProps = {
  open: boolean,
  onOpenChange: (open: boolean) => void
};

/** Creates a blank trip and opens it in Plan mode. A bottom sheet on phones. */
export function NewTripDialog({ onOpenChange, open }: NewTripDialogProps) {
  const guard = useBusyDialog(tripMutations.create().mutationKey);

  return (
    <Dialog open={open} onOpenChange={guard.onOpenChange(onOpenChange)}>
      <DialogContent className="sm:max-w-md">
        <NewTripForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

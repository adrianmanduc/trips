"use client";

import { CopyIcon, RefreshCwIcon } from "lucide-react";
import { useId, useState } from "react";

import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toastManager } from "@/components/ui/toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { suggestPassphrase } from "../domain/passphrase";
import { SHARE_NAME_MAX, SHARE_PASSWORD_LIMITS } from "../schema/requests";

import type { ShareAccessLevel } from "@/features/access/permissions";
import type { ReactNode } from "react";

/** Safer first: Highlights leaves private details out. */
export const SHARE_LEVELS: readonly ShareAccessLevel[] = ["highlights", "full"];

/** Copies text and says so; a refused clipboard says how to copy by hand. */
export function useCopy() {
  const t = useText("trips.share");

  return async (text: string, title: string) => {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      toastManager.add({ title, type: "success" });
    } catch {
      toastManager.add({ title: t("copyFailed"), type: "error" });
    }
  };
}

/** The address a viewer opens: this site's origin and the link's gate. */
export const shareUrl = (linkId: string) => `${globalThis.location.origin}${routes.shareGate(linkId)}`;

/** A password being chosen: starts as a suggested passphrase. */
function usePasswordDraft() {
  const [password, setPassword] = useState(suggestPassphrase);

  return { password, setPassword, tooShort: password.length < SHARE_PASSWORD_LIMITS.min };
}

/** A password field prefilled with a suggested passphrase, with regenerate and copy. */
function PasswordField({ draft, showErrors }: { draft: ReturnType<typeof usePasswordDraft>, showErrors: boolean }) {
  const t = useText("trips.share.create");
  const copy = useCopy();

  return (
    <FormField
      error={showErrors && draft.tooShort ? t("passwordTooShort", { min: SHARE_PASSWORD_LIMITS.min }) : undefined}
      hint={t("passwordHint", { min: SHARE_PASSWORD_LIMITS.min })}
      label={t("password")}
    >
      {(props) => (
        <div className="flex gap-1.5">
          <Input
            {...props}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="font-mono text-base sm:text-sm"
            maxLength={SHARE_PASSWORD_LIMITS.max}
            spellCheck={false}
            value={draft.password}
            onChange={(event) => draft.setPassword(event.target.value)}
          />
          <Button
            iconOnly
            aria-label={t("regenerate")}
            color="secondary"
            type="button"
            variant="outline"
            onClick={() => draft.setPassword(suggestPassphrase())}
          >
            <RefreshCwIcon aria-hidden="true" />
          </Button>
          <Button
            iconOnly
            aria-label={t("copyPassword")}
            color="secondary"
            type="button"
            variant="outline"
            onClick={() => void copy(draft.password, t("passwordCopied"))}
          >
            <CopyIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </FormField>
  );
}

/** Choosing what a link shows: two full-width rows that say plainly what each level reveals. */
function LevelChoice({ onChange, value }: { value: ShareAccessLevel, onChange: (level: ShareAccessLevel) => void }) {
  const t = useText("trips.share");
  const name = useId();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("create.level")}</legend>
      <div className="flex flex-col gap-2">
        {SHARE_LEVELS.map((level) => (
          <label
            key={level}
            className={cn(
              "flex cursor-pointer gap-3 rounded-xl border border-border p-3 transition-colors",
              "has-checked:border-brand/60 has-checked:bg-brand-subtle has-focus-visible:ring-2 has-focus-visible:ring-ring",
            )}
          >
            <input
              checked={value === level}
              className="mt-1 size-4 shrink-0 accent-(--brand)"
              name={name}
              type="radio"
              value={level}
              onChange={() => onChange(level)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{t(`level.${level}`)}</span>
              <span className="text-sm text-muted-foreground">{t(`levelHint.${level}`)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A dialog around one form, mounted only while open (so it starts fresh each
 * time): it can't close while saving, and shows errors once a submit was tried.
 */
function FormDialog({
  children, description, isPending, onClose, onSubmit, submitLabel, title, wide = false,
}: {
  title: string,
  description: string,
  submitLabel: string,
  isPending: boolean,
  onClose: () => void,
  /** Called on every submit while not saving; the caller checks its own fields. */
  onSubmit: () => void,
  wide?: boolean,
  children: (showErrors: boolean) => ReactNode
}) {
  const t = useText("trips.share");
  const formId = useId();
  const [tried, setTried] = useState(false);

  return (
    <Dialog open onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className={wide ? "sm:max-w-lg" : "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            noValidate
            className="flex flex-col gap-5"
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              setTried(true);

              if (!isPending) {
                onSubmit();
              }
            }}
          >
            {children(tried)}
          </form>
        </DialogPanel>
        <DialogFooter>
          <Button disabled={isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button form={formId} loading={isPending} size="lg" type="submit">{submitLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type NewLink = { name: string, accessLevel: ShareAccessLevel, password: string };

/** Name, level and password for a new link; it works as soon as it's created. */
export function CreateLinkDialog({
  isPending, onClose, onCreate,
}: { isPending: boolean, onClose: () => void, onCreate: (link: NewLink) => void }) {
  const t = useText("trips.share.create");
  const [name, setName] = useState("");
  const [accessLevel, setAccessLevel] = useState<ShareAccessLevel>("highlights");
  const draft = usePasswordDraft();

  return (
    <FormDialog
      wide
      description={t("description")}
      isPending={isPending}
      submitLabel={t("submit")}
      title={t("title")}
      onClose={onClose}
      onSubmit={() => name.trim() && !draft.tooShort && onCreate({ accessLevel, name: name.trim(), password: draft.password })}
    >
      {(showErrors) => (
        <>
          <FormField error={showErrors && !name.trim() ? t("nameRequired") : undefined} hint={t("nameHint")} label={t("name")}>
            {(props) => (
              <Input
                {...props}
                autoComplete="off"
                className="text-base sm:text-sm"
                maxLength={SHARE_NAME_MAX}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </FormField>
          <LevelChoice value={accessLevel} onChange={setAccessLevel} />
          <PasswordField draft={draft} showErrors={showErrors} />
        </>
      )}
    </FormDialog>
  );
}

/** A new password for an existing link, suggested and editable. */
export function PasswordDialog({
  isPending, linkName, onClose, onSave,
}: { linkName: string, isPending: boolean, onClose: () => void, onSave: (password: string) => void }) {
  const t = useText("trips.share.passwordDialog");
  const draft = usePasswordDraft();

  return (
    <FormDialog
      description={t("description")}
      isPending={isPending}
      submitLabel={t("submit")}
      title={t("title", { name: linkName })}
      onClose={onClose}
      onSubmit={() => !draft.tooShort && onSave(draft.password)}
    >
      {(showErrors) => <PasswordField draft={draft} showErrors={showErrors} />}
    </FormDialog>
  );
}

/**
 * Shown once after creating a link or setting a new password: the link and
 * its password, to send on. Always mounted (unlike the forms) so its content
 * stays while it animates closed.
 */
export function ReadyDialog({ onClose, ready }: { ready: { linkId: string, password: string } | null, onClose: () => void }) {
  const t = useText("trips.share.ready");
  const tShare = useText("trips.share");
  const copy = useCopy();
  const url = ready ? shareUrl(ready.linkId) : "";

  return (
    <Dialog open={ready !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          <FormField label={t("link")}>
            {(props) => <Input {...props} readOnly className="text-base sm:text-sm" value={url} onFocus={(event) => event.target.select()} />}
          </FormField>
          <FormField label={t("password")}>
            {(props) => <Input {...props} readOnly className="font-mono text-base sm:text-sm" value={ready?.password ?? ""} onFocus={(event) => event.target.select()} />}
          </FormField>
        </DialogPanel>
        <DialogFooter>
          <Button size="lg" variant="ghost" onClick={onClose}>{t("done")}</Button>
          <Button size="lg" onClick={() => ready && void copy(t("message", { password: ready.password, url }), tShare("copiedBoth"))}>
            <CopyIcon aria-hidden="true" />
            {t("copyBoth")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { CopyIcon, RefreshCwIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toastManager } from "@/components/ui/toast";
import { FormField } from "@/features/trips/components/list/form-field";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { suggestPassphrase } from "../domain/passphrase";
import { SHARE_PASSWORD_LIMITS } from "../schema/requests";

import type { ShareAccessLevel } from "@/features/access/permissions";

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

/** The address a viewer opens: this site's origin and the link's path. */
export const shareUrl = (linkId: string) => `${globalThis.location.origin}/share/${linkId}`;

/** A password field prefilled with a suggested passphrase, with regenerate and copy. */
function PasswordField({ error, onChange, value }: { value: string, onChange: (value: string) => void, error?: string }) {
  const t = useText("trips.share.create");
  const copy = useCopy();

  return (
    <FormField error={error} hint={t("passwordHint", { min: SHARE_PASSWORD_LIMITS.min })} label={t("password")}>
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
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <Button
            iconOnly
            aria-label={t("regenerate")}
            color="secondary"
            type="button"
            variant="outline"
            onClick={() => onChange(suggestPassphrase())}
          >
            <RefreshCwIcon aria-hidden="true" />
          </Button>
          <Button
            iconOnly
            aria-label={t("copyPassword")}
            color="secondary"
            type="button"
            variant="outline"
            onClick={() => void copy(value, t("passwordCopied"))}
          >
            <CopyIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </FormField>
  );
}

const passwordProblem = (password: string) => password.length < SHARE_PASSWORD_LIMITS.min;

/** Choosing what a link shows: two cards that say plainly what each level reveals. */
function LevelChoice({ onChange, value }: { value: ShareAccessLevel, onChange: (level: ShareAccessLevel) => void }) {
  const t = useText("trips.share");
  const name = useId();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("create.level")}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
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

type NewLink = { name: string, accessLevel: ShareAccessLevel, password: string };

/** Name, level and password for a new link; it works as soon as it's created. */
export function CreateLinkDialog({
  isPending, onClose, onCreate, open,
}: { open: boolean, isPending: boolean, onClose: () => void, onCreate: (link: NewLink) => void }) {
  const t = useText("trips.share.create");
  const formId = useId();
  const [name, setName] = useState("");
  const [accessLevel, setAccessLevel] = useState<ShareAccessLevel>("highlights");
  const [password, setPassword] = useState(suggestPassphrase);
  const [tried, setTried] = useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);

    if (name.trim() && !passwordProblem(password) && !isPending) {
      onCreate({ accessLevel, name: name.trim(), password });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form noValidate className="flex flex-col gap-5" id={formId} onSubmit={submit}>
            <FormField error={tried && !name.trim() ? t("nameRequired") : undefined} hint={t("nameHint")} label={t("name")}>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="off"
                  className="text-base sm:text-sm"
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              )}
            </FormField>
            <LevelChoice value={accessLevel} onChange={setAccessLevel} />
            <PasswordField
              error={tried && passwordProblem(password) ? t("passwordTooShort", { min: SHARE_PASSWORD_LIMITS.min }) : undefined}
              value={password}
              onChange={setPassword}
            />
          </form>
        </DialogPanel>
        <DialogFooter>
          <Button disabled={isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button form={formId} loading={isPending} size="lg" type="submit">{t("submit")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A new password for an existing link, suggested and editable. */
export function PasswordDialog({
  isPending, linkName, onClose, onSave,
}: { linkName: string | null, isPending: boolean, onClose: () => void, onSave: (password: string) => void }) {
  const t = useText("trips.share");
  const formId = useId();
  const [password, setPassword] = useState(suggestPassphrase);
  const [tried, setTried] = useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);

    if (!passwordProblem(password) && !isPending) {
      onSave(password);
    }
  };

  return (
    <Dialog open={linkName !== null} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{t("passwordDialog.title", { name: linkName ?? "" })}</DialogTitle>
          <DialogDescription>{t("passwordDialog.description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form noValidate id={formId} onSubmit={submit}>
            <PasswordField
              error={tried && passwordProblem(password) ? t("create.passwordTooShort", { min: SHARE_PASSWORD_LIMITS.min }) : undefined}
              value={password}
              onChange={setPassword}
            />
          </form>
        </DialogPanel>
        <DialogFooter>
          <Button disabled={isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button form={formId} loading={isPending} size="lg" type="submit">{t("passwordDialog.submit")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shown once after creating a link or setting a new password: the link and its password, to send on. */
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

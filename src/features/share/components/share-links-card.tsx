"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CopyIcon, EyeIcon, KeyRoundIcon, Link2Icon, MoreHorizontalIcon, PlusIcon, ShieldCheckIcon, Trash2Icon
} from "lucide-react";
import { useFormatter, useNow } from "next-intl";
import { useState } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { SettingsCard } from "@/components/common/settings-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toastManager } from "@/components/ui/toast";
import { useCopy } from "@/hooks/use-copy";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import {
  useCreateShareLink, useDeleteShareLink, useSetShareLinkPassword, useUpdateShareLink
} from "../api/mutations";
import { shareQueries } from "../api/queries";

import {
  CreateLinkDialog, PasswordDialog, ReadyDialog, SHARE_LEVELS, shareUrl
} from "./share-link-dialogs";

import type { ShareLink } from "../types";
import type { ShareAccessLevel } from "@/features/access/permissions";

const LEVEL_CHIP: Record<ShareAccessLevel, string> = {
  full: "bg-warning/15 text-warning-foreground",
  highlights: "bg-brand-subtle text-brand-text",
};

const otherLevel = (level: ShareAccessLevel): ShareAccessLevel => (level === "full" ? "highlights" : "full");

function LinkRow({
  link, onChangeLevel, onDelete, onNewPassword, onToggle, toggling,
}: {
  link: ShareLink,
  toggling: boolean,
  onToggle: (enabled: boolean) => void,
  onChangeLevel: () => void,
  onNewPassword: () => void,
  onDelete: () => void
}) {
  const t = useText("trips.share");
  const format = useFormatter();
  // "Last opened 5 minutes ago" moves on while Settings stays open.
  const now = useNow({ updateInterval: 60_000 });
  const copy = useCopy();
  const status = !link.enabled
    ? t("offHint")
    : link.lastUsedAt
      ? t("lastOpened", { when: format.relativeTime(new Date(link.lastUsedAt), now) })
      : t("neverOpened");

  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Link2Icon aria-hidden="true" className={cn("mt-0.5 size-4.5 shrink-0", link.enabled ? "text-brand-text" : "text-muted-foreground")} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("font-medium wrap-anywhere", !link.enabled && "text-muted-foreground")}>{link.name}</span>
            <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-medium", LEVEL_CHIP[link.accessLevel])}>{t(`level.${link.accessLevel}`)}</span>
          </p>
          <p className="text-sm text-muted-foreground">{status}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 ps-7.5 sm:ps-0">
        <Switch
          aria-label={t("switchLabel", { name: link.name })}
          checked={link.enabled}
          disabled={toggling}
          onCheckedChange={onToggle}
        />
        <Button
          color="secondary"
          disabled={!link.enabled}
          size="sm"
          variant="outline"
          onClick={() => void copy(shareUrl(link.id), t("copied"))}
        >
          <CopyIcon aria-hidden="true" />
          {t("copyLink")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button iconOnly aria-label={t("actions", { name: link.name })} color="secondary" size="sm" variant="ghost" />}>
            <MoreHorizontalIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem onClick={onChangeLevel}>
              <ShieldCheckIcon aria-hidden="true" />
              {t("changeTo", { level: t(`level.${otherLevel(link.accessLevel)}`) })}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onNewPassword}>
              <KeyRoundIcon aria-hidden="true" />
              {t("newPassword")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2Icon aria-hidden="true" />
              {t("delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

/**
 * Settings → Share links, for planners: each link's name, level, on/off and
 * when it was last opened; create one (live at once, with a suggested
 * password shown once); copy it; change its level, set a new password or
 * delete it, each after a confirmation. Level and password changes and
 * switching off end the link's open sessions.
 */
/** Which dialog is open, with the link it acts on. */
type OpenDialog =
  | { kind: "create" }
  | { kind: "password", link: ShareLink }
  | { kind: "level", link: ShareLink, level: ShareAccessLevel }
  | { kind: "delete", link: ShareLink };

export function ShareLinksCard({ tripId }: { tripId: string }) {
  const t = useText("trips.share");
  const showError = useRequestErrorToast();
  const links = useQuery(shareQueries.list(tripId));
  const create = useCreateShareLink(tripId);
  const update = useUpdateShareLink(tripId);
  const setPassword = useSetShareLinkPassword(tripId);
  const remove = useDeleteShareLink(tripId);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [ready, setReady] = useState<{ linkId: string, password: string } | null>(null);
  const close = () => setDialog(null);
  const onError = (error: unknown) => showError(error);
  const done = (title: string) => () => toastManager.add({ title, type: "success" });

  const body = links.isPending
    ? <Skeleton className="h-12 w-full rounded-xl" />
    : links.isError
      ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-destructive">{t("loadFailed")}</p>
          <Button color="secondary" size="sm" variant="outline" onClick={() => void links.refetch()}>{t("retry")}</Button>
        </div>
      )
      : links.data.length === 0
        ? <p className="text-sm text-muted-foreground">{t("empty")}</p>
        : (
          <ul className="divide-y divide-border/70">
            {links.data.map((link) => (
              <LinkRow
                key={link.id}
                link={link}
                toggling={update.isPending && update.variables.linkId === link.id}
                onChangeLevel={() => setDialog({ kind: "level", level: otherLevel(link.accessLevel), link })}
                onDelete={() => setDialog({ kind: "delete", link })}
                onNewPassword={() => setDialog({ kind: "password", link })}
                onToggle={(enabled) => update.mutate({ input: { enabled }, linkId: link.id }, {
                  onError,
                  onSuccess: done(t(enabled ? "turnedOn" : "turnedOff", { name: link.name })),
                })}
              />
            ))}
          </ul>
        );

  return (
    <>
      <SettingsCard
        action={(
          <Button color="secondary" size="sm" variant="outline" onClick={() => setDialog({ kind: "create" })}>
            <PlusIcon aria-hidden="true" />
            {t("add")}
          </Button>
        )}
        title={t("title")}
      >
        <p className="max-w-prose text-sm text-muted-foreground">{t("description")}</p>
        {body}
        {/* What each level shows, before sending a link; a new tab keeps Settings open. */}
        <div className="flex flex-wrap gap-2">
          {SHARE_LEVELS.map((level) => (
            <Button
              key={level}
              color="secondary"
              href={routes.tripPreview(tripId, level)}
              rel="noopener"
              size="sm"
              target="_blank"
              variant="outline"
            >
              <EyeIcon aria-hidden="true" />
              {t("preview", { level: t(`level.${level}`) })}
            </Button>
          ))}
        </div>
      </SettingsCard>
      {dialog?.kind === "create" && (
        <CreateLinkDialog
          isPending={create.isPending}
          onClose={close}
          onCreate={(link) => create.mutate(link, {
            onError,
            onSuccess: ({ id }) => {
              close();
              done(t("created"))();
              setReady({ linkId: id, password: link.password });
            },
          })}
        />
      )}
      {dialog?.kind === "password" && (
        <PasswordDialog
          isPending={setPassword.isPending}
          linkName={dialog.link.name}
          onClose={close}
          onSave={(password) => setPassword.mutate({ linkId: dialog.link.id, password }, {
            onError,
            onSuccess: () => {
              close();
              done(t("passwordSet"))();
              setReady({ linkId: dialog.link.id, password });
            },
          })}
        />
      )}
      <ReadyDialog ready={ready} onClose={() => setReady(null)} />
      {dialog?.kind === "level" && (
        <ConfirmationDialog
          open
          cancelLabel={t("cancel")}
          confirmLabel={t("levelConfirm.confirm", { level: t(`level.${dialog.level}`) })}
          description={t(`levelConfirm.${dialog.level}`)}
          title={t("levelConfirm.title", { level: t(`level.${dialog.level}`), name: dialog.link.name })}
          onConfirm={() => update.mutate({ input: { accessLevel: dialog.level }, linkId: dialog.link.id }, { onError, onSuccess: done(t("updated")) })}
          onOpenChange={(open) => !open && close()}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmationDialog
          open
          cancelLabel={t("cancel")}
          confirmLabel={t("deleteConfirm.confirm")}
          description={t("deleteConfirm.description")}
          icon={<Trash2Icon aria-hidden="true" className="size-4" />}
          title={t("deleteConfirm.title", { name: dialog.link.name })}
          onConfirm={() => remove.mutate(dialog.link.id, { onError, onSuccess: done(t("deleted")) })}
          onOpenChange={(open) => !open && close()}
        />
      )}
    </>
  );
}

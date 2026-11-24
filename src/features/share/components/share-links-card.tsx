"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CopyIcon, EyeIcon, KeyRoundIcon, Link2Icon, MoreHorizontalIcon, PlusIcon, ShieldCheckIcon, Trash2Icon
} from "lucide-react";
import { useFormatter } from "next-intl";
import { useState } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toastManager } from "@/components/ui/toast";
import { SettingsCard } from "@/features/trips/components/views/settings-card";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import {
  useCreateShareLink, useDeleteShareLink, useSetShareLinkPassword, useUpdateShareLink
} from "../api/mutations";
import { shareQueries } from "../api/queries";

import {
  CreateLinkDialog, PasswordDialog, ReadyDialog, SHARE_LEVELS, shareUrl, useCopy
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
  const copy = useCopy();
  const status = !link.enabled
    ? t("offHint")
    : link.lastUsedAt
      ? t("lastOpened", { when: format.relativeTime(new Date(link.lastUsedAt)) })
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
export function ShareLinksCard({ tripId }: { tripId: string }) {
  const t = useText("trips.share");
  const showError = useRequestErrorToast();
  const links = useQuery(shareQueries.list(tripId));
  const create = useCreateShareLink(tripId);
  const update = useUpdateShareLink(tripId);
  const setPassword = useSetShareLinkPassword(tripId);
  const remove = useDeleteShareLink(tripId);
  const [creating, setCreating] = useState(false);
  const [ready, setReady] = useState<{ linkId: string, password: string } | null>(null);
  const [passwordFor, setPasswordFor] = useState<ShareLink | null>(null);
  const [levelFor, setLevelFor] = useState<ShareLink | null>(null);
  const [deleting, setDeleting] = useState<ShareLink | null>(null);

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
                onChangeLevel={() => setLevelFor(link)}
                onDelete={() => setDeleting(link)}
                onNewPassword={() => setPasswordFor(link)}
                onToggle={(enabled) => update.mutate({ input: { enabled }, linkId: link.id }, {
                  onError: (error) => showError(error),
                  onSuccess: () => toastManager.add({ title: t(enabled ? "turnedOn" : "turnedOff", { name: link.name }), type: "success" }),
                })}
              />
            ))}
          </ul>
        );

  return (
    <>
      <SettingsCard
        action={(
          <Button color="secondary" size="sm" variant="outline" onClick={() => setCreating(true)}>
            <PlusIcon aria-hidden="true" />
            {t("add")}
          </Button>
        )}
        title={t("title")}
      >
        <p className="max-w-prose text-sm text-muted-foreground">{t("description")}</p>
        {body}
        {/* What each level shows, before sending a link. */}
        <div className="flex flex-wrap gap-2">
          {SHARE_LEVELS.map((level) => (
            <Button key={level} color="secondary" href={routes.tripPreview(tripId, level)} size="sm" variant="ghost">
              <EyeIcon aria-hidden="true" />
              {t("preview", { level: t(`level.${level}`) })}
            </Button>
          ))}
        </div>
      </SettingsCard>
      {/* Mounted only while open, so each new link starts with a fresh suggested password. */}
      {creating && (
        <CreateLinkDialog
          open
          isPending={create.isPending}
          onClose={() => setCreating(false)}
          onCreate={(link) => create.mutate(link, {
            onError: (error) => showError(error),
            onSuccess: ({ id }) => {
              setCreating(false);
              toastManager.add({ title: t("created"), type: "success" });
              setReady({ linkId: id, password: link.password });
            },
          })}
        />
      )}
      {passwordFor && (
        <PasswordDialog
          isPending={setPassword.isPending}
          linkName={passwordFor.name}
          onClose={() => setPasswordFor(null)}
          onSave={(password) => setPassword.mutate({ linkId: passwordFor.id, password }, {
            onError: (error) => showError(error),
            onSuccess: () => {
              setPasswordFor(null);
              toastManager.add({ title: t("passwordSet"), type: "success" });
              setReady({ linkId: passwordFor.id, password });
            },
          })}
        />
      )}
      <ReadyDialog ready={ready} onClose={() => setReady(null)} />
      <ConfirmationDialog
        cancelLabel={t("cancel")}
        confirmLabel={levelFor ? t("levelConfirm.confirm", { level: t(`level.${otherLevel(levelFor.accessLevel)}`) }) : ""}
        description={levelFor ? t(`levelConfirm.${otherLevel(levelFor.accessLevel)}`) : ""}
        open={levelFor !== null}
        title={levelFor ? t("levelConfirm.title", { level: t(`level.${otherLevel(levelFor.accessLevel)}`), name: levelFor.name }) : ""}
        onConfirm={() => levelFor && update.mutate({ input: { accessLevel: otherLevel(levelFor.accessLevel) }, linkId: levelFor.id }, {
          onError: (error) => showError(error),
          onSuccess: () => toastManager.add({ title: t("updated"), type: "success" }),
        })}
        onOpenChange={(open) => !open && setLevelFor(null)}
      />
      <ConfirmationDialog
        cancelLabel={t("cancel")}
        confirmLabel={t("deleteConfirm.confirm")}
        description={t("deleteConfirm.description")}
        icon={<Trash2Icon aria-hidden="true" className="size-4" />}
        open={deleting !== null}
        title={t("deleteConfirm.title", { name: deleting?.name ?? "" })}
        onConfirm={() => deleting && remove.mutate(deleting.id, {
          onError: (error) => showError(error),
          onSuccess: () => toastManager.add({ title: t("deleted"), type: "success" }),
        })}
        onOpenChange={(open) => !open && setDeleting(null)}
      />
    </>
  );
}

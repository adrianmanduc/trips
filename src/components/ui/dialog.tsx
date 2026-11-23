"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { Button } from "@/components/ui/button";
import { IconX } from "@/components/ui/icons/icon-x";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

const Dialog = DialogPrimitive.Root;
const DialogPortal = DialogPrimitive.Portal;

function DialogTrigger(props: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogClose(props: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogBackdrop({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      className={cn(
        `
          fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0
          data-starting-style:opacity-0 motion-reduce:transition-none dark:bg-black/65
        `,
        className
      )}
      data-slot="dialog-backdrop"
      {...props}
    />
  );
}

function DialogViewport({ className, ...props }: DialogPrimitive.Viewport.Props) {
  return (
    <DialogPrimitive.Viewport
      className={cn(
        "fixed inset-0 z-50 grid grid-rows-[1fr_auto_2fr] justify-items-center p-4 sm:p-6",
        className
      )}
      data-slot="dialog-viewport"
      {...props}
    />
  );
}

/**
 * The dialog surface. On phones (`bottomStickOnMobile`, the default) it is a
 * bottom sheet: full width, rounded top, a grab handle, clear of the home
 * indicator, sliding up from the edge. From `sm` it is a centred card.
 */
function DialogPopup({
  bottomStickOnMobile = true,
  children,
  className,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean,
  bottomStickOnMobile?: boolean
}) {
  const t = useText("common");

  return (
    <DialogPortal>
      <DialogBackdrop />
      <DialogViewport className={cn(bottomStickOnMobile && "max-sm:grid-rows-[1fr_auto] max-sm:p-0 max-sm:pt-10")}>
        <DialogPrimitive.Popup
          className={cn(
            `
              relative row-start-2 flex max-h-full min-h-0 w-full max-w-lg min-w-0 translate-y-[calc(-1rem*var(--nested-dialogs))] scale-[calc(1-0.06*var(--nested-dialogs))]
              flex-col overflow-hidden rounded-2xl border border-border/70 bg-popover
              text-start text-popover-foreground
              shadow-[0_1px_2px_rgb(0_0_0/0.06),0_24px_64px_-12px_rgb(0_0_0/0.28)] transition-[scale,opacity,translate]
              duration-200 ease-out outline-none
              data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0
              motion-reduce:transition-none
            `,
            bottomStickOnMobile &&
              `
                max-sm:max-h-[92svh] max-sm:max-w-none max-sm:rounded-t-3xl max-sm:rounded-b-none
                max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[env(safe-area-inset-bottom)]
                max-sm:data-ending-style:translate-y-full max-sm:data-ending-style:scale-100 max-sm:data-ending-style:opacity-100
                max-sm:data-starting-style:translate-y-full max-sm:data-starting-style:scale-100 max-sm:data-starting-style:opacity-100
              `,
            className
          )}
          data-slot="dialog-popup"
          {...props}
        >
          {bottomStickOnMobile && (
            <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" />
          )}
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close
              aria-label={t("close")}
              className="absolute inset-e-3 top-3 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground max-sm:top-5"
              render={<Button size="icon" variant="ghost" />}
            >
              <IconX />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Popup>
      </DialogViewport>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1.5 px-6 pe-14 pt-6 pb-5 text-start max-sm:pt-4", className)}
      data-slot="dialog-header"
      {...props}
    />
  );
}

/**
 * Dialog actions: right-aligned from `sm`; on phones stacked full width with
 * the primary action (last child) on top, within thumb reach.
 */
function DialogFooter({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  /** `bare` drops the top spacing, for forms whose last field already ends with space. */
  variant?: "default" | "bare"
}) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse gap-2 px-6 pb-6 sm:flex-row sm:items-center sm:justify-end",
        variant === "default" && "pt-4",
        className
      )}
      data-slot="dialog-footer"
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      className={cn("font-heading text-xl leading-7 font-semibold tracking-tight text-balance", className)}
      data-slot="dialog-title"
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      className={cn("text-base leading-6 text-muted-foreground sm:text-sm sm:leading-5", className)}
      data-slot="dialog-description"
      {...props}
    />
  );
}

function DialogPanel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <ScrollArea>
      <div className={cn("px-6 pb-2", className)} data-slot="dialog-panel" {...props} />
    </ScrollArea>
  );
}

export {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogPopup as DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogBackdrop as DialogOverlay,
  DialogPanel,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  DialogViewport
};

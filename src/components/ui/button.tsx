"use client";

import { Button as BaseButton } from "@base-ui/react/button";

import { type VariantProps, cva } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import NextLink from "next/link";

import * as React from "react";

import { cn } from "@/utils/styles";

import type { ButtonProps as BaseButtonProps } from "@base-ui/react/button";
import type { LinkProps } from "next/link";

const buttonVariants = cva(
  `
    touch-target relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium
    whitespace-nowrap transition-colors outline-none hover:cursor-pointer
    focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background 
    disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50
    aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50
    data-disabled:pointer-events-none data-disabled:opacity-50
    [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4
  `,
  {
    variants: {
      color: {
        accent: "",
        brand: "",
        destructive: "",
        primary: "",
        secondary: "",
        success: "",
        warning: "",
      },
      size: {
        icon: "size-9",
        lg: "h-10 px-5",
        md: "h-9 px-4",
        // 14px text on phones, where the small size still has to be easy to read; compact from sm.
        sm: "h-9 px-3 text-sm sm:h-8 sm:text-xs",
      },
      variant: {
        filled: "",
        flat: "",
        ghost: "",
        outline: "border",
      },
    },
    defaultVariants: {
      color: "primary",
      size: "md",
      variant: "filled",
    },
  },
);

type ButtonColor = NonNullable<VariantProps<typeof buttonVariants>["color"]>;
type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;

const buttonColorVariants = {
  accent: {
    filled:
      "bg-accent text-accent-foreground hover:bg-accent/80",
    flat:
      "bg-accent/60 text-accent-foreground hover:bg-accent",
    ghost: "text-accent-foreground hover:bg-accent",
    outline:
      "border-accent-foreground/20 text-accent-foreground hover:bg-accent",
  },
  brand: {
    filled: "bg-brand text-brand-foreground hover:bg-brand/90",
    flat: "bg-brand/10 text-brand-text hover:bg-brand/20",
    ghost: "text-brand-text hover:bg-brand/10",
    outline: "border-brand text-brand-text hover:bg-brand/10",
  },
  destructive: {
    filled:
      "bg-destructive text-destructive-foreground hover:bg-destructive/90",
    flat: "bg-destructive/10 text-destructive hover:bg-destructive/20",
    ghost: "text-destructive hover:bg-destructive/10",
    outline:
      "border-destructive text-destructive hover:bg-destructive/10",
  },
  // Only the filled button carries the primary colour (Sky in light, Paper in
  // dark); the quieter variants stay neutral so colour marks the main action.
  primary: {
    filled: "bg-primary text-primary-foreground hover:bg-primary/90",
    flat: "bg-muted text-foreground hover:bg-muted/70",
    ghost: "text-foreground hover:bg-muted",
    outline: "border-border bg-card text-foreground hover:bg-muted",
  },
  secondary: {
    filled:
      "bg-secondary text-secondary-foreground hover:bg-secondary-foreground/20",
    flat:
      "bg-secondary text-secondary-foreground hover:bg-secondary-foreground/20",
    ghost: "text-secondary-foreground hover:bg-secondary-foreground/20",
    // Hover fills with the border's own soft surface, so the button stays light on a card.
    outline:
      "border-secondary text-secondary-foreground hover:bg-secondary",
  },
  success: {
    filled: "bg-success text-success-foreground hover:bg-success/90",
    flat: "bg-success/10 text-success hover:bg-success/20",
    ghost: "text-success hover:bg-success/10",
    outline: "border-success text-success hover:bg-success/10",
  },
  warning: {
    filled: "bg-warning text-warning-foreground hover:bg-warning/90",
    flat: "bg-warning/15 text-warning-foreground hover:bg-warning/25",
    ghost: "text-warning-foreground hover:bg-warning/20",
    outline:
      "border-warning text-warning-foreground hover:bg-warning/20",
  },
} satisfies Record<ButtonColor, Record<ButtonVariant, string>>;

type ButtonPrimitiveProps = Omit<
  BaseButtonProps,
  "children" | "className" | "disabled" | "nativeButton" | "ref" | "render"
>;

type ButtonLinkProps = Pick<
  LinkProps,
  | "as"
  | "onNavigate"
  | "prefetch"
  | "replace"
  | "scroll"
  | "shallow"
  | "transitionTypes"
> & {
  href?: LinkProps["href"],
  rel?: React.AnchorHTMLAttributes<HTMLAnchorElement>["rel"],
  target?: React.AnchorHTMLAttributes<HTMLAnchorElement>["target"]
};

export type ButtonProps = ButtonPrimitiveProps &
  VariantProps<typeof buttonVariants> &
  ButtonLinkProps & {
    children?: React.ReactNode,
    className?: string,
    disabled?: boolean,
    endContent?: React.ReactNode,
    fullWidth?: boolean,
    iconOnly?: boolean,
    loading?: boolean,
    ref?: React.Ref<HTMLElement>,
    startContent?: React.ReactNode
  };

export { buttonVariants };

type ButtonStyle = {
  color?: keyof typeof buttonColorVariants,
  variant?: keyof (typeof buttonColorVariants)["primary"],
  size?: VariantProps<typeof buttonVariants>["size"],
  className?: string
};

/**
 * A button's classes for an element `Button` can't render, such as an
 * `<a download>` (a file download is not a page navigation).
 */
export function buttonClassName({
  className, color = "primary", size = "md", variant = "filled",
}: ButtonStyle = {}): string {
  return cn(buttonVariants({ color, size, variant }), buttonColorVariants[color][variant], className);
}

export function Button({
  as,
  children,
  className,
  color,
  disabled = false,
  endContent,
  fullWidth = false,
  href,
  iconOnly = false,
  loading = false,
  onNavigate,
  prefetch,
  ref,
  rel,
  replace,
  scroll,
  shallow,
  size,
  startContent,
  target,
  transitionTypes,
  type,
  variant,
  ...buttonProps
}: ButtonProps) {
  const resolvedColor = color ?? "primary";
  const resolvedSize = iconOnly ? "icon" : (size ?? "md");
  const resolvedVariant = variant ?? "filled";
  const isDisabled = disabled || loading;
  const hasHref = href !== undefined;

  const classes = cn(
    buttonVariants({
      color: resolvedColor,
      size: resolvedSize,
      variant: resolvedVariant,
    }),
    buttonColorVariants[resolvedColor][resolvedVariant],
    fullWidth && "w-full",
    className,
  );

  const content = (
    <>
      <span
        className={cn(
          "inline-flex min-w-0 items-center justify-center gap-2",
          loading && "opacity-0",
        )}
      >
        {startContent}
        {children}
        {endContent}
      </span>
      {loading && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <LoaderCircle className="motion-safe:animate-spin" />
        </span>
      )}
    </>
  );

  // A link styled as a button keeps link semantics (role, keyboard, "open in
  // new tab"); Base UI's Button would announce it as a button. Like the app's
  // Link, it does not prefetch unless asked to.
  if (hasHref) {
    return (
      <NextLink
        ref={ref as React.Ref<HTMLAnchorElement>}
        aria-current={buttonProps["aria-current"]}
        aria-describedby={buttonProps["aria-describedby"]}
        aria-disabled={isDisabled || undefined}
        aria-label={buttonProps["aria-label"]}
        as={as}
        className={classes}
        data-slot="button"
        href={href}
        id={buttonProps.id}
        prefetch={prefetch ?? false}
        rel={rel}
        replace={replace}
        scroll={scroll}
        shallow={shallow}
        tabIndex={isDisabled ? -1 : undefined}
        target={target}
        title={buttonProps.title}
        transitionTypes={transitionTypes}
        onClick={buttonProps.onClick as React.MouseEventHandler<HTMLAnchorElement> | undefined}
        onNavigate={onNavigate}
      >
        {content}
      </NextLink>
    );
  }

  return (
    <BaseButton
      {...buttonProps}
      ref={ref}
      aria-busy={loading || undefined}
      className={classes}
      data-slot="button"
      disabled={isDisabled}
      type={type}
    >
      {content}
    </BaseButton>
  );
}

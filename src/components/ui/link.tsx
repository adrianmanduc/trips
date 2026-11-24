import NextLink, { type LinkProps } from "next/link";

import type { AnchorHTMLAttributes, PropsWithChildren } from "react";

type AppLinkProps<RouteType extends string = string> = PropsWithChildren<
  LinkProps<RouteType> &
    Pick<
      AnchorHTMLAttributes<HTMLAnchorElement>,
      "aria-current" | "aria-label" | "className" | "id" | "onClick" | "rel" | "target" | "title"
    > & { "data-card-link"?: string }
>;

export function Link<RouteType extends string = string>({
  children,
  prefetch = false,
  ...rest
}: AppLinkProps<RouteType>) {
  return (
    <NextLink prefetch={prefetch} {...rest}>
      {children}
    </NextLink>
  );
}

import Link from "next/link";

import { brand } from "@/utils/brand";
import { cn } from "@/utils/styles";

import type { Route } from "next";

type LogoVariant = "icon" | "logo";
type LogoSize = "2xs" | "xs" | "sm" | "md" | "lg";

export type LogoProps = {
  /** `icon` renders the route mark only, `logo` the mark with the TRIPS wordmark. */
  variant?: LogoVariant,
  size?: LogoSize,
  href?: Route,
  className?: string
};

/*
 * TRIPS brand kit (docs/brand/README.md): a route on a 9x7 dot grid, an
 * origin dot and a destination marker in the brand colour, and TRIPS in 5x7
 * dot lettering. Drawn inline so the route and lettering follow `foreground`
 * and the marker follows `brand` in both themes (Ink/Paper, Sky Deep/Sky).
 * Coordinates match trips-horizontal.svg (viewBox 343x88).
 */
const MARK_RADIUS = 5;
const ROUTE_DOTS = [
  [44, 44], [57, 44], [70, 44], [83, 44], [44, 57], [44, 70], [18, 83], [31, 83], [44, 83],
] as const;
const ACCENT_DOTS = [
  [83, 5], [96, 5], [109, 5], [83, 18], [109, 18], [83, 31], [96, 31], [109, 31], [96, 44], [5, 83],
] as const;

/** 5x7 dot glyphs, one string per row, `#` = lit. */
const GLYPHS = {
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
} as const;
const WORD = ["T", "R", "I", "P", "S"] as const;
const TEXT_X = 156.93;
const TEXT_Y = 24.5;
const TEXT_PITCH = 6.5;
const TEXT_RADIUS = 2.93;
const LETTER_COLUMNS = 6;

const TEXT_DOTS = WORD.flatMap((letter, letterIndex) =>
  GLYPHS[letter].flatMap((row, rowIndex) =>
    [...row].flatMap((cell, columnIndex) =>
      cell === "#"
        ? [[
          TEXT_X + (letterIndex * LETTER_COLUMNS + columnIndex) * TEXT_PITCH,
          TEXT_Y + rowIndex * TEXT_PITCH,
        ] as const]
        : [])));

/** Shared with brand illustrations that animate or extend the mark. */
export const logoGeometry = {
  accentDots: ACCENT_DOTS,
  /** The mark's 9x7 grid: x 5..109 and y 5..83 in 13-unit steps. */
  grid: { columns: 9, origin: 5, rows: 7, step: 13 },
  markRadius: MARK_RADIUS,
  markViewBox: "0 0 114 88",
  routeDots: ROUTE_DOTS,
  textDots: TEXT_DOTS,
  textRadius: TEXT_RADIUS,
  viewBox: "0 0 343 88",
} as const;

// Lockup heights from `xs` up keep the wordmark at or above the kit's 140px
// minimum width. `2xs` (about 110px) is for the footer sign-off only.
const SIZE_CLASSES: Record<LogoSize, { icon: string, logo: string }> = {
  "2xs": { icon: "h-5", logo: "h-7" },
  xs: { icon: "h-6", logo: "h-9" },
  sm: { icon: "h-7", logo: "h-9" },
  md: { icon: "h-9", logo: "h-11" },
  lg: { icon: "h-12", logo: "h-14" },
};

function LogoArt({ className, variant }: { className?: string, variant: LogoVariant }) {
  const isIcon = variant === "icon";

  return (
    <svg
      aria-hidden="true"
      className={cn("w-auto shrink-0", className)}
      viewBox={isIcon ? logoGeometry.markViewBox : logoGeometry.viewBox}
    >
      <g className="fill-foreground">
        {ROUTE_DOTS.map(([cx, cy]) => <circle key={`r${cx}-${cy}`} cx={cx} cy={cy} r={MARK_RADIUS} />)}
      </g>
      <g className="fill-brand">
        {ACCENT_DOTS.map(([cx, cy]) => <circle key={`a${cx}-${cy}`} cx={cx} cy={cy} r={MARK_RADIUS} />)}
      </g>
      {!isIcon && (
        <g className="fill-foreground">
          {TEXT_DOTS.map(([cx, cy]) => <circle key={`t${cx}-${cy}`} cx={cx} cy={cy} r={TEXT_RADIUS} />)}
        </g>
      )}
    </svg>
  );
}

function Logo({ className, href, size = "md", variant = "logo" }: LogoProps) {
  const content = <LogoArt className={SIZE_CLASSES[size][variant]} variant={variant} />;
  const classes = cn("inline-flex items-center", className);

  if (href) {
    return (
      <Link aria-label={brand.name} className={classes} href={href}>
        {content}
      </Link>
    );
  }

  return (
    <div aria-label={brand.name} className={classes} role="img">
      {content}
    </div>
  );
}

export { Logo };

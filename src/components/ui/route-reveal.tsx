import { logoGeometry } from "@/components/ui/logo";
import { cn } from "@/utils/styles";

type Dot = readonly [number, number];
type Kind = "route" | "accent";

const {
  accentDots, grid, markRadius, routeDots, textDots, textRadius, viewBox,
} = logoGeometry;

/** The mark in travel order: origin, the dotted path, then the destination marker traced as a loop. */
const TRAVEL_ORDER: readonly (readonly [number, number, Kind])[] = [
  [5, 83, "accent"],
  [18, 83, "route"], [31, 83, "route"], [44, 83, "route"],
  [44, 70, "route"], [44, 57, "route"], [44, 44, "route"],
  [57, 44, "route"], [70, 44, "route"], [83, 44, "route"],
  [96, 44, "accent"],
  [83, 31, "accent"], [83, 18, "accent"], [83, 5, "accent"],
  [96, 5, "accent"], [109, 5, "accent"], [109, 18, "accent"],
  [109, 31, "accent"], [96, 31, "accent"],
];

const START_MS = 250;
const STEP_MS = 75;
const WORDMARK_MS = START_MS + TRAVEL_ORDER.length * STEP_MS;
const LETTER_STEP_MS = 90;
const LETTER_SPAN = 39;

const isLit = (x: number, y: number) =>
  [...routeDots, ...accentDots].some(([dotX, dotY]) => dotX === x && dotY === y);

/** Unlit positions of the 9x7 grid, drawn faintly behind the route. */
const GRID_DOTS: Dot[] = Array.from({ length: grid.rows }, (_row, row) =>
  Array.from({ length: grid.columns }, (_column, column) =>
    [grid.origin + column * grid.step, grid.origin + row * grid.step] as const))
  .flat()
  .filter(([x, y]) => !isLit(x, y));

/** Index of the TRIPS letter a wordmark dot belongs to, for a per-letter stagger. */
const letterOf = ([x]: Dot) => Math.floor((x - textDots[0][0]) / LETTER_SPAN);

/**
 * The TRIPS lockup drawing itself: the route lights up dot by dot from origin
 * to destination, then the lettering fades in. Pure CSS; with reduced motion
 * it renders in its final state. Decorative: the page provides the heading.
 * `pace` scales the delays: below 1 the drawing plays faster (the share
 * link's splash, which stands between someone and their trip).
 */
export function RouteReveal({ className, pace = 1 }: { className?: string, pace?: number }) {
  return (
    <svg aria-hidden="true" className={cn("h-auto w-full", className)} viewBox={viewBox}>
      {/* Opacity on the outer group: the fade-in animation ends at opacity 1. */}
      <g className="fill-foreground opacity-7 dark:opacity-12">
        <g className="motion-safe:animate-fade-in">
          {GRID_DOTS.map(([cx, cy]) => <circle key={`g${cx}-${cy}`} cx={cx} cy={cy} r={markRadius} />)}
        </g>
      </g>
      <g>
        {TRAVEL_ORDER.map(([cx, cy, kind], index) => (
          <circle
            key={`m${cx}-${cy}`}
            className={cn(
              "origin-center transform-fill motion-safe:animate-dot-on",
              kind === "accent" ? "fill-brand" : "fill-foreground",
            )}
            cx={cx}
            cy={cy}
            r={markRadius}
            style={{ animationDelay: `${(START_MS + index * STEP_MS) * pace}ms` }}
          />
        ))}
      </g>
      <g className="fill-foreground">
        {textDots.map((dot) => (
          <circle
            key={`t${dot[0]}-${dot[1]}`}
            className="motion-safe:animate-fade-in"
            cx={dot[0]}
            cy={dot[1]}
            r={textRadius}
            style={{ animationDelay: `${(WORDMARK_MS + letterOf(dot) * LETTER_STEP_MS) * pace}ms` }}
          />
        ))}
      </g>
    </svg>
  );
}

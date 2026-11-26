# Styling guidance

**Mobile first.** The phone is the primary device. Build and review every screen
at 375px width first, keep main actions within thumb reach, make touch targets at
least 44px, and never allow horizontal scrolling. The full checklist is
"Mobile-first principles" in `docs/implementation-plan.md`; it is part of the
definition of done for every UI change.

- Use Tailwind and application-owned shadcn/Base UI components for application
  UI. Generated primitives live in `src/components/ui` and consume semantic CSS
  variables from `src/styles/tokens.css`.
- Use semantic tokens (`bg-background`, `text-muted-foreground`, `bg-brand`)
  instead of raw colors, so light and dark themes keep working.
- Prefer colocated Tailwind classes for ordinary component styling. Use CSS
  files and global selectors only for genuine shared foundations or specialized
  visual behavior.
- Never store Tailwind class strings or arbitrary CSS as user-editable persisted
  data.
- Dialogs use the shared `Dialog*` primitives in `src/components/ui/dialog.tsx`,
  which own the look: a bottom sheet on phones (rounded top, grab handle,
  safe-area padding, stacked full-width actions with the primary on top) and a
  centred card from `sm`. Do not restyle the popup, header, title or
  description per dialog; only set width (`sm:max-w-md`) and content layout.
  In `DialogFooter`, put the secondary action first and the primary last.
- Text areas and other free-text fields must wrap unbroken strings
  (`wrap-anywhere`, `min-w-0`) so long input never widens the container.
- Preview components and tokens in development at `/dev/theme-playground`.

## Theme and brand

- Light and dark mode come from `next-themes` (`src/components/common/providers/theme-provider.tsx`):
  the `dark` class on `<html>`, defaulting to the system setting and stored per
  browser. Use `ThemeMenu` (`src/components/common/theme-menu.tsx`, a dropdown
  with Light, Dark and Match system) rather than toggling the class yourself.
  Every shell shows it.
- Colour follows the TRIPS kit, used sparingly: neutrals carry the page and Sky
  marks what matters. Light: a cool near-white page, white cards with a full
  `border-border` edge and `shadow-xs`, and `primary` = Sky Deep. Dark:
  near-neutral Ink surfaces and `primary` = Paper (Sky stays an accent). Only
  filled primary buttons carry the primary colour; flat, ghost and outline
  primary buttons are neutral. Selection and current items use
  `bg-brand-subtle` with a `text-brand` icon; brand-coloured small text uses
  `text-brand-text` (>= 5.8:1 on white and on `brand-subtle`), never
  `text-brand`. The trip hero uses `from-hero-from to-hero-to` with
  `text-hero-foreground` / `text-hero-muted`; it is the one bold surface on a
  page, so the page behind it stays plain. No colours outside the tokens. Brand
  assets are described in `docs/brand/README.md`; render the logo with `Logo`,
  never an image of it.
- Trip views use the semantic trip tokens instead of ad-hoc colours:
  `bg-pace-{relaxed,moderate,busy,travel}` with `text-pace-*-foreground`,
  `bg-priority-{must,flexible,optional,booked}` with `text-priority-*-foreground`,
  `bg-callout-{tip,idea,todo,alert}` with `border-callout-*-border`, and
  `border-timeline-spine` / `bg-timeline-dot` / `bg-timeline-meal`.
- Every page ends with `SiteFooter` (the credit line); the shells include it.
- Signed-in member pages render inside `MemberShell`
  (`src/components/layout/member-shell.tsx`), which owns the header (logo, page
  actions, theme switch). Feature controls come in through slots
  (`actions`, `accountActions={<AccountMenu email={…} />}`, and `mobileActions` for a
  page's main actions in a bar at the bottom on phones), so the layout never
  imports a feature. Pages check membership first.
- Animations use `motion-safe:` variants so reduced motion shows the final state.
- Days are identified by number in `DayBadge` (an outlined card-coloured disc
  that reads on the page and on cards; today's is solid Sky). Day colours
  (`--day-1` … `--day-10`, from `describeTripDays`) are reserved for the map
  (markers, routes and their legend); never assign day colours ad hoc.
- Map pins are drawn by `MapPinView` from `describePin` (`components/map/`), and the legend and
  place card use `DayColorDisc`, so a day looks the same in all three. Map code outside
  `components/map/google/` never imports a map library (see `map-canvas.ts`).
- Day pages follow the trip guide's day card: an intro card with a soft
  `from-brand-subtle to-card` gradient, then one bordered card per section
  (`DaySection`, which folds). Inside a section use rows with dividers,
  `InsetPanel` for callouts (callout tokens) and `Facts` for label-over-value
  data; do not nest cards. The timeline puts a bordered `brand-subtle` time
  badge and the priority chip above each title; meal dots use
  `bg-timeline-meal`, optional steps a hollow dot.
- Small controls get a 44px tap area on touch screens with the `touch-target`
  utility (already on `Button` and `SegmentedControlItem`). Inputs and selects
  use 16px text on phones (`text-base sm:text-sm`) so iOS never zooms in.
- `Button` with `href` renders a real link; use it for navigation, never an
  `onClick` that pushes a route.
- Dates use `DateRangePicker` / `Calendar` (`src/components/ui/`), never a
  native `type="date"` input, so they match the app in both themes. Values are
  calendar dates (`YYYY-MM-DD`). Time zones use `TimeZonePicker`
  (`src/components/common/`), searchable by city, region or GMT offset.

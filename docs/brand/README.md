# TRIPS — logo kit (trips.adrianmanduc.com)

> Kept here for reference: the themeable SVGs are in this folder; the full
> kit (PNGs, dark/light variants) lives outside the repo. In the app, the logo
> is drawn inline by `src/components/ui/logo.tsx` (route and lettering use
> `--foreground`, origin and destination use `--brand`), and the favicons,
> app icons and social image are `src/app/{favicon.ico,icon.svg,apple-icon.png,opengraph-image.png}`
> and `public/icon-{192,512}.png`. Brand tokens: `--brand` is Sky Deep
> `#007A93` in light mode and Sky `#2EE6FF` in dark mode (`src/styles/tokens.css`).

Sub-brand of the adrianmanduc.com Matrix identity: same 9x7 dot grid, same Ink/Paper base and the
same 5x7 dot lettering. The icon is a route: a Sky origin dot, a dotted path, and a Sky destination marker.

## Colours
| Name     | Hex       | Use |
|----------|-----------|-----|
| Ink      | #0B0C10   | Backgrounds, route on light |
| Paper    | #F2F4F8   | Route and TRIPS on dark |
| Sky      | #2EE6FF   | Origin + destination on dark |
| Sky Deep | #007A93   | Origin + destination on light (5:1 on white) |
| Muted    | #8A90A0   | "ADRIAN MANDUC" endorsement, secondary text |

## Files
- `icon/` mark only (dark/light, with or without the unlit grid, mono white/black) and app icons (Ink, Ink+grid, Sky). SVG + PNG 512/1024.
- `horizontal/` icon + TRIPS, and `endorsed` (TRIPS with a small ADRIAN MANDUC line). SVG + PNG @2x/@4x.
- `vertical/` icon above TRIPS. SVG + PNG @2x/@4x.
- `favicon/` favicon.ico (16/32/48/256), crisp favicon.svg, pixel-perfect 16/32 PNG, apple-touch-icon, 192/512, site.webmanifest.
- `og/` og-image.png (1200x630) + SVG.
- `themeable/` SVGs coloured by CSS variables: `--trips-accent`, `--trips-route`, `--trips-text`, `--trips-sub`, `--trips-grid`, `--trips-bg`.
  Inline the SVG and set the variables on a parent, or edit the fallback hex in the file's `<style>` block (each appears once).
  Light background: `--trips-accent:#007A93; --trips-route:#0B0C10; --trips-text:#0B0C10; --trips-sub:#5B606C; --trips-grid:rgba(11,12,16,.08)`.
- `head-snippet.html` tags for the site's <head>.

Minimum sizes: mark 24px, horizontal lockup 140px wide (endorsed: 220px). Below 24px use the favicon files.

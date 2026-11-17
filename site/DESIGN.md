# Design — The Walking Dead Watch Log

<!-- impeccable:design-schema 1 -->
<!-- Documented from the built world (2026-10-05), seed TWD-FIELD-LOG -->

## World

A survivor's field log for a Walking Dead rewatch record. Dark graphite paper,
warm ink, one oxblood accent. An archival ledger, deliberately NOT the
neon-on-black "dark hacker" default. Code-led build (no comp). Product truth in
PRODUCT.md; this file owns the visual system only.

## Palette

| Token | Hex | Role |
|---|---|---|
| `--bg` | `#16120e` | ground (warm near-black graphite) |
| `--paper` | `#1c1712` | primary panel |
| `--paper2` | `#231d16` | raised panel (next-entry card, nav) |
| `--paper3` | `#2a231b` | active nav background |
| `--ink` | `#e8e1d5` | primary text (warm off-white) |
| `--ink-dim` | `#a69b8c` | secondary text |
| `--ink-faint` | `#83786a` | tertiary / disclaimers |
| `--rule` | `#332a21` | hairline |
| `--rule-strong` | `#4b4033` | strong hairline / track |
| `--accent` | `#a84a31` | oxblood — watched state + primary action |
| `--accent-deep` | `#7e3a28` | accent active/darker |
| `--on-accent` | `#f7f0e6` | text on accent |
| `--accent-text` | `#c96a50` | oxblood for small text on paper (stamp, badges) — keeps 4.5:1 |
| `--ochre` | `#b8995a` | estimated-placement markers + progress fills |
| `--ochre-deep` | `#8a7440` | ochre borders |

Two accents only, both desaturated. Oxblood = the single "done/action" color;
ochre = "estimated/uncertain". No other hues. A faint paper grain (inline SVG
feTurbulence, opacity .085) sits over the ground; no scanlines, and no gradients
except the login gate's fog (below).

**Login gate atmosphere (2026-11-13, asked for by the owner).** Only the login
page in `server.js` moves on its own. The grain layer shifts by a few pixels
eight times a second, like film stock, and one fixed fog layer behind the form
drifts sideways over 48s: three soft radial patches, two in `--ink` at 5–7.5%
alpha and one in `--accent` at 6%. Both animate `transform` only, sit under the
form, and stand still under `prefers-reduced-motion`. The log itself
(`site/index.html`) stays as it was: no fog and no moving grain while reading.

## Type

Self-hosted, two families only:
- **Staatliches** (400) — the display voice: h1, the big %, metric figures,
  section titles, buttons, stamps. All-caps condensed, archival.
- **Public Sans** (400/600/800) — body and UI text. Tabular numerals
  (`font-variant-numeric:tabular-nums`) on all data.

No system font as display; body falls back to the platform sans. `h1` is the
only "heading" that speaks; there are no kicker/eyebrow labels.

## Components & rules

- **Calm linear update (2026-11-10).** The log follows the shared language in
  `projects/design-foundation/calm-linear.md` on its own tokens. Panels are
  rounded sheets: 20px (`--r-lg`) for the ledger, next-entry card and grouped
  grids, 14px (`--r-md`) for episode groups and notes, pill for buttons, the
  search field, filters, tags and back/undo controls. Grouped cells still share
  a single hairline via a 1px gap on a `--rule` grid, now inside one rounded
  container. Two soft shadows exist: `--lift` under the next-entry card and the
  dialog, and one under the floating nav.
- **Floating layers.** The sticky search bar and the bottom nav are translucent
  (`--bg` / `--paper2` at about 82% over a blur) so the log shows through as it
  scrolls. The nav is a 26px-radius floating bar; the active tab is a filled
  rounded cell with an oxblood icon.
- **Progress** = a 6px rounded rule filled in `--accent` (overall) / `--ochre`
  (per-series, per-season). No rings, no conic gradients, no glow.
- **Watched state** = oxblood fill on the checkbox + strikethrough + reduced
  opacity. Not color-alone.
- **Primary action** ("Mark watched") = oxblood filled, Staatliches caps.
  Secondary = hairline ink outline. Both are pills, at least 46px tall.
- **Next-entry card** = raised rounded panel with an oxblood "NEXT ENTRY" stamp label,
  series name in ochre caps, then the title.
- **Confidence markers** are plain small-caps words (`high` / `estimated` /
  `verified` / `runtime`), ochre for high, ink for estimated — never ● / ◆ / ✓.
- **Icons** are inline stroke SVGs (home, play, grid, bars, back, close),
  consistent stroke. No emoji, no unicode glyphs as an icon system.

## Bans (from craft floor, honoured)

No gradient text; no gradients beyond the login gate's fog; no blur as decoration (only the two floating bars use it); no neon glow; no kicker/eyebrow
above a heading; no side-tab accent border >1px; no conic progress rings; no
hard offset shadows; no monospace-as-costume; no system display face.

## Data-safety note

The 426-item dataset and all app logic live on a single source line that must
stay byte-intact. Visual changes touch only the `<style>` block, the static
body markup, and five template/copy strings in the inline script — never the
data line. Fonts are bundled under `./fonts/` and precached by the service
worker (`twd-v8-rc5`).

# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Stack
Single self-contained static HTML (no framework), served by a small Node static
server (`twd-app-1`) behind Caddy; public, no login; service-worker offline. Client-side state only
(localStorage + IndexedDB); no backend.

## Users
Alex first, iPhone Safari at night, short sessions. The site is public, so any
visitor can use it; each browser keeps its own progress.

## Product Purpose
Personal chronological rewatch tracker for the whole Walking Dead universe:
mark episodes watched, track progress / history / streaks / per-series+season
completion, always show the next unwatched entry.

## Positioning
The complete chronological order of the whole TWD universe (426 items across
the flagship, Fear, World Beyond, Tales, Dead City, Daryl Dixon, The Ones Who
Live, and web-series), with the honest canon-vs-estimated placement distinction.

## Operating Context
Small, frequent interactions (check next, mark watched, glance at progress).
Night-time mobile legibility and one-handed reach matter most.

## Capabilities and Constraints
- One HTML file; the dataset is a single inline source line that must stay
  byte-intact when the UI is edited.
- localStorage (`twd-universe-progress-v2`) + IndexedDB (`state`); versioned JSON
  backups include watched episodes and history. Import validates episode IDs,
  confirms replacement, and accepts older v2 backups (which contain no history).
  Reset clears both stores.
- Views: Home / Browse / Stats. Confidence per entry: high vs estimated.
- No login and no server-side accounts; service worker offline; no runtime
  external requests.

## Brand Commitments
- Survivor's-log voice (Alex 2026-10-05), executed as an archival field log,
  NOT neon/glass/hacker.
- Explicitly not flashy / not gamified.
- English UI content.
- Data-policy / chronology honesty notes stay.

## Evidence on Hand
426-item inline dataset; verified title/runtime source tables (inline).

## Product Principles
1. Chronological truth with honest uncertainty.
2. The record belongs to the watcher (local, private, exportable).
3. Quiet and legible over flashy.
4. Offline-first.
5. Provenance visible (verified vs estimated, not color-alone).

## Accessibility & Inclusion
Legible at night; watch state is a checkbox + strikethrough, not color alone.

# TWD Watch Log: working patterns

Read when: editing the app page, its service worker or progress backup.
Skip when: changing the dataset or the state migration (those need their own task and the owner).

## Design

A dark archival field log: warm ink, oxblood for action and done, ochre for estimated placement. Keep the quiet,
one-handed night reading, pinch zoom and the canon-vs-estimated honesty markers. Full system: `DESIGN.md`.

## Logic and data

One static page with an inline episode dataset. Progress lives in `localStorage` and IndexedDB, with versioned
JSON export/import (v3 keeps history; v2 imports without history). The service worker gives offline use and never
serves `/version.json` from cache, so the update bar can see a new release. The server only serves files.

Pull to refresh (at the top of the log, touch or wheel) is the shared `pull-logo-refresh` module, inlined in
`site/index.html` between `pull-logo-refresh.css:begin/end` and `pull-logo-refresh.global.js:begin/end` because the
page may load no script but `/m.js` (I2). It is copied verbatim: replace a whole block and its hash in
`tests/pull-refresh.test.mjs`, never edit inside it. The wiring script after it only updates the service worker and
reloads; it must not read or write progress. The fixed nav stays outside the `data-plr-stretch` wrapper.

## Read first in source

`site/index.html`, `site/sw.js`, `server.js`, `tests/progress-backup.test.mjs`, `PRODUCT.md`, `DESIGN.md`.

## Verify

`node --test tests/*.test.mjs` and `node --test invariants/tests/`. For UI changes, use a synthetic isolated
browser profile to mark, export, import and navigate, on desktop and mobile. Never touch real progress.

## Release boundary

Static CSS or page changes need no container recreate. A `server.js` change needs an in-place write and
`docker restart twd-app-1`. Every live step waits for the owner's yes.

---
id: twd
type: project-capsule
project: twd
updated: 2026-12-11
verified_at: 2026-12-11
---

# TWD Watch Log: capsule

Purpose: a Walking Dead chronology and watch-progress app, `https://twd.generalsvc.com/`.

- **Source:** this repository (`alexkola94/twd`) since 2026-12-11. History up to then came over from
  `projects/twd` in the operator repository `alexkola94/agentic_workspace` (formerly `agent_harness_product_driven`, 16 commits).
- **Access:** public since 2026-12-11 (owner decision). No login, cookie or auth settings.
- **Runtime:** container `twd-app-1`, image `security-node:20261025`, Compose project `twd`, behind Caddy on
  `infra_appnet`. It bind-mounts the VPS clone `/home/deploy/apps/twd` (branch `main`, owner `deploy`), read-only.
  Released 2026-12-11 08:00 UTC with packet `twd-public-20261211` in the operator repository.
- **Data:** progress is in each browser (`localStorage` key `twd-universe-progress-v2` and IndexedDB `state`).
  Nothing is stored on the server or in the VPS backups. Moving devices uses **Log tools → Export/Import backup**.
- **Visits:** Μέτρον «Κίνηση» counts page views (site id `twd`, cookieless beacon `/m.js` + `/_m` from Caddy).
- **Release:** stamp with `stamp-version.mjs`, write `release-note.json`, commit, then (with the owner's yes) fetch and
  check out the new commit in `/home/deploy/apps/twd` as `deploy`. A `server.js` change also needs
  `docker restart twd-app-1`; page-only changes do not.

- **Verified 2026-12-11:** `/` 200 with no `Set-Cookie`, `POST /login` 405, `/server.js` 404, `/version.json` 200.

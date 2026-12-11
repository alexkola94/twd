---
id: twd
type: project-capsule
project: twd
updated: 2026-12-11
verified_at: 2026-12-04
---

# TWD Watch Log: capsule

Purpose: a Walking Dead chronology and watch-progress app, `https://twd.generalsvc.com/`.

- **Source:** this repository (`alexkola94/twd`) since 2026-12-11. History up to then came over from
  `projects/twd` in the operator repository `alexkola94/agent_harness_product_driven` (16 commits).
- **Access:** public since 2026-12-11 (owner decision). The login gate, its cookie and its auth settings
  (`/root/.srv-twd.env` on the VPS) are gone from the code. Until the release that ships this, live still shows
  the old 401 login gate.
- **Runtime:** container `twd-app-1`, image `security-node:20261025`, Compose project `twd`, behind Caddy on
  `infra_appnet`. Until a release moves it, the live bind mounts read the operator repository checkout
  `/home/deploy/apps/agent_harness_product_driven/projects/twd` on the VPS.
- **Data:** progress is in each browser (`localStorage` key `twd-universe-progress-v2` and IndexedDB `state`).
  Nothing is stored on the server or in the VPS backups. Moving devices uses **Log tools → Export/Import backup**.
- **Visits:** Μέτρον «Κίνηση» counts page views (site id `twd`, cookieless beacon `/m.js` + `/_m` from Caddy).
- **Release:** stamp with `stamp-version.mjs`, write `release-note.json`, copy into the live tree with the
  owner's yes. `server.js` is a single-file bind mount: write it in place (keep the inode), then restart.

- **Verified 2026-12-04:** `twd-app-1` running `security-node:20261025`; the site returned the 401 login gate.

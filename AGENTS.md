# TWD Watch Log: instructions for coding agents

A chronological watch-progress app for the whole Walking Dead universe (426 entries), at
`https://twd.generalsvc.com/`. Public, no login: each visitor's progress lives only in their own browser.

## Read first

- `docs/capsule.md`: where it runs and what is true live. Read it before any change.
- `site/PRODUCT.md` and `site/DESIGN.md`: users, data model and the visual system.
- `docs/patterns.md`: how to change the page, the service worker and backups.
- `invariants/INVARIANTS.md`: the locked rules (I1 server keeps nothing, I2 progress stays in the browser).

## Layout

| Path | Role |
|---|---|
| `site/index.html` | the whole app: inline dataset, UI, progress in `localStorage` + IndexedDB, backup export/import |
| `site/sw.js` | service worker (offline); never caches `/version.json` |
| `server.js` | zero-dependency static server for `site/` (GET/HEAD only) |
| `docker-compose.yml` | the `twd` Compose project on the VPS |
| `stamp-version.mjs`, `release-note.json` | release id and the update-bar note |
| `tests/`, `invariants/` | unit tests and invariant tests |

## Checks

```sh
node --test tests/*.test.mjs
node --test invariants/tests/
npx github:alexkola94/agent-invariants#v1 check
```

Run all three before you finish a change, and report them by exit code.

## Rules

- The inline dataset line in `site/index.html` and the state migration code stay byte-identical when you edit UI.
  `tests/progress-backup.test.mjs` pins the dataset hash.
- Never use, commit or reset real watch progress or backup files. Test with synthetic data in an isolated
  browser profile.
- Never add accounts, cookies, server storage or requests that carry progress (I1, I2).
- Never change `invariants/` or `invariants.lock` to make a check pass. Fix the code or ask the owner.
- No server write, deploy or container restart without the owner's explicit yes. The operator repository
  `alexkola94/agent_harness_product_driven` owns Caddy, the VPS and the release record.
- This repository is public. Never commit keys, `.env` files, logs or private notes.
- Product UI uses SVG icons, no emoji.

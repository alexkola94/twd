# TWD Watch Log

Chronological watch-progress app for the Walking Dead universe (426 entries), served publicly at [`https://twd.generalsvc.com/`](https://twd.generalsvc.com/). There are no user accounts or cookies: each visitor's progress lives only in their browser (`localStorage` and IndexedDB), while the server serves static files and stores nothing.

## Repository layout

| Path | Role |
|---|---|
| `site/` | Static web root (`index.html` with inline 426-entry dataset, `sw.js`, `version.json`, manifest, icons, self-hosted fonts) |
| `server.js` | Zero-dependency HTTP static server for `site/` (`GET`/`HEAD` only) |
| `docker-compose.yml` | Container service definition (`twd` Compose project) |
| `stamp-version.mjs`, `release-note.json` | Stamps release version ID and update-bar note into `site/index.html` and `site/version.json` |
| `brand/` | Brand identity, SVG logos, and icon assets |
| `tests/` | Unit tests for dataset hash integrity, backup export/import, static server, and update bar |
| `invariants/` | Locked rules (`I1` server keeps nothing, `I2` progress stays in browser) and tests |
| `docs/` | Deployment capsule (`docs/capsule.md`) and working patterns (`docs/patterns.md`) |
| `PRODUCT.md`, `DESIGN.md`, `AGENTS.md` | Product scope, visual system, and coding-agent rules |

## Local development

Run the static server locally (requires Node.js):

```sh
PORT=8080 node server.js
```

Then open `http://127.0.0.1:8080/`.

## Backup and restore

Watch progress stays on the visitor's device:

- Use **Log tools -> Export backup** in the UI to save a JSON backup locally.
- Use **Import backup** to validate and restore a backup (older v2 backups are accepted without watch history; v3 backups include history).
- Never commit real watch progress or personal backup files to this public repository.

## Releases and update bar

Before releasing a change, set a plain Greek release line in `release-note.json`, then stamp the version ID into `site/index.html` and `site/version.json`:

```sh
APP_VERSION=$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%MZ) node stamp-version.mjs
```

Open browser tabs compare their embedded version against `/version.json` (3 s after load, every 5 minutes, on tab return, and when back online) and show a non-intrusive update banner with a reload button.

On the VPS, the service runs under the `twd` Compose project:

```sh
docker compose --project-name twd --file <checkout>/docker-compose.yml up -d
```

## Checks and invariants

```sh
node --test tests/*.test.mjs
node --test invariants/tests/*.test.mjs
npx github:alexkola94/agent-invariants#v1 check
```

Note: when editing UI, keep the inline 426-entry dataset line and state migration code in `site/index.html` byte-identical (`tests/progress-backup.test.mjs` pins its hash).

## Documentation

- [AGENTS.md](AGENTS.md) — coding-agent rules and checklist
- [PRODUCT.md](PRODUCT.md) — users and data model
- [DESIGN.md](DESIGN.md) — visual design system
- [docs/capsule.md](docs/capsule.md) — live deployment facts
- [docs/patterns.md](docs/patterns.md) — safe UI and service-worker patterns
- [invariants/INVARIANTS.md](invariants/INVARIANTS.md) — locked rules (`I1`, `I2`)

## License

MIT — see [LICENSE](LICENSE).

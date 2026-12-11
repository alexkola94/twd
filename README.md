# TWD Watch Log

Source of the Walking Dead chronology and watch-progress app at
`https://twd.generalsvc.com/`. The site is public, with no login (since 2026-12-11).
The static client keeps each visitor's progress in their own browser
(`localStorage` and IndexedDB); the server only serves files and stores nothing.

Never commit browser progress, backup files or credentials to this repository.

On the VPS, the service uses the `twd` Compose project and this file:

```sh
docker compose --project-name twd \
  --file <checkout>/docker-compose.yml \
  up -d
```

Before each release, write one plain Greek line about what changed in
`release-note.json`, then stamp the release id into `site/index.html` and
`site/version.json`:

```sh
APP_VERSION=$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%MZ) node stamp-version.mjs
```

An open app compares its own id with `/version.json` (3 s after load, every
5 minutes, on tab return and when back online) and shows a small "Υπάρχει νέα
έκδοση" bar with a reload button. It never reloads on its own.

Verify that `twd-app-1` is running and that `https://twd.generalsvc.com/`
returns the page with HTTP 200 and no cookie. Browser progress stays on the
device. Use **Log tools → Export backup** to save a JSON file, then move it
through Files/iCloud Drive or another private channel. **Import backup** checks
the file and asks before replacing local progress; older v2 files are accepted
but do not contain watch history. The server does not back up browser progress.

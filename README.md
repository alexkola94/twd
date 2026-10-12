# TWD Watch Log

This directory is the versioned source for the private Walking Dead chronology
and watch-progress app. The static client stores progress in browser
`localStorage` and IndexedDB; the server only gates access and serves files.

The live server keeps authentication settings in `/root/.srv-twd.env`. Never
copy that file, browser progress, cookies or credentials into this repository.

On the VPS, the service uses the `twd` Compose project and this file:

```sh
docker compose --project-name twd \
  --file /home/deploy/apps/agent_harness_product_driven/projects/twd/docker-compose.yml \
  up -d
```

Verify that `twd-app-1` is running and that `https://twd.generalsvc.com/`
returns the login gate (`401` without a session). Browser progress stays on the
device. Use **Log tools → Export backup** to save a JSON file, then move it
through Files/iCloud Drive or another private channel. **Import backup** checks
the file and asks before replacing local progress; older v2 files are accepted
but do not contain watch history. The server does not back up browser progress.

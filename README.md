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
returns the login gate (`401` without a session). Browser progress still needs
a tested export/import path before it is recoverable across devices; do not
claim server-side backup for it.

#!/usr/bin/env node
// TWD has no build step, so this is its "build": it stamps one release id into
// site/index.html (<meta name="app-version">) and writes the same id plus the
// one-line note from release-note.json to site/version.json. The open app
// compares the two and shows the "new version" bar when they differ.
//
//   APP_VERSION=$(git rev-parse --short HEAD)-$(date -u +%Y%m%dT%H%MZ) node projects/twd/stamp-version.mjs
//
// Without APP_VERSION the id is a UTC timestamp. Run it before every release.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "site");
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const version = (process.env.APP_VERSION || stamp).trim();
if (!/^[\w.-]{1,64}$/.test(version)) throw new Error(`bad APP_VERSION: ${version}`);

const note = String(JSON.parse(readFileSync(join(here, "release-note.json"), "utf8")).note || "").trim();

const indexPath = join(site, "index.html");
const html = readFileSync(indexPath, "utf8");
const meta = /(<meta name="app-version" content=")[^"]*(">)/;
if (!meta.test(html)) throw new Error("site/index.html has no app-version meta tag");
writeFileSync(indexPath, html.replace(meta, `$1${version}$2`));
writeFileSync(join(site, "version.json"), JSON.stringify({ version, note }) + "\n");
console.log(`twd version ${version}${note ? ` · ${note}` : ""}`);

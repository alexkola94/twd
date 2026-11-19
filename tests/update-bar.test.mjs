import assert from "node:assert/strict";
import { createHmac, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const SALT = "00112233445566778899aabbccddeeff";
process.env.TWD_SALT = SALT;
process.env.TWD_PW_HASH = scryptSync("pw", Buffer.from(SALT, "hex"), 64).toString("hex");
process.env.TWD_COOKIE_SECRET = "test-secret";
const { handler } = createRequire(import.meta.url)("../server.js");

const site = new URL("../site/", import.meta.url);
const html = readFileSync(new URL("index.html", site), "utf8");
const release = JSON.parse(readFileSync(new URL("version.json", site), "utf8"));

test("the page and /version.json carry the same release id and a note", () => {
  const meta = html.match(/<meta name="app-version" content="([^"]*)">/);
  assert.ok(meta, "app-version meta tag");
  assert.notEqual(meta[1], "dev", "release builds must be stamped (node stamp-version.mjs)");
  assert.equal(release.version, meta[1]);
  assert.equal(typeof release.note, "string");
});

test("the service worker never answers /version.json from its cache", () => {
  const sw = readFileSync(new URL("sw.js", site), "utf8");
  const skip = sw.indexOf("'/version.json')return");
  assert.ok(skip > 0 && skip < sw.indexOf("e.respondWith"), "early return before any respondWith");
});

let server, port;
before(async () => {
  server = http.createServer(handler);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
});
after(() => server.close());

function get(path, cookie) {
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers: cookie ? { cookie } : {} }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ res, body }));
    }).on("error", reject);
  });
}

test("/version.json needs a session and is never cached", async () => {
  assert.equal((await get("/version.json")).res.statusCode, 401);
  const token = "alex|" + (Date.now() + 60000);
  const cookie = "twd_session=" + token + "." + createHmac("sha256", "test-secret").update(token).digest("hex");
  const { res, body } = await get("/version.json?t=1", cookie);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.equal(JSON.parse(body).version, release.version);
});

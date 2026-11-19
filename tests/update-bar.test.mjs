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

/* Runs the page's release-check script in a small fake browser. */
async function runReleaseCheck(responses) {
  const { runInNewContext } = await import("node:vm");
  const script = html.split("<script>").find((part) => part.includes("New-release check")).split("</script>")[0];
  const timers = [];
  const listeners = {};
  const el = () => ({ hidden: true, textContent: "", disabled: false });
  const nodes = { updBar: el(), updNote: el(), updGo: el(), updX: el() };
  let calls = 0;
  const context = {
    document: {
      visibilityState: "visible",
      querySelector: () => ({ content: "build-1" }),
      getElementById: (id) => nodes[id],
      addEventListener: (name, fn) => { listeners[name] = fn; },
    },
    navigator: { onLine: true },
    sessionStorage: { getItem: () => null, setItem() {} },
    fetch: () => {
      const next = responses[Math.min(calls++, responses.length - 1)];
      return next === "fail" ? Promise.reject(new TypeError("offline")) : Promise.resolve({ ok: true, json: async () => next });
    },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {},
    setInterval() {},
    Date,
  };
  context.window = { addEventListener: (name, fn) => { listeners[name] = fn; } };
  runInNewContext(script, context);
  const flush = () => new Promise((r) => setImmediate(r));
  return { timers, listeners, bar: nodes.updBar, calls: () => calls, flush };
}

test("a failed release check is tried again after 5 s", async () => {
  const page = await runReleaseCheck(["fail", { version: "build-2", note: "x" }]);
  page.timers.shift().fn(); // first check at 3 s
  await page.flush();
  assert.equal(page.bar.hidden, true);
  const retry = page.timers.find((t) => t.ms === 5000);
  assert.ok(retry, "a retry is scheduled");
  retry.fn();
  await page.flush();
  assert.equal(page.calls(), 2);
  assert.equal(page.bar.hidden, false);
});

test("the release check also runs on pageshow and focus", async () => {
  const page = await runReleaseCheck([{ version: "build-2", note: "" }]);
  assert.equal(typeof page.listeners.pageshow, "function");
  assert.equal(typeof page.listeners.focus, "function");
  page.listeners.focus();
  await page.flush();
  assert.equal(page.bar.hidden, false);
});

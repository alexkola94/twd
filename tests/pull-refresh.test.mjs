import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

function between(begin, end) {
  const start = html.indexOf(begin);
  const stop = html.indexOf(end, start);
  assert.ok(start !== -1 && stop !== -1, `markers ${begin} … ${end}`);
  return html.slice(start + begin.length, stop);
}

/* The shared pull-logo-refresh module is inlined (the page may load no script but /m.js). It is copied
   verbatim: to update it, replace the whole block between the markers and these two hashes together. */
test("the inlined pull-logo-refresh stylesheet is the unedited module file", () => {
  assert.equal(
    sha256(between("/* pull-logo-refresh.css:begin */\n", "/* pull-logo-refresh.css:end */")),
    "964c44e72a5e027d2fa76cbf90762b9ccecb00ca7de7a4484b784d603d0958e7",
  );
});

test("the inlined pull-logo-refresh script is the unedited module file", () => {
  assert.equal(
    sha256(between("/* pull-logo-refresh.global.js:begin */\n", "/* pull-logo-refresh.global.js:end */")),
    "b5b7f2364ea0a1e708a70c37e16fe48bc6c073de7b7051ee530e79a081337522",
  );
});

test("the brand mark is the pull logo and the fixed nav sits outside the stretched log", () => {
  const hooks = html.match(/<[^>]*\sdata-plr-logo[\s>][^>]*>?/g) || [];
  assert.equal(hooks.length, 1);
  assert.match(hooks[0], /^<img src="brand-mark\.svg"/);
  const open = html.indexOf("<div data-plr-stretch>");
  const header = html.indexOf('<header class="loghead">');
  const nav = html.indexOf('<nav class="bottomnav"');
  assert.ok(open !== -1 && open < header && header < nav);
  const inside = html.slice(open, nav);
  const depth = (inside.match(/<div[\s>]/g) || []).length - (inside.match(/<\/div>/g) || []).length;
  assert.equal(depth, 0, "the stretch wrapper is closed before the nav");
});

/* Runs the page's wiring script in a small fake browser and returns what it handed to the module. */
function runWiring({ registration, controller = {}, onLine = true, dialogOpen = false } = {}) {
  const script = html.split("<script>").find((part) => part.includes("Pull-to-refresh wiring")).split("</script>")[0];
  const calls = { init: [], updates: 0, reloads: 0, timers: [] };
  const serviceWorker = registration === null ? undefined : {
    controller,
    getRegistration: async () => ({ update: registration || (async () => { calls.updates++; }) }),
  };
  const context = {
    window: { PullLogoRefresh: { init: (options) => { calls.init.push(options); } } },
    document: { getElementById: (id) => (id === "dlg" ? { open: dialogOpen } : null) },
    navigator: { serviceWorker, onLine },
    location: { reload: () => { calls.reloads++; } },
    setTimeout: (fn, ms) => { calls.timers.push({ fn, ms }); },
    Promise,
  };
  runInNewContext(script, context);
  const flush = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
  const fire = (ms) => calls.timers.filter((t) => t.ms === ms).forEach((t) => t.fn());
  return { calls, options: calls.init[0], flush, fire };
}

test("the module is initialised once with the brand mark, its fallback and a status label", () => {
  const { calls, options } = runWiring();
  assert.equal(calls.init.length, 1);
  assert.deepEqual(
    { logo: options.logo, fallback: options.fallbackLogo.src, stretch: options.stretch, label: options.labels.refreshing },
    { logo: "[data-plr-logo]", fallback: "brand-mark.svg", stretch: "[data-plr-stretch]", label: "Refreshing the log" },
  );
});

test("a refresh asks the service worker for an update and then reloads once", async () => {
  const page = runWiring();
  page.options.onRefresh();
  await page.flush();
  assert.equal(page.calls.reloads, 0, "the loading loop is held before the reload");
  page.fire(700);
  await page.flush();
  assert.deepEqual({ updates: page.calls.updates, reloads: page.calls.reloads }, { updates: 1, reloads: 1 });
});

test("a refresh still reloads when the update check fails or there is no service worker", async () => {
  for (const registration of [async () => { throw new TypeError("offline"); }, null]) {
    const page = runWiring({ registration });
    page.options.onRefresh();
    await page.flush();
    page.fire(700);
    await page.flush();
    assert.equal(page.calls.reloads, 1);
  }
});

test("a refresh does not wait more than 4 s for a slow update check", async () => {
  const page = runWiring({ registration: () => new Promise(() => {}) });
  page.options.onRefresh();
  await page.flush();
  page.fire(700);
  await page.flush();
  assert.equal(page.calls.reloads, 0);
  page.fire(4000);
  await page.flush();
  assert.equal(page.calls.reloads, 1);
});

test("the gesture is off while Log tools is open, and offline without a service worker in control", () => {
  assert.equal(runWiring().options.disabled(), false);
  assert.equal(runWiring({ dialogOpen: true }).options.disabled(), true);
  assert.equal(runWiring({ onLine: false, controller: null }).options.disabled(), true);
  assert.equal(runWiring({ onLine: false }).options.disabled(), false);
});

test("the wiring never touches watch progress", () => {
  const script = html.split("<script>").find((part) => part.includes("Pull-to-refresh wiring")).split("</script>")[0];
  assert.doesNotMatch(script, /localStorage|indexedDB|dbSet|dbGet|persistProgress|watched|fetch\(/);
});

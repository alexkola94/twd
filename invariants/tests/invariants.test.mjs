// TWD invariants I1 and I2 (see invariants/INVARIANTS.md). Owner-approved; do not loosen to make a check pass.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const root = new URL("../../", import.meta.url);
const serverPath = new URL("server.js", root);
const { handler } = createRequire(import.meta.url)("../../server.js");
const page = readFileSync(new URL("site/index.html", root), "utf8");
const worker = readFileSync(new URL("site/sw.js", root), "utf8");

let server;
let port;
before(async () => {
  server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(() => server.close());

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path, headers: { cookie: "twd_session=x" } }, (res) => {
      res.resume();
      res.on("end", () => resolve(res));
    });
    req.on("error", reject);
    req.end(body);
  });
}

test("I1: the server sets no cookie and accepts no writes", async () => {
  for (const path of ["/", "/index.html", "/version.json", "/sw.js"]) {
    const res = await request("GET", path);
    assert.equal(res.statusCode, 200, `server.js: GET ${path} is not served`);
    assert.equal(res.headers["set-cookie"], undefined, `server.js: GET ${path} sets a cookie`);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    for (const path of ["/", "/login", "/progress", "/api/progress"]) {
      const res = await request(method, path, JSON.stringify({ watched: ["e1"] }));
      assert.equal(res.statusCode, 405, `server.js: ${method} ${path} was accepted`);
    }
  }
});

test("I1: only files under site/ are ever served", async () => {
  for (const path of ["/server.js", "/../server.js", "/%2e%2e/server.js", "/..%2fserver.js", "/docker-compose.yml",
    "/invariants/INVARIANTS.md", "/.git/config"]) {
    assert.notEqual((await request("GET", path)).statusCode, 200, `server.js: ${path} is served`);
  }
});

test("I1: server.js has no way to store or send data", () => {
  const source = readFileSync(serverPath, "utf8");
  for (const word of ["writeFile", "appendFile", "createWriteStream", "mkdir", "unlink", "rename",
    "child_process", "require('https')", "require('net')", "fetch("]) {
    assert.ok(!source.includes(word), `server.js: uses ${word}`);
  }
});

test("I2: the page never sends progress anywhere", () => {
  const fetches = [...page.matchAll(/fetch\(\s*(['"`])([^'"`]*)/g)].map((m) => m[2]);
  assert.deepEqual(fetches, ["/version.json?t="], `site/index.html: unexpected requests ${fetches}`);
  for (const word of ["sendBeacon", "XMLHttpRequest", "WebSocket", "EventSource", "method:'POST'", 'method:"POST"', "method: 'POST'"]) {
    assert.ok(!page.includes(word), `site/index.html: uses ${word}`);
  }
  const scripts = [...page.matchAll(/<script[^>]*\bsrc=["']?([^"' >]+)/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ["/m.js"], `site/index.html: unexpected script sources ${scripts}`);
  assert.ok(!/sendBeacon|XMLHttpRequest|method:\s*['"]POST/.test(worker), "site/sw.js: sends data");
});

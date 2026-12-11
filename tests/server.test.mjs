import assert from "node:assert/strict";
import http from "node:http";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const { handler, safePath } = createRequire(import.meta.url)("../server.js");

let server;
let port;
before(async () => {
  server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(() => server.close());

// Raw request so the client does not normalise the path for us.
function request(method, rawPath, { body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path: rawPath }, (res) => {
      let text = "";
      res.on("data", (c) => (text += c));
      res.on("end", () => resolve(Object.assign(res, { text })));
    });
    req.on("error", reject);
    req.end(body);
  });
}

test("rejects encoded and ambiguous paths", async () => {
  for (const bad of ["/fonts/..%2Findex.html", "/fonts/%2e%2e/index.html", "/fonts/../index.html",
    "/fonts/..%5Cindex.html", "/fonts/..\\index.html", "/fonts/x%00.woff2", "/fonts/%E0%A4%A"]) {
    assert.equal((await request("GET", bad)).statusCode, 400, bad);
  }
  assert.equal((await request("GET", "/manifest.webmanifest")).statusCode, 200);
  assert.equal(safePath("/fonts/a%20b.woff2?x=1"), "/fonts/a b.woff2");
  assert.equal(safePath("//index.html"), "/index.html");
});

test("the page is public: no login gate, no cookie, no auth settings needed", async () => {
  for (const name of ["TWD_SALT", "TWD_PW_HASH", "TWD_COOKIE_SECRET"]) assert.equal(process.env[name], undefined);
  for (const p of ["/", "/index.html"]) {
    const res = await request("GET", p);
    assert.equal(res.statusCode, 200, p);
    assert.equal(res.headers["cache-control"], "no-store", p);
    assert.equal(res.headers["set-cookie"], undefined, p);
    assert.match(res.text, /<html/i, p);
    assert.doesNotMatch(res.text, /type="password"/i, p);
  }
});

test("only GET and HEAD are served; the old login endpoint is gone", async () => {
  for (const [method, p] of [["POST", "/login"], ["POST", "/"], ["PUT", "/index.html"], ["DELETE", "/index.html"]]) {
    const res = await request(method, p, { body: "{}" });
    assert.equal(res.statusCode, 405, method + " " + p);
    assert.equal(res.headers.allow, "GET, HEAD");
  }
  assert.equal((await request("HEAD", "/index.html")).statusCode, 200);
  assert.equal((await request("GET", "/login")).statusCode, 404);
});

test("files outside site/ are never served", async () => {
  for (const p of ["/server.js", "/../server.js", "/docker-compose.yml"]) {
    assert.notEqual((await request("GET", p)).statusCode, 200, p);
  }
});

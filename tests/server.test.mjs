import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import http from "node:http";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const SALT = "00112233445566778899aabbccddeeff";
process.env.TWD_SALT = SALT;
process.env.TWD_PW_HASH = scryptSync("right-password", Buffer.from(SALT, "hex"), 64).toString("hex");
process.env.TWD_COOKIE_SECRET = "test-secret";

const { handler, safePath, clientIp, retryAfter, recordFailure } = createRequire(import.meta.url)("../server.js");

let server;
let port;
before(async () => {
  server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});
after(() => server.close());

// Raw request so the client does not normalise the path for us.
function request(method, rawPath, { body, ip } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { "content-type": "application/json" };
    if (ip) headers["x-forwarded-for"] = ip;
    const req = http.request({ host: "127.0.0.1", port, method, path: rawPath, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve(res));
    });
    req.on("error", reject);
    req.end(body);
  });
}
const login = (password, ip) => request("POST", "/login", { body: JSON.stringify({ password }), ip });

test("rejects encoded and ambiguous paths before the public-prefix check", async () => {
  for (const bad of ["/fonts/..%2Findex.html", "/fonts/%2e%2e/index.html", "/fonts/../index.html",
    "/fonts/..%5Cindex.html", "/fonts/..\\index.html", "/fonts/x%00.woff2", "/fonts/%E0%A4%A"]) {
    assert.equal((await request("GET", bad)).statusCode, 400, bad);
  }
  assert.equal((await request("GET", "/index.html")).statusCode, 401);
  assert.equal((await request("GET", "/manifest.webmanifest")).statusCode, 200);
  assert.equal(safePath("/fonts/a%20b.woff2?x=1"), "/fonts/a b.woff2");
  assert.equal(safePath("//index.html"), "/index.html");
});

test("limits failed logins per IP with 429 and Retry-After", async () => {
  for (let i = 0; i < 3; i++) assert.equal((await login("wrong", "198.51.100.1")).statusCode, 401);
  const perMinute = await login("wrong", "198.51.100.1");
  assert.equal(perMinute.statusCode, 429);
  const wait = Number(perMinute.headers["retry-after"]);
  assert.ok(wait > 0 && wait <= 60, `retry-after ${wait}`);
  // Even the right password waits while this IP is limited.
  assert.equal((await login("right-password", "198.51.100.1")).statusCode, 429);
  // Another IP is unaffected.
  const ok = await login("right-password", "203.0.113.9");
  assert.equal(ok.statusCode, 200);
  assert.match(String(ok.headers["set-cookie"]), /twd_session=/);
});

test("allows 5 failures per 15 minutes per IP", () => {
  const ip = "198.51.100.3";
  const t0 = 1_000_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal(retryAfter(ip, t0 + i * 120_000), 0);
    recordFailure(ip, t0 + i * 120_000);
  }
  assert.equal(retryAfter(ip, t0 + 4 * 120_000 + 60_001), 15 * 60 - 540);
  assert.equal(retryAfter(ip, t0 + 15 * 60_000), 0);
});

test("parallel bursts from one IP are capped", async () => {
  const results = await Promise.all(Array.from({ length: 6 }, () => login("wrong", "198.51.100.2")));
  const codes = results.map((r) => r.statusCode);
  assert.ok(codes.includes(429), codes.join(","));
  assert.ok(codes.filter((c) => c === 401).length <= 3, codes.join(","));
});

test("trusts X-Forwarded-For only from loopback or the Caddy network", () => {
  const req = (address, xff) => ({ socket: { remoteAddress: address }, headers: { "x-forwarded-for": xff } });
  assert.equal(clientIp(req("172.18.0.5", "1.2.3.4, 203.0.113.7")), "203.0.113.7");
  assert.equal(clientIp(req("::ffff:127.0.0.1", "203.0.113.7")), "203.0.113.7");
  assert.equal(clientIp(req("203.0.113.50", "1.2.3.4")), "203.0.113.50");
  assert.equal(clientIp(req("172.19.0.5", "1.2.3.4")), "172.19.0.5");
  assert.equal(clientIp(req("172.18.0.5", "not-an-ip")), "172.18.0.5");
});

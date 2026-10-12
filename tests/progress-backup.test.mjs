import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");

test("keeps the inline 426-entry source dataset unchanged", () => {
  const datasetLine = html.split(/\r?\n/).find((line) => line.startsWith("const sections="));
  assert.ok(datasetLine, "inline dataset line exists");
  assert.equal(
    createHash("sha256").update(datasetLine, "utf8").digest("hex").toUpperCase(),
    "066AB9B13066D5CD425EE23A1840704E356160EFF9E48F8A7F39E22CAE9647F4",
  );
});

function sourceBetween(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing ${startMarker}`);
  assert.notEqual(end, -1, `missing ${endMarker}`);
  return html.slice(start, end);
}

function createApi({ initial = {}, write = async () => {} } = {}) {
  const values = new Map(Object.entries(initial));
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const parse = sourceBetween(
    "function parseProgressBackup(",
    "async function persistProgressArrays(",
  );
  const persist = sourceBetween(
    "async function persistProgressArrays(",
    "\nlet watched=",
  );
  const context = {
    BACKUP_APP: "TWD Watch Tracker",
    MAX_HISTORY_ENTRIES: 10000,
    KEY: "twd-universe-progress-v2",
    localStorage,
    dbSetMany: write,
  };
  runInNewContext(
    `${parse}\n${persist}\nglobalThis.api={parseProgressBackup,persistProgressArrays};`,
    context,
  );
  return { ...context.api, values };
}

test("imports legacy v2 backups without inventing watch history", () => {
  const { parseProgressBackup } = createApi();
  assert.deepEqual(
    JSON.parse(JSON.stringify(parseProgressBackup(
      { app: "TWD Watch Tracker", version: 2, watched: [3, 1, 3] },
      new Set([1, 2, 3]),
    ))),
    { watched: [1, 3], history: [], version: 2 },
  );
});

test("keeps watched state and history in a v3 backup", () => {
  const { parseProgressBackup } = createApi();
  assert.deepEqual(
    JSON.parse(JSON.stringify(parseProgressBackup(
      {
        app: "TWD Watch Tracker",
        version: 3,
        watched: [3, 1],
        history: [{ id: 3, t: 1700000000000 }, { id: 1, t: 1700000001000 }],
      },
      new Set([1, 2, 3]),
    ))),
    {
      watched: [1, 3],
      history: [{ id: 3, t: 1700000000000 }, { id: 1, t: 1700000001000 }],
      version: 3,
    },
  );
});

test("rejects unknown IDs and invalid history before changing stored data", () => {
  const { parseProgressBackup } = createApi();
  assert.throws(
    () => parseProgressBackup(
      { app: "TWD Watch Tracker", version: 2, watched: [9] },
      new Set([1, 2, 3]),
    ),
    /unknown episode ID/,
  );
  assert.throws(
    () => parseProgressBackup(
      { app: "TWD Watch Tracker", version: 3, watched: [1], history: [{ id: 1, t: -1 }] },
      new Set([1, 2, 3]),
    ),
    /invalid history entry/,
  );
});

test("restores both browser stores and rolls localStorage back on IndexedDB failure", async () => {
  const initial = {
    "twd-universe-progress-v2": "[1]",
    "twd-watch-history": "[{\"id\":1,\"t\":1}]",
  };
  const successful = createApi({ initial });
  await successful.persistProgressArrays([2], [{ id: 2, t: 2 }]);
  assert.equal(successful.values.get("twd-universe-progress-v2"), "[2]");
  assert.equal(successful.values.get("twd-watch-history"), '[{"id":2,"t":2}]');

  const failed = createApi({ initial, write: async () => { throw new Error("disk full"); } });
  await assert.rejects(failed.persistProgressArrays([2], []), /disk full/);
  assert.equal(failed.values.get("twd-universe-progress-v2"), "[1]");
  assert.equal(failed.values.get("twd-watch-history"), '[{"id":1,"t":1}]');
});

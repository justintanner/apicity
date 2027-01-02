import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { inventory, join } from "../../.github/scripts/test-shards.mjs";
import { readParts, writePart } from "./capture-parts.mjs";

function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "suite-shards-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("the join requires all files exactly once and counts repeated titles", (t) => {
  const dir = temporary(t);
  const read = () => join(dir, "list.json", ["a", "b"]);
  function write(shard, files) {
    const part = path.join(dir, shard);
    fs.mkdirSync(part, { recursive: true });
    const rows = files.map((file) => ({
      file,
      tests: [{ name: "same" }, { name: "same" }],
    }));
    fs.writeFileSync(path.join(part, "list.json"), JSON.stringify(rows));
  }

  write("1", ["b"]);
  assert.throws(read, /Missing file a/);
  write("2", []);
  assert.throws(read, /Empty/);
  write("2", ["a", "b"]);
  assert.throws(read, /Duplicate file b/);
  write("2", ["a", "c"]);
  assert.throws(read, /Unexpected/);
  write("2", ["a"]);
  assert.equal(
    inventory(read()),
    createHash("sha256")
      .update(
        '["a",0,"same"]\n["a",1,"same"]\n["b",0,"same"]\n["b",1,"same"]\n'
      )
      .digest("hex")
  );
});

test("capture interns calls in file order across shards, using byte offsets", async (t) => {
  const dir = temporary(t);
  const calls = {
    a: ["one", "สอง"],
    b: ["two", "one"],
    c: ["two", "three", "one"],
    d: ["two"],
  };
  function capture(file, dict) {
    return {
      file,
      tests: [{ name: "case" }],
      runs: [[0, calls[file].map((str) => dict.intern(file, str))]],
    };
  }
  await writePart(path.join(dir, "1"), ["a", "c", "d"], capture);
  await writePart(path.join(dir, "2"), ["b"], capture);
  const parts = readParts(dir, Object.keys(calls));
  const owners = new Map();
  const id = (_, str) =>
    createHash("sha256").update(str).digest("hex").slice(0, 16);
  const dictionary = {
    intern(area, str) {
      if (!owners.has(str)) owners.set(str, area);
      return id(area, str);
    },
  };
  for (const file of parts.files) {
    const actual = await parts.capture(file, dictionary);
    assert.deepEqual(actual, capture(file, { intern: id }));
  }
  assert.deepEqual(
    [...owners],
    [
      ["one", "a"],
      ["สอง", "a"],
      ["two", "b"],
      ["three", "c"],
    ]
  );
});

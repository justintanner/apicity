// The three suites discover the same test files. Leave assignment to
// Vitest and check the complete, disjoint inventory at the join.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function files() {
  return fs
    .globSync("tests/{integration,functional,unit}/**/*.test.{ts,tsx}")
    .sort();
}

export function join(dir, report, expected = files()) {
  const rows = new Map();
  for (const name of fs.readdirSync(dir).sort()) {
    const part = path.join(dir, name);
    const data = JSON.parse(fs.readFileSync(path.join(part, report), "utf8"));
    if (!Array.isArray(data) || !data.length) throw new Error("Empty " + part);
    for (const row of data) {
      if (rows.has(row.file)) throw new Error("Duplicate file " + row.file);
      rows.set(row.file, { row, part });
    }
  }
  for (const file of expected) {
    if (!rows.has(file)) throw new Error("Missing file " + file);
  }
  if (rows.size !== expected.length)
    throw new Error("Unexpected files in " + dir);
  return rows;
}

// Test titles may repeat. Hash every position, including skipped cases.
export function inventory(rows) {
  const hash = createHash("sha256");
  let total = 0;
  for (const file of [...rows.keys()].sort()) {
    const { tests } = rows.get(file).row;
    if (!tests?.length) throw new Error("Empty test file " + file);
    for (const [index, test] of tests.entries()) {
      if (typeof test.name !== "string")
        throw new Error("Unnamed test in " + file);
      hash.update(JSON.stringify([file, index, test.name]) + "\n");
      total++;
    }
  }
  const digest = hash.digest("hex");
  console.log(rows.size, "files,", total, "tests, names SHA-256", digest);
  return digest;
}

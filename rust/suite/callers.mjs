import "../migrate/lib/clean-env.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { counts, generated, work } from "./consumer.mjs";
import { declarations, project } from "./declarations.mjs";

// Keep the planner's first-line heuristic, including optional shape members.
// Save each diagnostic so the schema migration can inspect the classification.
function schema(code, text) {
  return (
    /RequestSchema|ZodType/.test(text) ||
    [18048, 2532, 18047, 2531].includes(code) ||
    ([2339, 2551, 7053].includes(code) &&
      /Schema|shape|options|optional|default|superRefine|omit|pick|extend|partial/.test(
        text
      ))
  );
}

const paths = {};
for (const [name, entry] of await declarations(generated))
  paths[name] = [entry.types];
const config = path.join(work, "tsconfig.json");
fs.writeFileSync(
  config,
  JSON.stringify({ extends: project, compilerOptions: { paths } })
);
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
const result = spawnSync(
  process.execPath,
  [
    "--max-old-space-size=8192",
    tsc,
    "--noEmit",
    "--pretty",
    "false",
    "-p",
    config,
  ],
  {
    cwd: REPO,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }
);
if (result.error) throw result.error;
fs.writeFileSync(path.join(work, "tsc.txt"), result.stdout);
const diagnostics = [
  ...result.stdout.matchAll(/^(.+?)\((\d+),(\d+)\): error TS(\d+): (.*)$/gm),
];
if (
  result.stderr ||
  ![0, 1, 2].includes(result.status) ||
  Boolean(diagnostics.length) !== Boolean(result.status) ||
  diagnostics.length !== (result.stdout.match(/error TS\d+:/g) ?? []).length
) {
  throw new Error(
    "tsc did not complete: " +
      (result.stderr || result.signal || result.stdout.slice(0, 500))
  );
}
const schemas = diagnostics.filter((d) => schema(Number(d[4]), d[5]));
fs.writeFileSync(
  path.join(work, "schema-errors.txt"),
  schemas.map((d) => d[0] + "\n").join("")
);
const files = (list) => new Set(list.map((d) => d[1])).size;
counts("callers", {
  "tsc.errors": diagnostics.length,
  "tsc.files": files(diagnostics),
  "schema.tsc.errors": schemas.length,
  "schema.tsc.files": files(schemas),
});

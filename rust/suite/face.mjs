// The checked-in files describe only the TypeScript reference. The second
// surface and the bidirectional diff live alongside the scratch consumers.
import "../migrate/lib/clean-env.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { counts, generated, names, packages, work } from "./consumer.mjs";
import {
  comparisonProgram,
  declarations,
  schemaConsumer,
  schemaGenerics,
} from "./declarations.mjs";
import { compare, schemaComparison, surface } from "./compare.mjs";

const check = process.argv.includes("--check");
const committed = path.join(import.meta.dirname, "face");
const reference = await declarations(packages);
const candidate = await declarations(generated);
const consumers = [packages, generated].map(schemaConsumer);
const program = comparisonProgram(
  [
    ...consumers,
    ...[...reference.values(), ...candidate.values()].map(
      (entry) => entry.types
    ),
  ],
  generated
);
const generics = schemaGenerics(program, consumers);
const checker = program.getTypeChecker();
const summary = {
  "types.missing": 0,
  "schema.types.missing.zod": 0,
  "schema.types.incompatible.zod": 0,
  "schema.inputs.incompatible": 0,
  "schema.outputs.incompatible": 0,
  "types.added": 0,
  "values.missing": 0,
  "values.added": 0,
  "runtime.missing": 0,
  "runtime.added": 0,
  "runtime.undeclared": 0,
  "declarations.missingAtRuntime": 0,
  "declarations.absent": 0,
  "schema.declarations.absent": 0,
  "exports.incompatible": 0,
  "exports.reverseIncompatible": 0,
  "client.breaking": 0,
  "client.reverseBreaking": 0,
  "client.missing": 0,
  "client.added": 0,
};
const diff = [
  "entry\tname\tpackage\tgenerated\tgenerated as package\tpackage as generated",
];
const schemas = [
  "entry\tname\tinput as package\tinput as generated\toutput as package\toutput as generated",
];
let functions = 0;
const declaredValue = (row) => row?.type && row.kind !== "type";
function tally(entry, name, a, b) {
  const forward = compare(checker, a, b);
  const reverse = compare(checker, b, a);
  const describe = (row) => (row ? row.kind + "/" + (row.runtime ?? "-") : "-");
  diff.push(
    [entry, name, describe(a), describe(b), forward, reverse].join("\t")
  );
  if (a?.calls || b?.calls) {
    functions++;
    if (!a) summary["client.added"]++;
    else if (!b) summary["client.missing"]++;
    else {
      if (forward !== "ok") summary["client.breaking"]++;
      if (reverse !== "ok") summary["client.reverseBreaking"]++;
    }
    return;
  }
  if (a?.kind === "type" && !b?.type) {
    summary["types.missing"]++;
    if (entry.endsWith("/zod")) summary["schema.types.missing.zod"]++;
  }
  if (
    entry.endsWith("/zod") &&
    a?.kind === "type" &&
    b?.type &&
    (forward !== "ok" || reverse !== "ok")
  )
    summary["schema.types.incompatible.zod"]++;
  const data = schemaComparison(checker, a, b);
  if (data) {
    schemas.push(
      [entry, name, ...data.map((ok) => (ok ? "ok" : "incompatible"))].join(
        "\t"
      )
    );
    if (!data[0] || !data[1]) summary["schema.inputs.incompatible"]++;
    if (!data[2] || !data[3]) summary["schema.outputs.incompatible"]++;
  }
  if (b?.kind === "type" && !a?.type) summary["types.added"]++;
  if (declaredValue(a) && !declaredValue(b)) summary["values.missing"]++;
  if (declaredValue(b) && !declaredValue(a)) summary["values.added"]++;
  if (a?.runtime && !b?.runtime) summary["runtime.missing"]++;
  if (b?.runtime && !a?.runtime) summary["runtime.added"]++;
  if (b?.runtime && !declaredValue(b)) summary["runtime.undeclared"]++;
  // Preserve the planner's value-symbol census (including type-only
  // re-exports), separately from the result of actually importing both.
  if (declaredValue(a) && !b?.runtime)
    summary["declarations.missingAtRuntime"]++;
  if (declaredValue(b) && !b.runtime) {
    summary["declarations.absent"]++;
    if (b.kind === "schema") summary["schema.declarations.absent"]++;
  }
  if (a?.type && b?.type) {
    if (forward !== "ok") summary["exports.incompatible"]++;
    if (reverse !== "ok") summary["exports.reverseIncompatible"]++;
  }
}

const header = "entry\tname\tkind\truntime\ttype";
function describe(key, name, row) {
  const text = row.text.replace(/\s*[\n\r\t]+\s*/g, " ");
  return [key, name, row.kind, row.runtime ?? "-", text].join("\t");
}
async function load({ types, js }) {
  return surface(program, types, await import(pathToFileURL(js)), generics);
}
const drift = [];
const scratch = path.join(work, "face");
if (!check) fs.mkdirSync(committed, { recursive: true });
fs.mkdirSync(scratch, { recursive: true });
for (const provider of names) {
  const original = [header];
  const generatedRows = [header];
  for (const [specifier, file] of reference) {
    if (specifier.split("/")[1] !== provider) continue;
    const key = "." + specifier.slice(("@apicity/" + provider).length);
    const a = await load(file);
    const b = await load(candidate.get(specifier));
    for (const name of [...new Set([...a.keys(), ...b.keys()])].sort()) {
      if (a.has(name)) original.push(describe(key, name, a.get(name)));
      if (b.has(name)) generatedRows.push(describe(key, name, b.get(name)));
      tally(specifier, name, a.get(name), b.get(name));
    }
  }
  const file = path.join(committed, provider + ".tsv");
  const content = original.join("\n") + "\n";
  if (check) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== content)
      drift.push(provider);
  } else fs.writeFileSync(file, content);
  fs.writeFileSync(
    path.join(scratch, provider + ".tsv"),
    generatedRows.join("\n") + "\n"
  );
}
for (const file of fs.readdirSync(committed)) {
  if (file.endsWith(".tsv") && !names.includes(file.slice(0, -4)))
    drift.push(file);
}
if (drift.length)
  throw new Error("Review changed package face: " + drift.join(", "));
fs.writeFileSync(path.join(work, "diff.tsv"), diff.join("\n") + "\n");
fs.writeFileSync(path.join(work, "schema-diff.tsv"), schemas.join("\n") + "\n");
console.log(schemas.length - 1, "schema exports compared in both directions");
console.log(
  reference.size,
  "entries,",
  diff.length - 1,
  "rows,",
  functions,
  "client paths"
);
counts("face", summary);

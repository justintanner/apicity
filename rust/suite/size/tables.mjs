// EXPERIMENT ac-1see66. The schema table of a package (its checks.js), and
// the part of it that some of its exported schemas need.
//   tables.mjs    sizes of every package's table, and of one schema's part
import fs from "node:fs";
import path from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const BINDINGS = path.resolve(import.meta.dirname, "../../bindings/js");

export function tableIn(source) {
  const text = source.slice(source.indexOf("export default ") + 15);
  return JSON.parse(JSON.parse(text.trim().replace(/;$/, "")));
}

/** `names` and what they reach, renumbered; `places` is name -> place. */
export function part(table, names) {
  const kept = { nodes: [], functions: [], values: [] };
  const seen = { nodes: new Map(), functions: new Map(), values: new Map() };
  const rows = { nodes: table.nodes, ...table.code };
  function keep(list, place, copy) {
    if (seen[list].has(place)) return seen[list].get(place);
    const at = kept[list].push(null) - 1;
    seen[list].set(place, at);
    kept[list][at] = copy(structuredClone(rows[list][place]));
    return at;
  }
  const schema = (place) => keep("nodes", place, nodeOf);
  const call = (place) =>
    keep("functions", place, (row) => {
      for (const name of Object.keys(row.names))
        row.names[name] = tree(row.names[name]);
      return row;
    });
  const shared = (place) => keep("values", place, tree);
  /** A tree names functions `#n`, shared values `@n` and schemas `$n`. */
  function tree(node) {
    if (!Array.isArray(node)) return node;
    if (node[0] === "i" && typeof node[1] === "string") {
      const [, mark, digits] = /^([#@$])(\d+)$/.exec(node[1]) ?? [];
      const into = { "#": call, "@": shared, $: schema }[mark];
      return into ? ["i", mark + into(Number(digits))] : node;
    }
    return node.map(tree);
  }
  function nodeOf(node) {
    const { kind } = node;
    for (const key of ["array", "optional", "nullable", "lazy"])
      if (kind[key] !== undefined) kind[key] = schema(kind[key]);
    for (const key of ["default", "prefault"])
      if (kind[key]) kind[key] = [schema(kind[key][0]), tree(kind[key][1])];
    for (const key of ["union", "pipe"])
      if (kind[key]) kind[key] = kind[key].map(schema);
    if (kind.tagged_union)
      kind.tagged_union.options = kind.tagged_union.options.map(schema);
    for (const holder of [kind.object, kind.tuple])
      if (holder && typeof holder.rest === "number")
        holder.rest = schema(holder.rest);
    if (kind.object)
      kind.object.shape = kind.object.shape.map(([key, place]) => [
        key,
        schema(place),
      ]);
    if (kind.tuple) kind.tuple.items = kind.tuple.items.map(schema);
    if (kind.record) {
      kind.record.key = schema(kind.record.key);
      kind.record.value = schema(kind.record.value);
    }
    for (const { rule } of node.checks ?? []) {
      if (rule.refine) rule.refine.call = call(rule.refine.call);
      for (const key of ["super_refine", "overwrite"])
        if (rule[key] !== undefined) rule[key] = call(rule[key]);
    }
    return node;
  }
  const places = Object.fromEntries(
    names.map((name) => [name, schema(table.named[name])])
  );
  const none = {
    endpoints: {},
    guards: {},
    parameters: {},
    checks: {},
    carried: {},
    named: {},
    maps: {},
  };
  const { nodes, functions, values } = kept;
  return { places, table: { ...none, nodes, code: { functions, values } } };
}

const sizes = (text) => [
  Buffer.byteLength(text),
  gzipSync(text).length,
  brotliCompressSync(text).length,
];

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const all = [];
  const parts = [];
  for (const name of fs.readdirSync(BINDINGS)) {
    const file = path.join(BINDINGS, name, "checks.js");
    if (!fs.existsSync(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    const table = tableIn(source);
    all.push([
      name,
      ...sizes(source),
      Object.keys(table.named).length,
      table.nodes.length,
    ]);
    for (const schema of Object.keys(table.named)) {
      const text = JSON.stringify(part(table, [schema]).table);
      parts.push([
        `${name} ${schema}`,
        Buffer.byteLength(text),
        gzipSync(text).length,
      ]);
    }
  }
  const sorted = (rows) => rows.sort((a, b) => a[1] - b[1]);
  console.log("package\traw\tgzip\tbrotli\texported schemas\tnodes");
  for (const row of sorted(all).reverse()) console.log(row.join("\t"));
  const at = (rows, share) =>
    rows[Math.min(rows.length - 1, Math.floor(rows.length * share))].join("\t");
  console.log("\nmedian package\t" + at(all.reverse(), 0.5));
  sorted(parts);
  console.log(
    `\none schema and what it reaches, ${parts.length} exported schemas`
  );
  for (const [label, share] of [
    ["median", 0.5],
    ["nine of ten are under", 0.9],
    ["largest", 1],
  ])
    console.log(label + "\t" + at(parts, share));
}

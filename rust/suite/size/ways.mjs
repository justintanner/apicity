// EXPERIMENT ac-1see66. Every way to carry the core in a browser bundle:
//   ways.mjs --npm <dir of published tarballs> --wasm <dir of modules>
//     [--names <tsv: specifier, V:name>] [--tool browser|vite] [--keep <dir>]
//     [--only <text>]
// Bundles one program with the published packages and with the generated
// ones, each way, runs every bundle in Node and compares the verdicts.
// Prints bytes as raw, gzip and brotli (Node's defaults, as bundles.mjs).
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, promisify } from "node:util";
import { brotliCompress, deflateRawSync, gzipSync } from "node:zlib";
import { build } from "esbuild";
import { build as vite } from "vite";
import { part, tableIn } from "./tables.mjs";

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, "../../..");
const BINDINGS = path.join(REPO, "rust/bindings/js");
const { values: options } = parseArgs({
  options: {
    npm: { type: "string" },
    wasm: { type: "string" },
    names: { type: "string" },
    tool: { type: "string", default: "browser" },
    keep: { type: "string" },
    only: { type: "string", default: "" },
    // a package whose schemas the program takes from the index instead
    index: { type: "string", default: "" },
  },
});
const SIX = ["alibaba", "google", "kie", "machgen", "openai", "wavespeed"];

/** What the program imports: package -> exported names. */
const wanted = {};
if (options.names) {
  for (const line of fs.readFileSync(options.names, "utf8").split("\n")) {
    const [specifier, name] = line.split("\t");
    const [, pkg] = /^@apicity\/([a-z]+)\/zod$/.exec(specifier) ?? [];
    if (SIX.includes(pkg) && /^V:\w+$/.test(name))
      (wanted[pkg] ??= []).push(name.slice(2));
    if (
      options.index &&
      specifier === `@apicity/${options.index}` &&
      /^V:\w+Schema$/.test(name)
    )
      (wanted[options.index] ??= []).push(name.slice(2));
  }
} else wanted.binance = ["BinanceAvgPriceRequestSchema"];

const preload = `import { init } from "@apicity/core/wasm.js"; await init(globalThis.apicityCore);\n`;
const one = `import { BinanceAvgPriceRequestSchema as schema } from "@apicity/binance/zod";
export const verdict = schema.parse({ symbol: "ETH" }).symbol;
if (verdict !== "ETH" || schema.safeParse({ symbol: "" }).success !== false) {
  throw new Error("unexpected schema verdict");
}
`;
const many =
  Object.entries(wanted)
    .map(
      ([pkg, names]) =>
        `import { ${names.join(", ")} } from "@apicity/${pkg}${pkg === options.index ? "" : "/zod"}";`
    )
    .join("\n") +
  `
const all = { ${Object.values(wanted).flat().join(", ")} };
const values = [{}, "x", { model: "nope", prompt: "x", input: {} }];
const said = (schema, value) => {
  const { success, error } = schema.safeParse(value);
  return success || error.issues.map(({ code, path, message }) => [code, path, message]);
};
export const verdict = JSON.stringify(Object.entries(all).map(([name, it]) => [name,
  typeof it?.safeParse === "function" ? values.map((value) => said(it, value)) : typeof it]));
`;
const program = options.names ? many : one;

const TODAY = path.join(BINDINGS, "runtime/apicity_core.wasm");
const wasm = (name) =>
  name === "today" ? TODAY : path.resolve(options.wasm, name + ".wasm");
// core: which module. carry: base64 (today), deflate (compressed before
// base64) or file (beside the bundle). data: all (today: the schemas of a
// package and its request spec), schemas (without the spec) or used (only
// the schemas the program names and what they reach).
const ways = [
  ["today", "base64", "all"],
  ["today", "deflate", "all"],
  ["today", "file", "all"],
  ...["s", "z", "mix"].map((opt) => ["apicity-wasm-" + opt, "base64", "all"]),
  ["apicity-wasm-z", "deflate", "all"],
  ["apicity-wasm-z", "file", "all"],
  ...["3", "s", "z"].map((opt) => [
    "apicity-judge-wasm-" + opt,
    "base64",
    "schemas",
  ]),
  ...["3", "s", "z"].map((opt) => [
    "apicity-judge-wasm-" + opt,
    "deflate",
    "schemas",
  ]),
  ["apicity-judge-wasm-z", "file", "schemas"],
  ["apicity-judge-wasm-z", "deflate", "used"],
  ["apicity-judge-wasm-z", "file", "used"],
  ["judge-host-s", "deflate", "schemas"],
  ["judge-host-z", "deflate", "schemas"],
  ["judge-host-z", "file", "schemas"],
  ["judge-host-z", "deflate", "used"],
  ["judge-host-z", "file", "used"],
  ...[
    "apicity-wasm-z-opt",
    "apicity-judge-wasm-z-opt",
    "judge-host-z-opt",
  ].flatMap((core) =>
    core.startsWith("apicity-wasm")
      ? [
          [core, "deflate", "all"],
          [core, "file", "all"],
        ]
      : [
          [core, "deflate", "schemas"],
          [core, "file", "schemas"],
          [core, "deflate", "used"],
          [core, "file", "used"],
        ]
  ),
  ["judge-host-nodoc-z", "deflate", "used"],
  ["judge-host-nodoc-z", "file", "used"],
].filter(([core, ...rest]) => {
  const label = [core, ...rest].join(" ");
  if (!label.includes(options.only)) return false;
  if (fs.existsSync(wasm(core))) return true;
  console.error("not built, left out:", label);
  return false;
});

const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-ways-"));
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const edit = (file, change) => {
  const before = fs.readFileSync(file, "utf8");
  const after = change(before);
  assert.notEqual(after, before, file);
  fs.writeFileSync(file, after);
};

const reference = path.join(work, "published");
for (const pkg of Object.keys(wanted)) {
  const to = path.join(reference, "node_modules/@apicity", pkg);
  fs.mkdirSync(to, { recursive: true });
  const archive = path.resolve(options.npm, `apicity-${pkg}-0.34.10.tgz`);
  execFileSync("tar", ["-xzf", archive, "-C", to, "--strip-components=1"]);
}
const link = (dir) => {
  write(path.join(dir, "package.json"), `{"type":"module"}`);
  for (const name of ["zod", "ws"])
    fs.symlinkSync(
      fs.realpathSync(path.join(REPO, "node_modules", name)),
      path.join(dir, "node_modules", name),
      "dir"
    );
};
link(reference);

/** The generated packages laid out as rust/suite/pack.mjs does. */
function stage(dir, core, carry, data) {
  const scope = path.join(dir, "node_modules/@apicity");
  const runtime = path.join(scope, "core");
  fs.cpSync(path.join(BINDINGS, "runtime"), runtime, { recursive: true });
  fs.rmSync(path.join(runtime, "apicity_core.wasm"));
  write(
    path.join(runtime, "package.json"),
    JSON.stringify({
      name: "@apicity/core",
      version: "0.0.0",
      type: "module",
      sideEffects: false,
      imports: {
        "#apicity-core": { default: "./inline.js" },
        "#apicity-host": { node: "./node.js", default: "./web.js" },
      },
      exports: { ".": "./core.js", "./*.js": "./*.js" },
    })
  );
  const bytes = fs.readFileSync(wasm(core));
  const packed =
    carry === "deflate" ? deflateRawSync(bytes, { level: 9 }) : bytes;
  write(
    path.join(runtime, "inline.js"),
    carry === "file"
      ? "export default undefined;\n"
      : `export default "${packed.toString("base64")}";\n`
  );
  const module = path.join(runtime, "module.js");
  if (carry === "deflate") {
    fs.copyFileSync(
      path.join(HERE, "inflate.mjs"),
      path.join(runtime, "inflate.js")
    );
    edit(
      module,
      (text) =>
        `import { inflate } from "./inflate.js";\n` +
        text.replace(
          "? decode(bundled)",
          `? inflate(decode(bundled), ${bytes.length})`
        )
    );
  }
  if (carry === "file") {
    edit(module, (text) =>
      text.replace(
        ": await WebAssembly.compile(given)",
        ": ArrayBuffer.isView(given) ? await WebAssembly.compile(given) : await WebAssembly.compileStreaming(given)"
      )
    );
  }
  if (core.includes("host")) {
    fs.copyFileSync(path.join(HERE, "host.mjs"), path.join(runtime, "host.js"));
    edit(
      module,
      (text) =>
        `import { hostFor } from "./host.js";\n` +
        text.replaceAll(
          "(module, {})",
          "(module, { host: hostFor(() => own) })"
        )
    );
  }
  for (const [pkg, names] of Object.entries(wanted)) {
    const from = path.join(
      reference,
      "node_modules/@apicity",
      pkg,
      "package.json"
    );
    const manifest = JSON.parse(fs.readFileSync(from, "utf8"));
    const to = path.join(scope, pkg);
    write(path.join(to, "package.json"), JSON.stringify(manifest));
    const dist = path.join(to, "dist/src");
    fs.cpSync(path.join(BINDINGS, pkg), dist, { recursive: true });
    for (const file of fs
      .readdirSync(dist)
      .filter((file) => file.endsWith(".js"))) {
      const text = fs.readFileSync(path.join(dist, file), "utf8");
      fs.writeFileSync(
        path.join(dist, file),
        text.replaceAll('"../runtime/', '"@apicity/core/')
      );
    }
    if (data === "all") continue;
    edit(path.join(dist, "provider.js"), (text) =>
      text
        .replace('import SPEC from "./spec.js";', 'const SPEC = "";')
        .replace(
          'import EXAMPLES from "./examples.js";',
          "const EXAMPLES = {};"
        )
        .replace(/^  schemas: .*$/m, "  schemas: [],")
    );
    if (data === "schemas") continue;
    const table = tableIn(
      fs.readFileSync(path.join(dist, "checks.js"), "utf8")
    );
    const used = part(
      table,
      names.filter((name) => table.named[name] !== undefined)
    );
    write(
      path.join(dist, "checks.js"),
      `export default ${JSON.stringify(JSON.stringify(used.table))};\n`
    );
    edit(path.join(dist, "zod.js"), (text) =>
      text.replace(
        /^export const (\w+) = (.*)schemaAt\(PROVIDER, \d+\);$/gm,
        (line, name, pure) =>
          used.places[name] === undefined
            ? ""
            : `export const ${name} = ${pure}schemaAt(PROVIDER, ${used.places[name]});`
      )
    );
  }
  link(dir);
}

async function bundle(dir, file) {
  if (options.tool === "vite") {
    const [{ output }] = await vite({
      root: dir,
      configFile: false,
      envFile: false,
      logLevel: "error",
      build: {
        write: false,
        target: "es2022",
        lib: { entry: file, formats: ["es"] },
        rollupOptions: { output: { inlineDynamicImports: true } },
      },
    });
    assert.equal(output.length, 1);
    return output[0].code;
  }
  const { outputFiles } = await build({
    absWorkingDir: dir,
    entryPoints: [file],
    write: false,
    bundle: true,
    minify: true,
    platform: "browser",
    format: "esm",
    target: "es2022",
    logLevel: "error",
  });
  assert.equal(outputFiles.length, 1);
  return outputFiles[0].text;
}

const brotli = promisify(brotliCompress);
const sizes = async (bytes) => [
  Buffer.byteLength(bytes),
  gzipSync(bytes).length,
  (await brotli(bytes)).length,
];
const modules = new Map();
const sizesOf = (file) => {
  if (!modules.has(file)) modules.set(file, sizes(fs.readFileSync(file)));
  return modules.get(file);
};

async function measure(label, dir, file) {
  const source = path.join(dir, "bundle.ts");
  fs.writeFileSync(source, (file ? preload : "") + program);
  const code = await bundle(dir, source);
  const out = path.join(dir, "bundle.mjs");
  fs.writeFileSync(out, code);
  if (options.keep) {
    fs.mkdirSync(options.keep, { recursive: true });
    fs.copyFileSync(
      out,
      path.join(options.keep, label.replaceAll(" ", "-") + ".mjs")
    );
  }
  const script = `${file ? `globalThis.apicityCore = (await import("node:fs")).readFileSync(${JSON.stringify(file)});` : ""}
    const { verdict } = await import(${JSON.stringify(out)}); process.stdout.write(verdict);`;
  const { stdout: verdict } = await promisify(execFile)(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      cwd: work,
      encoding: "utf8",
      env: { PATH: process.env.PATH },
      maxBuffer: 1 << 28,
    }
  );
  const [js, beside] = await Promise.all([
    sizes(code),
    file ? sizesOf(file) : [0, 0, 0],
  ]);
  return {
    label,
    verdict,
    js,
    beside,
    total: js.map((size, i) => size + beside[i]),
  };
}

try {
  const published = await measure("published", reference);
  const rows = [published];
  const queue = ways.entries();
  const turn = async () => {
    for (const [i, [core, carry, data]] of queue) {
      const label = `${core} ${carry} ${data}`;
      const dir = path.join(work, label.replaceAll(" ", "-"));
      stage(dir, core, carry, data);
      rows[i + 1] = await measure(
        label,
        dir,
        carry === "file" ? wasm(core) : undefined
      );
      fs.rmSync(dir, { recursive: true });
    }
  };
  // A few at a time: others work on the machine too.
  await Promise.all([turn(), turn(), turn()]);
  console.log(
    `# ${options.tool}, ${Object.values(wanted).flat().length} names of ${Object.keys(wanted).join(", ")}`
  );
  console.log(
    "way\traw\tgzip\tbrotli\tgzip of published\tof that beside the bundle (gzip, brotli)\tverdicts"
  );
  const first = rows[1]?.verdict;
  for (const { label, verdict, beside, total } of rows) {
    const same =
      verdict === published.verdict
        ? "as published"
        : verdict === first
          ? "as today"
          : "DIFFERENT";
    console.log(
      [
        label,
        ...total,
        (total[1] / published.total[1]).toFixed(2) + "x",
        beside[1] ? `${beside[1]}, ${beside[2]}` : "-",
        same,
      ].join("\t")
    );
    if (same === "DIFFERENT") process.exitCode = 1;
  }
  if (options.keep)
    fs.writeFileSync(
      path.join(options.keep, "verdicts.json"),
      JSON.stringify(
        Object.fromEntries(rows.map(({ label, verdict }) => [label, verdict]))
      )
    );
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}

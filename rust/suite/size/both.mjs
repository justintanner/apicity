// EXPERIMENT ac-1see66. A browser program that imports the client AND the
// /zod entry of one package (binance, esbuild): what it carries when both
// run on one core, and when the /zod entry has a judge of its own.
//   both.mjs <dir of published tarballs> <dir of modules>
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { brotliCompressSync, deflateRawSync, gzipSync } from "node:zlib";
import { build } from "esbuild";

const [npm, modules] = process.argv.slice(2).map((dir) => path.resolve(dir));
const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, "../../..");
const BINDINGS = path.join(REPO, "rust/bindings/js");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-both-"));
const client = `import { createBinance } from "@apicity/binance";
const client = createBinance({ fetch: async () => Response.json({ serverTime: 123 }) });
const time = client.api.v3.time().then(({ serverTime }) => serverTime);`;
const schema = `import { BinanceAvgPriceRequestSchema as schema } from "@apicity/binance/zod";
const judged = schema.parse({ symbol: "ETH" }).symbol + schema.safeParse({ symbol: "" }).success;`;
const programs = {
  client: client + "\nexport const verdict = time;",
  zod: schema + "\nexport const verdict = judged;",
  both:
    client + schema + "\nexport const verdict = time.then((t) => t + judged);",
};

function runtime(dir, core) {
  fs.cpSync(path.join(BINDINGS, "runtime"), dir, { recursive: true });
  const bytes = fs.readFileSync(core);
  fs.writeFileSync(
    path.join(dir, "inline.js"),
    `export default "${deflateRawSync(bytes, { level: 9 }).toString("base64")}";`
  );
  fs.copyFileSync(path.join(HERE, "inflate.mjs"), path.join(dir, "inflate.js"));
  fs.copyFileSync(path.join(HERE, "host.mjs"), path.join(dir, "host.js"));
  const file = path.join(dir, "module.js");
  let text = fs
    .readFileSync(file, "utf8")
    .replace(
      "? decode(bundled)",
      `? inflate(decode(bundled), ${bytes.length})`
    );
  text = `import { inflate } from "./inflate.js";\n` + text;
  if (core.includes("host"))
    text =
      `import { hostFor } from "./host.js";\n` +
      text.replaceAll("(module, {})", "(module, { host: hostFor(() => own) })");
  fs.writeFileSync(file, text);
}
function layout(name, core, judge) {
  const dir = path.join(work, name);
  const own = path.join(dir, "node_modules/@apicity/binance");
  fs.mkdirSync(own, { recursive: true });
  execFileSync("tar", [
    "-xzf",
    path.join(npm, "apicity-binance-0.34.10.tgz"),
    "-C",
    own,
    "--strip-components=1",
  ]);
  for (const dep of ["zod", "ws"])
    fs.symlinkSync(
      fs.realpathSync(path.join(REPO, "node_modules", dep)),
      path.join(dir, "node_modules", dep),
      "dir"
    );
  if (!core) return dir;
  const dist = path.join(own, "dist/src");
  fs.rmSync(dist, { recursive: true });
  fs.cpSync(path.join(BINDINGS, "binance"), dist, { recursive: true });
  const manifest = JSON.parse(
    fs.readFileSync(path.join(own, "package.json"), "utf8")
  );
  const imports = {
    "#apicity-core": "./dist/runtime/inline.js",
    "#apicity-host": "./dist/runtime/web.js",
  };
  fs.writeFileSync(
    path.join(own, "package.json"),
    JSON.stringify({
      ...manifest,
      sideEffects: false,
      imports: { ...imports, "#judge": "./dist/judge/inline.js" },
    })
  );
  runtime(path.join(own, "dist/runtime"), core);
  if (judge) {
    const to = path.join(own, "dist/judge");
    runtime(to, judge);
    const at = path.join(to, "wasm.js");
    fs.writeFileSync(
      at,
      fs.readFileSync(at, "utf8").replace("#apicity-core", "#judge")
    );
    const edit = (from, into, change) =>
      fs.writeFileSync(
        path.join(dist, into),
        change(fs.readFileSync(path.join(dist, from), "utf8"))
      );
    edit("provider.js", "judged.js", (text) =>
      text
        .replace("../runtime/", "../judge/")
        .replace('import SPEC from "./spec.js";', 'const SPEC = "";')
        .replace(
          'import EXAMPLES from "./examples.js";',
          "const EXAMPLES = {};"
        )
    );
    edit("zod.js", "zod.js", (text) =>
      text
        .replaceAll("../runtime/", "../judge/")
        .replace("./provider.js", "./judged.js")
    );
  }
  return dir;
}
const module = (name) => path.join(modules, name + ".wasm");
const today = path.join(BINDINGS, "runtime/apicity_core.wasm");
const dirs = {
  published: layout("published"),
  "one core, as today": layout("today", today),
  "one core at z": layout("z", module("apicity-wasm-z")),
  "core at z + a judge for /zod": layout(
    "z-judge",
    module("apicity-wasm-z"),
    module("apicity-judge-wasm-z")
  ),
  "core at z + a judge with the browser's URL and RegExp": layout(
    "z-host",
    module("apicity-wasm-z"),
    module("judge-host-z")
  ),
};
console.log(
  "layout (deflate before base64)\tprogram\traw\tgzip\tbrotli\tverdict"
);
try {
  await Promise.all(
    Object.entries(dirs).map(async ([label, dir]) => {
      const rows = [];
      for (const [name, code] of Object.entries(programs)) {
        fs.writeFileSync(path.join(dir, name + ".ts"), code);
        const { outputFiles } = await build({
          absWorkingDir: dir,
          entryPoints: [name + ".ts"],
          write: false,
          bundle: true,
          minify: true,
          platform: "browser",
          format: "esm",
          target: "es2022",
          logLevel: "error",
        });
        const text = outputFiles[0].text;
        fs.writeFileSync(path.join(dir, name + ".mjs"), text);
        const verdict = execFileSync(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            `console.log(await (await import(${JSON.stringify(path.join(dir, name + ".mjs"))})).verdict)`,
          ],
          { encoding: "utf8" }
        ).trim();
        rows.push(
          [
            label,
            name,
            Buffer.byteLength(text),
            gzipSync(text).length,
            brotliCompressSync(text).length,
            verdict,
          ].join("\t")
        );
      }
      console.log(rows.join("\n"));
    })
  );
} finally {
  fs.rmSync(work, { recursive: true });
}

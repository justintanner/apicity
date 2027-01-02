// Run after rust:pack. Bundle a consumer of each tarball layout, then move
// just the JS to an empty directory with no node_modules or .wasm files.
import "../migrate/lib/clean-env.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { build as vite } from "vite";
import { generated, installed, packages, work } from "./consumer.mjs";

const schema = `
import { BinanceAvgPriceRequestSchema as schema } from "@apicity/binance/zod";
export const verdict = schema.parse({ symbol: "ETH" }).symbol;
if (verdict !== "ETH" || schema.safeParse({ symbol: "" }).success !== false) {
  throw new Error("unexpected schema verdict");
}
`;
const cases = {
  unused: {
    code: `import "@apicity/binance"; import "@apicity/cost"; import "@apicity/har";
      export const verdict = "unused";`,
    modules: [],
  },
  constants: {
    code: `
      import type { BinanceAvgPriceRequest } from "@apicity/binance/zod";
      import { XaiError, PayGateError as XaiPayGateError } from "@apicity/xai";
      import { XAI_GROK_IMAGINE_VIDEO } from "@apicity/xai/zod";
      import { PayGateError, GRANT_TOKEN_PREFIX, CHEAP_MAX_USD, PRICING_AS_OF } from "@apicity/cost";
      import { REDACTED_HAR_VALUE } from "@apicity/har";
      const request: BinanceAvgPriceRequest = { symbol: XAI_GROK_IMAGINE_VIDEO };
      if (request.symbol !== "grok-imagine-video" || !GRANT_TOKEN_PREFIX ||
          !Number.isFinite(CHEAP_MAX_USD) || !PRICING_AS_OF || !(XaiPayGateError.prototype instanceof Error) ||
          !REDACTED_HAR_VALUE || !(new XaiError("test") instanceof Error) ||
          !(PayGateError.prototype instanceof Error)) throw new Error("missing constant or error");
      export const verdict = "constants";`,
    modules: [],
  },
  schema: { code: schema, modules: ["core"] },
  client: {
    code: `
      import { createBinance } from "@apicity/binance";
      const client = createBinance({ fetch: async () => Response.json({serverTime: 123}) });
      export const verdict = client.api.v3.time().then(({serverTime}) => {
        if (serverTime !== 123) throw new Error("unexpected time");
        return serverTime;
      });`,
    modules: ["core"],
  },
  libraries: {
    code: `
      import { parseTtl } from "@apicity/cost";
      import { responseObject } from "@apicity/har";
      const entry = { response: { status: 200, content: { text: '{"ok":true}' } } };
      if (parseTtl("2m") !== 120 || responseObject(entry)?.ok !== true) throw new Error("library result");
      export const verdict = "libraries";`,
    modules: ["cost", "har"],
  },
};

// The default layout shares one compiled core across different providers.
// In the copy-core experiment there is no @apicity/core package.
if (fs.existsSync(installed(generated, "core"))) {
  cases.constants.code += `
    import { ApicityError } from "@apicity/core";
    if (!(ApicityError.prototype instanceof Error)) throw new Error("core error");`;
  cases.shared = {
    code:
      schema +
      `
      import { XaiChatRequestSchema } from "@apicity/xai/zod";
      if (XaiChatRequestSchema.safeParse({}).success) throw new Error("xai verdict");`,
    modules: ["core"],
  };
}

const literals = new Map();
for (const name of ["core", "cost", "har"]) {
  const dir = name === "core" ? "runtime" : name;
  const file = path.resolve(
    import.meta.dirname,
    "../bindings/js",
    dir,
    "apicity_" + name + ".wasm"
  );
  literals.set(name, fs.readFileSync(file, "base64"));
}

async function bundle(tool, dir, file) {
  if (tool === "vite") {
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
    platform: tool,
    format: "esm",
    target: "es2022",
    logLevel: "silent",
  });
  assert.equal(outputFiles.length, 1);
  return outputFiles[0].text;
}

const moved = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-bundles-"));
const browser = path.join(work, "browser");
fs.mkdirSync(browser, { recursive: true });

async function probe(tool, dir, name, test) {
  const source = path.join(dir, "bundle.ts");
  fs.writeFileSync(source, test.code);
  const code = await bundle(tool, dir, source);
  const label = [tool, path.basename(dir), name].join("-");
  for (const [kind, literal] of literals) {
    const count = code.split(literal).length - 1;
    const expected = dir === generated && test.modules.includes(kind) ? 1 : 0;
    assert.equal(count, expected, label + ": copies of " + kind);
  }
  if (!test.modules.length) assert.doesNotMatch(code, /AGFzbQ|WebAssembly/);
  const file = label + ".mjs";
  fs.writeFileSync(path.join(moved, file), code);
  const result = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const {verdict} = await import("./${file}"); console.log(await verdict)`,
    ],
    {
      cwd: moved,
      encoding: "utf8",
      env: { PATH: process.env.PATH },
    }
  );
  assert.ok(result.trim() && result.trim() !== "undefined", label);
  if (tool !== "node")
    fs.copyFileSync(path.join(moved, file), path.join(browser, file));
  console.log(
    [label, Buffer.byteLength(code), gzipSync(code).length, result.trim()].join(
      "\t"
    )
  );
}

console.log("bundle\traw bytes\tgzip bytes\tresult");
try {
  for (const tool of ["node", "browser", "vite"]) {
    await probe(tool, packages, "schema", cases.schema);
    for (const [name, test] of Object.entries(cases))
      await probe(tool, generated, name, test);
  }
} finally {
  fs.rmSync(moved, { recursive: true, force: true });
}

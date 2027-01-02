#!/usr/bin/env node

/**
 * Run the packed packages on every runtime README.md and CONTRIBUTING.md name:
 * the oldest Node each `engines` allows, Bun, Deno and Cloudflare Workers.
 *
 * On each runtime it imports every provider entry point and makes the calls of
 * `lib/runtime-checks.mjs` against a loopback server; no provider is
 * contacted. On the CLI's oldest Node it also runs two `apicity` commands. The
 * calls that fail must be exactly the `KNOWN_GAPS` of `lib/runtimes.mjs`, so a
 * new gap fails, and so does a gap that has closed: either one changes what
 * docs/runtimes.md should say (ac-qqn00p).
 *
 * Workers runs one esbuild bundle in `workerd`, resolved the way Wrangler
 * resolves it (`workerd`, `worker` and `browser` conditions).
 *
 * Run it after `pnpm run build`, on linux-x64. The runtimes are downloaded once
 * from the npm registry, checked against their pinned hashes and kept under
 * `node_modules/.cache`. CI runs it; `ci:local` does not, because of that
 * download. Pass `--keep` to leave the scratch directory for inspection.
 * After rust:pack pass `--generated` to run against its installed tarballs.
 */

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import * as esbuild from "esbuild";
import { WebSocketServer } from "ws";
import { installPacked, providerDirs } from "./lib/packed-packages.mjs";
import { REPO_ROOT } from "./lib/provider-inventory.mjs";
import {
  GENERATED_GAPS,
  KNOWN_GAPS,
  NODEJS_COMPAT_DEFAULT_DATE,
  NODE_BUILTIN_PACKAGES,
  RUNTIMES,
} from "./lib/runtimes.mjs";

const execFileAsync = promisify(execFile);
const generated = process.argv.includes("--generated");
const gapsByRuntime = generated ? GENERATED_GAPS : KNOWN_GAPS;
const CLI = "@apicity/cli";
const RUN_TIMEOUT_MS = 120_000;
const RESULT_PREFIX = "RESULT ";
const CACHE = path.join(
  REPO_ROOT,
  "node_modules",
  ".cache",
  "apicity-runtimes"
);

/** Returns the path of the runtime's binary, downloading it the first time. */
async function installRuntime({ package: name, version, integrity, bin }) {
  const target = path.join(CACHE, `${name.replace("/", "+")}@${version}`);
  if (!fs.existsSync(target)) {
    const file = `${name.split("/").pop()}-${version}.tgz`;
    const url = `https://registry.npmjs.org/${name}/-/${file}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const hash = createHash("sha512").update(bytes).digest("base64");
    if (`sha512-${hash}` !== integrity) {
      throw new Error(`${url} does not match its pinned hash`);
    }
    fs.mkdirSync(CACHE, { recursive: true });
    const stage = fs.mkdtempSync(path.join(CACHE, "stage-"));
    fs.writeFileSync(path.join(stage, file), bytes);
    const unpacked = path.join(stage, "unpacked");
    fs.mkdirSync(unpacked);
    await execFileAsync("tar", [
      "-xzf",
      path.join(stage, file),
      "-C",
      unpacked,
      "--strip-components=1",
    ]);
    fs.renameSync(unpacked, target);
    fs.rmSync(stage, { recursive: true, force: true });
  }
  return path.join(target, bin);
}

/** Answers every call of `runtime-checks.mjs`; a socket gets one event. */
async function startServer() {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      const xml = req.headers.authorization?.startsWith("AWS4-HMAC-SHA256");
      res.writeHead(200, {
        "content-type": xml ? "application/xml" : "application/json",
      });
      res.end(
        xml
          ? "<ListAllMyBucketsResult><Buckets/></ListAllMyBucketsResult>"
          : JSON.stringify({ serverTime: 1, success: true, code: 200 })
      );
    });
  });
  new WebSocketServer({ server }).on("connection", (socket, { headers }) => {
    const signedIn =
      headers.authorization === "Bearer key" ||
      headers["sec-websocket-protocol"] === "xai-client-secret.key";
    socket.send(
      JSON.stringify({ type: "session.created", signed_in: signedIn })
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-runtimes-"));

/** Runs a binary in the scratch directory, with no credential in reach. */
async function run(bin, args) {
  const { stdout, stderr } = await execFileAsync(bin, args, {
    cwd: work,
    env: { PATH: process.env.PATH, HOME: work, DENO_DIR: `${work}/deno` },
    timeout: RUN_TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
  });
  return `${stdout}\n${stderr}`;
}

function parseResults(output) {
  const line = output.split("\n").find((l) => l.startsWith(RESULT_PREFIX));
  if (!line) throw new Error(`printed no result:\n${output.slice(-2000)}`);
  return JSON.parse(line.slice(RESULT_PREFIX.length));
}

/** Imports every entry point one by one, so a failure names its package. */
function writeConsumer(specifiers) {
  fs.writeFileSync(
    path.join(work, "consumer.mjs"),
    `import { runChecks } from "./runtime-checks.mjs";
const results = {};
for (const name of ${JSON.stringify(specifiers)}) {
  try {
    await import(name);
  } catch (error) {
    results["import " + name] = String(error);
  }
}
Object.assign(results, await runChecks(process.argv[2]));
console.log(${JSON.stringify(RESULT_PREFIX)} + JSON.stringify(results));
process.exit(0);
`
  );
}

/** Bundles a Worker that imports `specifiers` and runs `body` as its test. */
async function bundleWorker(name, specifiers, body) {
  const modules = new Map();
  const imports = specifiers.map(
    (spec, i) => `import * as m${i} from ${JSON.stringify(spec)};`
  );
  const { metafile } = await esbuild.build({
    stdin: {
      contents: `${imports.join("\n")}
import { runChecks } from "./runtime-checks.mjs";
export const modules = [${specifiers.map((_, i) => `m${i}`).join(", ")}];
export default { async test(_controller, env) { ${body} } };
`,
      resolveDir: work,
    },
    absWorkingDir: work,
    outfile: path.join(work, `${name}.js`),
    bundle: true,
    format: "esm",
    target: "es2022",
    conditions: ["workerd", "worker", "browser"],
    mainFields: ["browser", "module", "main"],
    external: ["node:*"],
    plugins: [
      {
        name: "workerd-wasm",
        setup(build) {
          // Like Wrangler, ship the binary as a compiled Worker module.
          build.onResolve(
            { filter: /\.wasm$/ },
            ({ path: file, resolveDir }) => {
              const source = path.resolve(resolveDir, file);
              const id = path.basename(source);
              // --copy-core has independent copies of one binary. Only
              // byte-identical copies may share a Worker module name.
              const prior = modules.get(id);
              if (
                prior &&
                prior !== source &&
                !fs.readFileSync(prior).equals(fs.readFileSync(source))
              ) {
                throw new Error("Conflicting Worker module " + id);
              }
              modules.set(id, source);
              return { path: "./" + id, external: true };
            }
          );
        },
      },
    ],
    metafile: true,
    logLevel: "silent",
  });
  if (generated) {
    const expected = [
      "apicity_core.wasm",
      "apicity_cost.wasm",
      "apicity_har.wasm",
    ];
    if ([...modules.keys()].sort().join() !== expected.join()) {
      throw new Error(
        "Expected three static Worker modules, saw " + [...modules.keys()]
      );
    }
  }
  const wasm = [];
  for (const [file, source] of modules) {
    fs.copyFileSync(source, path.join(work, file));
    wasm.push(`(name = "${file}", wasm = embed "${file}")`);
  }
  return { metafile, wasm };
}

/** `workerd test` exits non-zero when the Worker does not load or throws. */
async function runWorker(bin, name, compatibilityDate, base, wasm) {
  const config = path.join(work, `${name}.capnp`);
  fs.writeFileSync(
    config,
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [
  (name = "main", worker = .worker),
  (name = "internet", network = (allow = ["public", "private", "local"])),
]);
const worker :Workerd.Worker = (
  modules = [${[`(name = "worker", esModule = embed "${name}.js")`, ...wasm].join(", ")}],
  compatibilityDate = "${compatibilityDate}",
  bindings = [(name = "BASE", text = "${base}")],
);
`
  );
  return run(bin, ["test", config]);
}

/** The packages whose own files import a `node:` module. */
function nodeBuiltinPackages(metafile) {
  const names = new Set();
  for (const [file, { imports }] of Object.entries(metafile.inputs)) {
    if (!imports.some(({ path: spec }) => spec.startsWith("node:"))) continue;
    names.add(file.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] ?? file);
  }
  return [...names].sort();
}

async function checkWorkers(bin, specifiers, base) {
  const { metafile, wasm } = await bundleWorker(
    "worker",
    specifiers,
    `console.log(${JSON.stringify(RESULT_PREFIX)} + JSON.stringify(await runChecks(env.BASE)));`
  );
  const results = parseResults(
    await runWorker(bin, "worker", NODEJS_COMPAT_DEFAULT_DATE, base, wasm)
  );

  const builtin = nodeBuiltinPackages(metafile);
  if (builtin.join() !== (generated ? [] : NODE_BUILTIN_PACKAGES).join()) {
    results[`NODE_BUILTIN_PACKAGES (now ${builtin.join(", ")})`] = "is stale";
  }
  // The day before the default, without the flag: every other package loads.
  const before = new Date(`${NODEJS_COMPAT_DEFAULT_DATE}T00:00:00Z`);
  before.setUTCDate(before.getUTCDate() - 1);
  const plain = specifiers.filter(
    (spec) => !builtin.some((n) => spec === n || spec.startsWith(`${n}/`))
  );
  const bundle = await bundleWorker("worker-plain", plain, "");
  await runWorker(
    bin,
    "worker-plain",
    before.toISOString().slice(0, 10),
    base,
    bundle.wasm
  );
  return results;
}

async function checkCli(bin, base) {
  const cli = path.join(work, "node_modules", CLI, "dist", "src", "bin.js");
  await run(bin, [cli, "providers", "--json"]);
  const args = ["api.v3.time", "--base-url", base, "--json"];
  const output = await run(bin, [cli, "binance", ...args]);
  if (!output.includes('"serverTime"')) throw new Error(output.slice(-2000));
}

/** What a runtime's results say that `KNOWN_GAPS` does not, both ways. */
function problems(id, results) {
  const known = gapsByRuntime[id];
  const found = Object.entries(results)
    .filter(([name, error]) => {
      if (error === null) return false;
      return !(name in known && error.includes(known[name]));
    })
    .map(([name, error]) => `${name}: ${error}`);
  const closed = Object.keys(known)
    .filter((name) => !results[name])
    .map(
      (name) =>
        `${name} works now; remove it from the expected gaps and the docs`
    );
  return [...found, ...closed];
}

async function installConsumer() {
  const cli = path.join("packages", "cli");
  if (!generated) return installPacked([...providerDirs(), cli], work);
  const {
    entries,
    generated: dir,
    names,
  } = await import("../rust/suite/consumer.mjs");
  const specifiers = [...(await entries(dir)).keys()];
  fs.cpSync(path.join(dir, "node_modules"), path.join(work, "node_modules"), {
    recursive: true,
    verbatimSymlinks: true,
  });
  // The CLI stays TypeScript. Its dependencies must resolve to these packs.
  await installPacked(
    [cli],
    work,
    names.map((name) => "@apicity/" + name)
  );
  return { specifiers };
}

async function main() {
  if (process.platform !== "linux" || process.arch !== "x64") {
    throw new Error("needs linux-x64; CI runs it on every push");
  }
  const ids = Object.keys(RUNTIMES);
  const [bins, { specifiers }] = await Promise.all([
    Promise.all(ids.map((id) => installRuntime(RUNTIMES[id]))),
    installConsumer(),
  ]);
  const providers = specifiers.filter((spec) => spec !== CLI);
  fs.writeFileSync(
    path.join(work, "package.json"),
    '{ "private": true, "type": "module" }\n'
  );
  fs.copyFileSync(
    fileURLToPath(new URL("./lib/runtime-checks.mjs", import.meta.url)),
    path.join(work, "runtime-checks.mjs")
  );
  writeConsumer(providers);

  const { server, base } = await startServer();
  let failed = false;
  try {
    await Promise.all(
      ids.map(async (id, index) => {
        const { label, args = [] } = RUNTIMES[id];
        let found;
        try {
          const results =
            id === "workers"
              ? await checkWorkers(bins[index], providers, base)
              : parseResults(
                  await run(bins[index], [...args, "consumer.mjs", base])
                );
          found = problems(id, results);
          if (id === "node20") await checkCli(bins[index], base);
        } catch (error) {
          found = [error.stderr || error.message];
        }
        if (found.length > 0) {
          failed = true;
          console.error(`check:runtimes: ${label} FAILED`);
          for (const line of found) console.error(`  ${line}`);
          return;
        }
        const gaps = Object.keys(gapsByRuntime[id]).join(", ") || "none";
        console.log(
          `check:runtimes: ${label}: ${providers.length} entry points load; ` +
            `known gaps: ${gaps}`
        );
      })
    );
  } finally {
    server.closeAllConnections();
    server.close();
  }
  if (failed) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(`check:runtimes: ${error?.stack ?? error}`);
    process.exitCode = 1;
  })
  .finally(() => {
    if (process.argv.includes("--keep")) console.log(`kept ${work}`);
    else fs.rmSync(work, { recursive: true, force: true });
  });

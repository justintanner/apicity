#!/usr/bin/env node

/**
 * Type-check the packed providers the way a node16 consumer sees them.
 *
 * Every provider is packed with `pnpm pack`, the tarballs are unpacked into a
 * scratch `node_modules/@apicity/`, and one consumer file imports every
 * `exports` subpath under `moduleResolution: node16` with `skipLibCheck: false`
 * and `@types/node`. Any declaration a consumer cannot resolve fails the check.
 *
 * `scripts/dist.mjs` appends `.js` to relative specifiers in emitted `.js` and
 * `.d.ts` files. It once rewrote only `from "./x"`, so 126 inline
 * `import("./x")` types and two `from "../types"` clauses shipped without an
 * extension, and a node16 consumer that checks library declarations failed
 * with 127 TS2835 errors (ac-0su9ax). The build, the tests-project typecheck
 * and the replay suite all read source, not packed declarations, so none of
 * them saw it.
 *
 * Run it after `pnpm run build`; it packs the built `dist/`. Runtime
 * dependencies and `@types/node` resolve through symlinks into the
 * repository's own `node_modules`, so no network is needed. Pass `--keep` to
 * leave the scratch directory in place for inspection.
 */

import { execFile } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  installPacked,
  linkDependency,
  providerDirs,
} from "./lib/packed-packages.mjs";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const MAX_ERROR_LINES = 40;

class CheckFailure extends Error {}

// Throw rather than exit so the scratch directory is still removed.
function fail(message) {
  throw new CheckFailure(message);
}

async function main() {
  const keep = process.argv.includes("--keep");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-packed-types-"));
  try {
    const { manifests, specifiers } = await installPacked(providerDirs(), work);
    linkDependency(work, "@types/node");

    const consumer = specifiers
      .map((spec, i) => `import * as m${i} from "${spec}";\nvoid m${i};`)
      .concat("export {};", "")
      .join("\n");
    fs.writeFileSync(path.join(work, "consumer.ts"), consumer);
    fs.writeFileSync(
      path.join(work, "package.json"),
      JSON.stringify({ name: "packed-types-consumer", type: "module" }) + "\n"
    );
    fs.writeFileSync(
      path.join(work, "tsconfig.json"),
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2022",
            module: "node16",
            moduleResolution: "node16",
            strict: true,
            noEmit: true,
            skipLibCheck: false,
            types: ["node"],
          },
          files: ["consumer.ts"],
        },
        null,
        2
      ) + "\n"
    );

    const tsc = require.resolve("typescript/bin/tsc");
    let output = "";
    let code = 0;
    try {
      await execFileAsync(process.execPath, [tsc, "-p", "tsconfig.json"], {
        cwd: work,
        maxBuffer: 64 * 1024 * 1024,
      });
    } catch (error) {
      code = error.code ?? 1;
      output = `${error.stdout ?? ""}${error.stderr ?? ""}`;
    }
    if (code !== 0) {
      const lines = output.trim().split("\n");
      console.error(lines.slice(0, MAX_ERROR_LINES).join("\n"));
      if (lines.length > MAX_ERROR_LINES) {
        console.error(`... ${lines.length - MAX_ERROR_LINES} more lines`);
      }
      fail(
        `${(output.match(/error TS\d+/g) ?? []).length} type errors across ` +
          `${manifests.length} packed providers (node16, skipLibCheck false)`
      );
    }
    console.log(
      `check:packed-types: ${manifests.length} packed providers, ` +
        `${specifiers.length} entry points type-check under node16 ` +
        `(skipLibCheck false)`
    );
  } finally {
    if (keep) console.log(`check:packed-types: kept ${work}`);
    else fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  const detail =
    error instanceof CheckFailure ? error.message : (error?.stack ?? error);
  console.error(`check:packed-types: ${detail}`);
  process.exitCode = 1;
});

// One daily update from the TypeScript packages. Check prerequisites before
// writing anything, and give Cargo only its own settings from the caller.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const NODE = "22.17.1";
const TOOLCHAIN = "1.100.1";
const TARGET = "wasm32-unknown-unknown";
const cargo = { RUSTUP_TOOLCHAIN: TOOLCHAIN };
for (const name of ["CARGO_BUILD_JOBS", "CARGO_HOME", "RUSTUP_HOME"]) {
  if (process.env[name]) cargo[name] = process.env[name];
}
await import("./lib/clean-env.mjs");
delete process.env.APICITY_SPEC_OUT;
const cargoEnv = { ...process.env, ...cargo };

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.versions.node !== NODE) fail(`Use Node ${NODE} for rust:follow.`);
// Asking rustup for the targets first can silently install a missing toolchain.
const compiler = spawnSync("rustup", ["run", TOOLCHAIN, "cargo", "--version"], {
  env: cargoEnv,
});
if (compiler.status !== 0) {
  fail(`Install Rust ${TOOLCHAIN} with rustup before running rust:follow.`);
}
const targets = spawnSync(
  "rustup",
  ["target", "list", "--installed", "--toolchain", TOOLCHAIN],
  {
    encoding: "utf8",
    env: cargoEnv,
  }
);
if (targets.status !== 0 || !targets.stdout.split(/\s+/).includes(TARGET)) {
  fail(
    `Run rustup target add ${TARGET} --toolchain ${TOOLCHAIN} before running rust:follow.`
  );
}

const rust = path.resolve(import.meta.dirname, "..");
const root = path.dirname(rust);
const codegen = path.join(rust, "target/release/apicity-codegen");

function stage(label, command, args, env = process.env, cwd = rust) {
  console.log(`Starting ${label}`);
  const start = performance.now();
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  const minutes = (performance.now() - start) / 60000;
  console.log(`${label} took ${minutes.toFixed(2)} minutes`);
  if (result.status !== 0) fail(`${label} failed.`);
}

// Build just the oracle, without rewriting the TypeScript generators' output.
stage(
  "TypeScript build",
  "pnpm",
  ["-r", "--filter", "./packages/**", "run", "build"],
  process.env,
  root
);
stage("Migration with traces", process.execPath, [
  "migrate/all.mjs",
  "--traces",
]);

const { version } = JSON.parse(
  fs.readFileSync(path.join(root, "packages/cli/package.json"), "utf8")
);
const manifest = path.join(rust, "Cargo.toml");
const text = fs.readFileSync(manifest, "utf8");
const field = /^(\[workspace\.package\]\r?\nversion = )"[^"]+"/m;
if (!field.test(text)) fail("Could not find the Rust workspace version.");
fs.writeFileSync(manifest, text.replace(field, `$1"${version}"`));
stage(
  `Workspace version ${version}`,
  "cargo",
  ["update", "--workspace"],
  cargoEnv
);
stage(
  "Release build",
  "cargo",
  ["build", "--release", "--workspace", "--locked"],
  cargoEnv
);
stage("WebAssembly build", process.execPath, ["migrate/wasm.mjs"], cargoEnv);
stage("Bindings", codegen, []);

// HEAD still contains yesterday's spec. Check this run for reproducibility
// without staging files or making a temporary commit. CI checks against HEAD.
stage("Spec check", process.execPath, [
  "migrate/all.mjs",
  "--check",
  "--against-worktree",
]);
stage("Bindings check", codegen, ["--check"]);

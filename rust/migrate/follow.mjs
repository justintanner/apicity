// One daily update from the TypeScript packages. Check prerequisites before
// writing anything, and give Cargo only its own settings from the caller.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const NODE = "22.17.1";
const TOOLCHAIN = "1.100.1";
const TARGET = "wasm32-unknown-unknown";
const cargo = { RUSTUP_TOOLCHAIN: TOOLCHAIN };
for (const name of [
  "CARGO_BUILD_JOBS",
  "CARGO_HOME",
  "RUSTUP_HOME",
  "CARGO_PROFILE_RELEASE_LTO",
  "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
]) {
  if (process.env[name]) cargo[name] = process.env[name];
}
await import("./lib/clean-env.mjs");
delete process.env.APICITY_SPEC_OUT;
delete process.env.APICITY_ORACLE;

// Keep the pinned Node 22.17.1 first on PATH for every child that uses Node
// (such as APICITY_ORACLE=write / APICITY_ORACLE=node and capture.mjs).
const nodeDir = path.dirname(process.execPath);
const nodePath = [nodeDir, ...(process.env.PATH ?? "").split(path.delimiter)]
  .filter(Boolean)
  .join(path.delimiter);
process.env.PATH = nodePath;

const cargoEnv = { ...process.env, ...cargo };
const hostCargoEnv = {
  ...cargoEnv,
  CARGO_PROFILE_RELEASE_LTO: cargoEnv.CARGO_PROFILE_RELEASE_LTO ?? "false",
  CARGO_PROFILE_RELEASE_CODEGEN_UNITS:
    cargoEnv.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ?? "16",
};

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

const whichCargo = spawnSync(
  "rustup",
  ["which", "--toolchain", TOOLCHAIN, "cargo"],
  {
    encoding: "utf8",
    env: cargoEnv,
  }
);
if (whichCargo.status !== 0 || !whichCargo.stdout.trim()) {
  fail(`Could not locate toolchain cargo for Rust ${TOOLCHAIN}.`);
}
const toolchainCargo = whichCargo.stdout.trim();
const toolchainBin = path.dirname(toolchainCargo);

const toolchainPath = [
  toolchainBin,
  nodeDir,
  ...(process.env.PATH ?? "")
    .split(path.delimiter)
    .filter((dir) => dir && !dir.includes("/mise/shims")),
].join(path.delimiter);
const toolchainCargoEnv = { ...cargoEnv, PATH: toolchainPath };
const hostToolchainEnv = { ...hostCargoEnv, PATH: toolchainPath };

function nodeFreePath(currentPath) {
  const dirs = [];
  const seen = new Set();
  const add = (dir) => {
    if (!dir || seen.has(dir)) return;
    seen.add(dir);
    dirs.push(dir);
  };
  add(toolchainBin);
  for (const dir of (currentPath ?? "").split(path.delimiter)) {
    if (!dir || dir.includes("/mise/shims")) continue;
    if (fs.existsSync(path.join(dir, "node"))) continue;
    add(dir);
  }
  return dirs.join(path.delimiter);
}

const pureEnv = {
  ...hostCargoEnv,
  PATH: nodeFreePath(process.env.PATH),
};
delete pureEnv.APICITY_ORACLE;
delete pureEnv.RUSTUP_TOOLCHAIN;

function hasOnlyLoopbackLinux() {
  if (process.platform !== "linux") return false;
  try {
    const lines = fs
      .readFileSync("/proc/self/net/dev", "utf8")
      .split("\n")
      .slice(2)
      .filter(Boolean);
    let foundLo = false;
    for (const line of lines) {
      const colon = line.indexOf(":");
      if (colon < 0) return false;
      const name = line.slice(0, colon).trim();
      if (name === "lo") {
        foundLo = true;
      } else {
        const flags = Number.parseInt(
          fs.readFileSync(`/sys/class/net/${name}/flags`, "utf8").trim(),
          16
        );
        if (Number.isNaN(flags) || (flags & 1) !== 0) return false;
      }
    }
    return foundLo;
  } catch {
    return false;
  }
}

function inLoopbackJail(command, args) {
  if (process.platform !== "linux" || hasOnlyLoopbackLinux()) {
    return [command, args];
  }
  return [
    "unshare",
    [
      "-rn",
      "sh",
      "-c",
      'ip link set lo up && exec "$@"',
      "--",
      command,
      ...args,
    ],
  ];
}

const rust = path.resolve(import.meta.dirname, "..");
const root = path.dirname(rust);
const codegen = path.join(rust, "target/release/apicity-codegen");
const apicityTest = path.join(rust, "target/release/apicity-test");

const timings = [];
const totalStart = performance.now();

function stage(label, command, args, env = process.env, cwd = rust) {
  console.log(`Starting ${label}`);
  const start = performance.now();
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  const minutes = (performance.now() - start) / 60000;
  timings.push({ label, minutes });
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
  toolchainCargo,
  ["update", "--workspace"],
  hostToolchainEnv
);
stage("Cargo fetch", toolchainCargo, ["fetch", "--locked"], hostToolchainEnv);
stage(
  "Release build",
  toolchainCargo,
  ["build", "--release", "--workspace", "--locked", "--offline"],
  hostToolchainEnv
);
stage(
  "WebAssembly build",
  process.execPath,
  ["migrate/wasm.mjs"],
  toolchainCargoEnv
);
stage("Bindings", codegen, []);

// S1 capture, S2 Node program oracle answers, and S3 ledger.
{
  const [cmd, args] = inLoopbackJail(process.execPath, [
    "rust/suite/capture.mjs",
  ]);
  stage("Capture", cmd, args, process.env, root);
}
{
  const [cmd, args] = inLoopbackJail(toolchainCargo, [
    "test",
    "--release",
    "--locked",
    "--offline",
    "-p",
    "apicity-cli",
    "-p",
    "apicity-paygate",
  ]);
  stage("Node oracle answers", cmd, args, {
    ...hostToolchainEnv,
    APICITY_ORACLE: "write",
  });
}
stage("Ledger", apicityTest, ["ledger", "--write"]);

// HEAD still contains yesterday's spec. Check this run for reproducibility
// without staging files or making a temporary commit. CI checks against HEAD.
stage("Spec check", process.execPath, [
  "migrate/all.mjs",
  "--check",
  "--against-worktree",
]);
stage("Bindings check", codegen, ["--check"]);
{
  const [cmd, args] = inLoopbackJail(process.execPath, [
    "rust/suite/capture.mjs",
    "--check",
  ]);
  stage("Capture check", cmd, args, process.env, root);
}
{
  const [cmd, args] = inLoopbackJail(toolchainCargo, [
    "test",
    "--release",
    "--locked",
    "--offline",
    "-p",
    "apicity-cli",
    "-p",
    "apicity-paygate",
  ]);
  stage("Oracle check", cmd, args, {
    ...hostToolchainEnv,
    APICITY_ORACLE: "node",
  });
}
stage("Ledger check", apicityTest, ["ledger", "--check"]);
stage("Node-free run", "bash", ["suite/pure.sh"], pureEnv, rust);

const totalMinutes = (performance.now() - totalStart) / 60000;
console.log("\nrust:follow stage minutes:");
for (const { label, minutes } of timings) {
  console.log(`  ${label}: ${minutes.toFixed(2)} minutes`);
}
console.log(`  Total: ${totalMinutes.toFixed(2)} minutes`);

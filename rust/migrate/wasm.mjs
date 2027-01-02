// Build the WebAssembly modules that the bindings carry:
//
//   node rust/migrate/wasm.mjs
//
// rustc writes the path of each crate's source into a module, for its panic
// messages. For a crate from the registry that is a path on this machine,
// home directory and all, and the modules are committed: it is replaced.

import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const RUST_DIR = path.resolve(import.meta.dirname, "..");
const CRATES = ["apicity-wasm", "apicity-cost-wasm", "apicity-har-wasm"];

const cargoHome = process.env.CARGO_HOME ?? path.join(os.homedir(), ".cargo");
const sources = path.join(cargoHome, "registry", "src");
const env = {
  ...process.env,
  CARGO_ENCODED_RUSTFLAGS: `--remap-path-prefix=${sources}=/cargo`,
};

// CI and follow speed up native test builds by changing these settings.
// The bindings embed the release modules byte for byte, so always use
// the workspace's release settings for the three WebAssembly artifacts.
delete env.CARGO_PROFILE_RELEASE_LTO;
delete env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS;
delete env.CARGO_PROFILE_RELEASE_PANIC;

const { status } = spawnSync(
  "cargo",
  [
    ...["build", "--release", "--locked"],
    ...["--target", "wasm32-unknown-unknown"],
    ...CRATES.flatMap((name) => ["-p", name]),
  ],
  {
    cwd: RUST_DIR,
    stdio: "inherit",
    env,
  }
);
process.exitCode = status ?? 1;

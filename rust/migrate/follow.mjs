// One update from the TypeScript packages and Rust workspace. Check
// prerequisites before writing anything, skip stages whose input and output
// hashes match their last good stamp, run independent heavy stages side by
// side, and give Cargo only its own settings from the caller.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const NODE_VERSION = "22.17.1";
export const RUST_TOOLCHAIN = "1.100.1";
export const WASM_TARGET = "wasm32-unknown-unknown";
export const STAMP_DIR_RELATIVE = "rust/target/follow-stamps";
export const STAMP_SCHEMA_VERSION = 1;

// Cargo variables forwarded from the caller's environment before clean-env.
// CARGO_BUILD_JOBS controls compilation parallelism only and does not affect
// outputs, so it is intentionally excluded from stage input hashes.
export const CARGO_ENV_VARS = Object.freeze([
  "CARGO_BUILD_JOBS",
  "CARGO_HOME",
  "RUSTUP_HOME",
  "CARGO_PROFILE_RELEASE_LTO",
  "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
  "CARGO_PROFILE_RELEASE_PANIC",
]);

const CARGO_LOCK_INPUTS = Object.freeze([
  "rust/Cargo.toml",
  "rust/Cargo.lock",
  "rust/crates/*/Cargo.toml",
  "rust/bindings/rust/apicity/Cargo.toml",
]);

const CARGO_BUILD_ENV = Object.freeze([
  "CARGO_HOME",
  "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
  "CARGO_PROFILE_RELEASE_LTO",
  "CARGO_PROFILE_RELEASE_PANIC",
  "RUSTUP_HOME",
]);

const CARGO_HOME_ENV = Object.freeze(["CARGO_HOME", "RUSTUP_HOME"]);

const RELEASE_BINARIES = Object.freeze([
  "rust/target/release/apicity",
  "rust/target/release/apicity-paygate",
  "rust/target/release/apicity-codegen",
  "rust/target/release/apicity-test",
]);

const WASM_MODULES = Object.freeze([
  "rust/target/wasm32-unknown-unknown/release/apicity_wasm.wasm",
  "rust/target/wasm32-unknown-unknown/release/apicity_cost_wasm.wasm",
  "rust/target/wasm32-unknown-unknown/release/apicity_har_wasm.wasm",
]);

const WASM_CRATE_GLOBS = Object.freeze([
  "rust/crates/apicity-abi/**",
  "rust/crates/apicity-script/**",
  "rust/crates/apicity-check/**",
  "rust/crates/apicity-core/**",
  "rust/crates/apicity-cost/**",
  "rust/crates/apicity-har/**",
  "rust/crates/apicity-wasm/**",
  "rust/crates/apicity-cost-wasm/**",
  "rust/crates/apicity-har-wasm/**",
]);

const ORACLE_CRATE_GLOBS = Object.freeze([
  "rust/crates/apicity-script/**",
  "rust/crates/apicity-check/**",
  "rust/crates/apicity-core/**",
  "rust/crates/apicity-spec/**",
  "rust/crates/apicity-transport/**",
  "rust/crates/apicity-har/**",
  "rust/crates/apicity-cost/**",
  "rust/crates/apicity-node/**",
  "rust/crates/apicity-paygate/**",
  "rust/crates/apicity-cli/**",
]);

const BINDINGS_SPEC_INPUTS = Object.freeze([
  "rust/target/release/apicity-codegen",
  ...WASM_MODULES,
  "rust/spec/providers/**",
  "rust/spec/schemas/**",
  "rust/spec/schema-types/**",
  "rust/spec/surface/**",
  "rust/spec/answers/**",
]);

const CAPTURE_READ_GLOBS = Object.freeze([
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  ".env",
  ".gitignore",
  ".prettierignore",
  "eslint.config.mjs",
  "LICENSE",
  "AGENTS.md",
  ".claude/CLAUDE.md",
  "CONTRIBUTING.md",
  "MCP.md",
  "README.md",
  "RELEASE.md",
  "pack.toml",
  ".beads/formulas/**",
  "formulas/**",
  ".claude-plugin/**",
  ".github/workflows/**",
  "docs/**",
  "scripts/**",
  "shared/**",
  "skills/**",
  "packages/**/dist/**",
  "packages/**/src/**",
  "packages/**/package.json",
  "packages/**/README.md",
  "packages/**/tsconfig*.json",
  "packages/cli/skills/**",
  "tests/**",
  "rust/bindings/js/**",
  "rust/spec/catalog.json",
  "rust/spec/vectors/xai.jsonl.gz",
  "rust/spec/schema-vectors/xai.jsonl.gz",
  "rust/spec/schema-documents.jsonl.gz",
  "rust/suite/capture.mjs",
  "rust/suite/capture-files.mjs",
  "rust/suite/capture-media.mjs",
  "rust/suite/capture-pins.mjs",
  "rust/suite/capture.config.mjs",
  "rust/suite/capture.setup.mjs",
  "rust/suite/on-bindings.mjs",
  "rust/suite/oracle.sh",
  "rust/suite/scan-timeout.mjs",
  "rust/suite/vitest.config.mjs",
  "rust/migrate/lib/clean-env.mjs",
  "rust/migrate/lib/gzip.mjs",
  "rust/migrate/trace/lib/paths.mjs",
  "rust/migrate/trace/lib/recordings.mjs",
  "rust/migrate/follow.mjs",
  "rust/Cargo.toml",
  "rust/crates/*/Cargo.toml",
]);

const CAPTURE_READ_EXCLUDE = Object.freeze([
  "**/node_modules/**",
  "tests/workflow-state.json",
  "tests/fixtures/harness-generated/*.html",
]);

const ORACLE_READ_GLOBS = Object.freeze([
  "package.json",
  "pnpm-lock.yaml",
  "packages/**/dist/**",
  "packages/**/package.json",
  "packages/cli/skills/**",
  "skills/apicity/SKILL.md",
  "rust/Cargo.toml",
  "rust/Cargo.lock",
  ...ORACLE_CRATE_GLOBS,
  "rust/spec/catalog.json",
  "rust/spec/unicode.json",
  "rust/spec/providers/**",
  "rust/spec/schemas/**",
  "rust/spec/cost/**",
  "rust/spec/vectors/**",
  "tests/recordings/**",
  "tests/fixtures/har-cost/**",
  "tests/fixtures/har-report/**",
  "tests/failures/**",
]);

const ORACLE_READ_EXCLUDE = Object.freeze([
  "rust/spec/cost/vectors/**",
  "**/node_modules/**",
]);

const LEDGER_READ_GLOBS = Object.freeze([
  "rust/target/release/apicity-test",
  "tests/integration/**/*.test.{ts,tsx}",
  "tests/functional/**/*.test.{ts,tsx}",
  "tests/unit/**/*.test.{ts,tsx}",
  "rust/spec/suite/index.jsonl.gz",
  "rust/suite/reasons/**/*.tsv",
  "rust/suite/maps/**/*.tsv",
  "rust/README.md",
  "rust/crates/**/*.rs",
  "rust/bindings/rust/**/*.rs",
]);

function freezeStage(stage) {
  return Object.freeze({
    ...stage,
    reads: Object.freeze({
      globs: Object.freeze([...stage.reads.globs]),
      exclude: Object.freeze([...stage.reads.exclude]),
      node: Boolean(stage.reads.node),
      toolchain: Boolean(stage.reads.toolchain),
      wasmTarget: Boolean(stage.reads.wasmTarget),
      env: Object.freeze([...stage.reads.env].sort()),
    }),
    writes: Object.freeze({
      globs: Object.freeze([...stage.writes.globs]),
      exclude: Object.freeze([...stage.writes.exclude]),
      required: Object.freeze([...stage.writes.required]),
    }),
  });
}

// Single source of truth for every stage's inputs, outputs, execution mode,
// and stamp contract. Pinned by tests/unit/rust-follow.test.ts.
export const STAGES = Object.freeze(
  [
    {
      id: "ts-build",
      label: "TypeScript build",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: [
          "package.json",
          "pnpm-lock.yaml",
          "pnpm-workspace.yaml",
          "tsconfig.base.json",
          "packages/**/package.json",
          "packages/**/tsconfig*.json",
          "packages/**/src/**",
          "packages/**/scripts/**",
          "scripts/endpoint-docs.tsv",
          "skills/apicity/SKILL.md",
        ],
        exclude: ["**/node_modules/**", "**/dist/**"],
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["packages/**/dist/**", "packages/cli/skills/**"],
        exclude: ["**/node_modules/**"],
        required: [
          "packages/cli/dist/src/bin.js",
          "packages/cli/skills/apicity/SKILL.md",
          "packages/provider/cost/dist/src/paygate-cli.js",
        ],
      },
    },
    {
      id: "migrate",
      label: "Migration with traces",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: [
          "package.json",
          "pnpm-lock.yaml",
          ".env",
          "packages/**/dist/**",
          "packages/**/package.json",
          "packages/cli/skills/**",
          "packages/provider/*/src/**",
          "packages/cli/src/**",
          "rust/migrate/**",
          "rust/crates/apicity-cost/vectors/**",
          "rust/crates/apicity-har/vectors/**",
          "tests/vitest.integration.ts",
          "tests/integration-setup.ts",
          "tests/*.ts",
          "tests/integration/**",
          "tests/recordings/**",
          "tests/fixtures/**",
          "tests/failures/**",
        ],
        exclude: [
          "rust/migrate/follow.mjs",
          "rust/migrate/wasm.mjs",
          "**/node_modules/**",
        ],
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["rust/spec/**"],
        exclude: ["rust/spec/raw/**", "rust/spec/suite/**", "rust/spec/oracle/**"],
        required: [
          "rust/spec/catalog.json",
          "rust/spec/unicode.json",
          "rust/spec/traces/summary.json",
        ],
      },
    },
    {
      id: "workspace-version",
      label: "Workspace version",
      cargo: true,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "host-cargo",
      reads: {
        globs: ["packages/cli/package.json", ...CARGO_LOCK_INPUTS],
        exclude: [],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_HOME_ENV,
      },
      writes: {
        globs: ["rust/Cargo.toml", "rust/Cargo.lock"],
        exclude: [],
        required: ["rust/Cargo.toml", "rust/Cargo.lock"],
      },
    },
    {
      id: "cargo-fetch",
      label: "Cargo fetch",
      cargo: true,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "host-cargo",
      reads: {
        globs: CARGO_LOCK_INPUTS,
        exclude: [],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_HOME_ENV,
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "release-build",
      label: "Release build",
      cargo: true,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "host-cargo",
      reads: {
        globs: [
          "rust/Cargo.toml",
          "rust/Cargo.lock",
          "rust/crates/**",
          "rust/bindings/rust/apicity/Cargo.toml",
          "rust/spec/catalog.json",
          "rust/spec/unicode.json",
          "rust/spec/providers/**",
          "rust/spec/schemas/**",
          "rust/spec/cost/**",
          "skills/apicity/SKILL.md",
        ],
        exclude: ["rust/spec/cost/vectors/**"],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_BUILD_ENV,
      },
      writes: {
        globs: RELEASE_BINARIES,
        exclude: [],
        required: RELEASE_BINARIES,
      },
    },
    {
      id: "wasm-build",
      label: "WebAssembly build",
      cargo: true,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "wasm-cargo",
      reads: {
        globs: [
          "rust/migrate/wasm.mjs",
          "rust/Cargo.toml",
          "rust/Cargo.lock",
          ...WASM_CRATE_GLOBS,
          "rust/spec/unicode.json",
          "rust/spec/cost/**",
        ],
        exclude: ["rust/spec/cost/vectors/**"],
        node: true,
        toolchain: true,
        wasmTarget: true,
        env: CARGO_HOME_ENV,
      },
      writes: {
        globs: WASM_MODULES,
        exclude: [],
        required: WASM_MODULES,
      },
    },
    {
      id: "bindings",
      label: "Bindings",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: BINDINGS_SPEC_INPUTS,
        exclude: [],
        node: false,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["rust/bindings/**"],
        exclude: [],
        required: [
          "rust/bindings/js/package.json",
          "rust/bindings/rust/apicity/Cargo.toml",
        ],
      },
    },
    {
      id: "capture",
      label: "Capture",
      cargo: false,
      verifyOnly: false,
      parallelGroup: "capture-and-oracle",
      envProfile: "node",
      reads: {
        globs: CAPTURE_READ_GLOBS,
        exclude: CAPTURE_READ_EXCLUDE,
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["rust/spec/suite/**"],
        exclude: [],
        required: ["rust/spec/suite/index.jsonl.gz"],
      },
    },
    {
      id: "oracle-answers",
      label: "Node oracle answers",
      cargo: true,
      verifyOnly: false,
      parallelGroup: "capture-and-oracle",
      envProfile: "host-cargo",
      reads: {
        globs: ORACLE_READ_GLOBS,
        exclude: ORACLE_READ_EXCLUDE,
        node: true,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_BUILD_ENV,
      },
      writes: {
        globs: ["rust/spec/oracle/**"],
        exclude: [],
        required: ["rust/spec/oracle/program.jsonl.gz"],
      },
    },
    {
      id: "ledger",
      label: "Ledger",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: LEDGER_READ_GLOBS,
        exclude: [],
        node: false,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["rust/suite/ledger.tsv"],
        exclude: [],
        required: ["rust/suite/ledger.tsv"],
      },
    },
    {
      id: "spec-check",
      label: "Spec check",
      cargo: false,
      verifyOnly: true,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: [
          "package.json",
          "pnpm-lock.yaml",
          "packages/**/dist/**",
          "packages/**/package.json",
          "packages/cli/skills/**",
          "packages/provider/*/src/guard-headers.ts",
          "rust/Cargo.toml",
          "rust/migrate/**",
          "rust/crates/apicity-cost/vectors/**",
          "rust/crates/apicity-har/vectors/**",
          "rust/spec/**",
          "tests/recordings/**",
        ],
        exclude: [
          "rust/migrate/follow.mjs",
          "rust/migrate/wasm.mjs",
          "rust/migrate/trace/**",
          "rust/spec/raw/**",
          "rust/spec/suite/**",
          "rust/spec/oracle/**",
          "**/node_modules/**",
        ],
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "bindings-check",
      label: "Bindings check",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: [...BINDINGS_SPEC_INPUTS, "rust/bindings/**"],
        exclude: [],
        node: false,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "capture-check",
      label: "Capture check",
      cargo: false,
      verifyOnly: true,
      parallelGroup: "verify-checks",
      envProfile: "node",
      reads: {
        globs: [...CAPTURE_READ_GLOBS, "rust/spec/suite/**"],
        exclude: CAPTURE_READ_EXCLUDE,
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "oracle-check",
      label: "Oracle check",
      cargo: true,
      verifyOnly: true,
      parallelGroup: "verify-checks",
      envProfile: "host-cargo",
      reads: {
        globs: [...ORACLE_READ_GLOBS, "rust/spec/oracle/**"],
        exclude: ORACLE_READ_EXCLUDE,
        node: true,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_BUILD_ENV,
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "ledger-check",
      label: "Ledger check",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: [...LEDGER_READ_GLOBS, "rust/suite/ledger.tsv"],
        exclude: [],
        node: false,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "pure-run",
      label: "Node-free run",
      cargo: true,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "pure",
      reads: {
        globs: [
          "rust/suite/pure.sh",
          "rust/Cargo.toml",
          "rust/Cargo.lock",
          "rust/crates/**",
          "rust/bindings/rust/**",
          "rust/spec/**",
          "rust/suite/ledger.tsv",
          "rust/suite/reasons/**/*.tsv",
          "rust/suite/maps/**/*.tsv",
          "rust/README.md",
          "skills/apicity/SKILL.md",
          "tests/recordings/**",
          "tests/fixtures/**",
          "tests/failures/**",
          "tests/integration/**/*.test.{ts,tsx}",
          "tests/functional/**/*.test.{ts,tsx}",
          "tests/unit/**/*.test.{ts,tsx}",
        ],
        exclude: ["rust/spec/raw/**"],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: CARGO_BUILD_ENV,
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
  ].map(freezeStage)
);

const STAGE_IDS = new Set(STAGES.map((stage) => stage.id));

const USAGE = `usage: node rust/migrate/follow.mjs [--all] [--verify] [--stage <id[,id...]>] [--no-parallel] [--vitest-workers <N>] [--list] [--help]

  --all                  Ignore stage stamps and run every enabled stage.
  --verify               Also run Spec check, Capture check, and Oracle check (off by default; CI runs all three checks, including four rust-oracle jobs, so nobody owes Oracle check outside CI).
  --stage <id[,id...]>   Run only the named stage(s) in canonical order (repeatable; enables verify-only stages like oracle-check).
  --no-parallel          Run independent stages sequentially instead of side by side.
  --vitest-workers <N>   Cap Vitest workers for trace and capture stages (overrides APICITY_VITEST_WORKERS).
  --list                 Print stage IDs, labels, and flags, then exit.
  --help                 Show this help text.
`;

function parsePositiveInt(raw, label) {
  const value = String(raw ?? "").trim();
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`${label} must be a positive integer, got ${raw}`);
  }
  return value;
}

function parseStageSelection(raw, target, validIds) {
  const parts = String(raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new Error(`--stage requires at least one stage ID\n\n${USAGE}`);
  }
  for (const id of parts) {
    if (!validIds.has(id)) {
      throw new Error(
        `Unknown stage: ${id}. Valid stages: ${[...validIds].join(", ")}`
      );
    }
    if (!target.includes(id)) target.push(id);
  }
}

export function parseFollowArgs(argv = [], validIds = STAGE_IDS) {
  const options = {
    all: false,
    verify: false,
    parallel: true,
    vitestWorkers: undefined,
    stages: undefined,
    list: false,
    help: false,
  };
  const selectedStages = [];
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--all") options.all = true;
    else if (arg === "--verify") options.verify = true;
    else if (arg === "--no-parallel") options.parallel = false;
    else if (arg === "--list") options.list = true;
    else if (arg === "--stage") {
      const next = args[index + 1];
      if (next === undefined || next.startsWith("-")) {
        throw new Error(`--stage requires at least one stage ID\n\n${USAGE}`);
      }
      parseStageSelection(next, selectedStages, validIds);
      index += 1;
    } else if (arg.startsWith("--stage=")) {
      parseStageSelection(arg.slice("--stage=".length), selectedStages, validIds);
    } else if (arg === "--vitest-workers") {
      const next = args[index + 1];
      if (next === undefined || next.startsWith("-")) {
        throw new Error(`--vitest-workers requires a positive integer\n\n${USAGE}`);
      }
      options.vitestWorkers = parsePositiveInt(next, "--vitest-workers");
      index += 1;
    } else if (arg.startsWith("--vitest-workers=")) {
      options.vitestWorkers = parsePositiveInt(
        arg.slice("--vitest-workers=".length),
        "--vitest-workers"
      );
    } else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`Unknown option: ${arg}\n\n${USAGE}`);
  }
  if (selectedStages.length > 0) options.stages = selectedStages;
  return options;
}

/**
 * @param {{
 *   callerTestWorkers?: string | undefined,
 *   cargoBuildJobs?: string | undefined,
 *   availableParallelism?: number | undefined,
 * }} [options]
 */
export function computeParallelTestWorkers({
  callerTestWorkers = undefined,
  cargoBuildJobs = undefined,
  availableParallelism = os.availableParallelism(),
} = {}) {
  if (callerTestWorkers !== undefined && callerTestWorkers !== "") {
    return parsePositiveInt(callerTestWorkers, "APICITY_TEST_WORKERS");
  }
  const halfCores = Math.max(1, Math.floor(Math.max(1, availableParallelism) / 2));
  const parsedJobs = Number.parseInt(String(cargoBuildJobs ?? ""), 10);
  if (Number.isInteger(parsedJobs) && parsedJobs > 0) {
    return String(Math.max(1, Math.min(parsedJobs, halfCores)));
  }
  return String(halfCores);
}

/**
 * Resolve Vitest's `--maxWorkers` for a follow stage.
 * - Explicit `--vitest-workers` or `APICITY_VITEST_WORKERS` always wins.
 * - When a Vitest stage runs alone on an idle machine, returns `undefined`
 *   (Vitest's default across available cores).
 * - When running side by side with the Cargo/oracle stage, caps Vitest to at
 *   most half the machine's cores, the cores left by `oracleWorkers`, and
 *   `CARGO_BUILD_JOBS` when set (leaving headroom for OS/bead-store on shared
 *   boxes so widest concurrency stays <= 2 * CARGO_BUILD_JOBS).
 *
 * @param {{
 *   callerVitestWorkers?: string | undefined,
 *   parallel?: boolean | undefined,
 *   oracleWorkers?: string | number | undefined,
 *   cargoBuildJobs?: string | undefined,
 *   availableParallelism?: number | undefined,
 * }} [options]
 */
export function computeVitestWorkers({
  callerVitestWorkers = undefined,
  parallel = false,
  oracleWorkers = undefined,
  cargoBuildJobs = undefined,
  availableParallelism = os.availableParallelism(),
} = {}) {
  if (callerVitestWorkers !== undefined && callerVitestWorkers !== "") {
    return parsePositiveInt(callerVitestWorkers, "APICITY_VITEST_WORKERS");
  }
  if (!parallel) return undefined;
  const cores = Math.max(1, availableParallelism);
  const halfCores = Math.max(1, Math.floor(cores / 2));
  const parsedOracle = Number.parseInt(String(oracleWorkers ?? ""), 10);
  const remaining =
    Number.isInteger(parsedOracle) && parsedOracle > 0
      ? Math.max(1, cores - parsedOracle)
      : halfCores;
  let budget = Math.min(halfCores, remaining);
  const parsedJobs = Number.parseInt(String(cargoBuildJobs ?? ""), 10);
  if (Number.isInteger(parsedJobs) && parsedJobs > 0) {
    budget = Math.min(budget, parsedJobs);
  }
  return String(Math.max(1, budget));
}

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

/** Expand repo-relative globs into a sorted list of existing files/symlinks. */
export function resolveStageFiles(root, spec, globCache) {
  if (!spec || spec.globs.length === 0) return [];
  const exclude = spec.exclude.length > 0 ? [...spec.exclude] : undefined;
  const excludeKey = exclude ? JSON.stringify(exclude) : "";
  const files = new Set();
  for (const pattern of spec.globs) {
    const cacheKey = `${pattern}\0${excludeKey}`;
    let matched = globCache?.get(cacheKey);
    if (!matched) {
      const raw = fs.globSync(pattern, { cwd: root, exclude });
      matched = [];
      for (const entry of raw) {
        const normalized = toPosix(entry);
        const full = path.join(root, normalized);
        let stat;
        try {
          stat = fs.lstatSync(full);
        } catch {
          continue;
        }
        if (stat.isFile() || stat.isSymbolicLink()) {
          matched.push(normalized);
        }
      }
      if (globCache) globCache.set(cacheKey, matched);
    }
    for (const file of matched) files.add(file);
  }
  return [...files].sort();
}

function hashSingleFile(root, relPath, cache) {
  if (cache?.has(relPath)) return cache.get(relPath);
  const full = path.join(root, relPath);
  const stat = fs.lstatSync(full);
  const digest = createHash("sha256");
  if (stat.isSymbolicLink()) {
    const target = fs.readlinkSync(full, "utf8");
    digest.update("symlink\0").update(target);
  } else {
    const contents = fs.readFileSync(full);
    digest
      .update("file\0")
      .update(String(contents.length))
      .update("\0")
      .update(contents);
  }
  const value = digest.digest("hex");
  if (cache) cache.set(relPath, value);
  return value;
}

function hashFileList(root, files, cache) {
  const digest = createHash("sha256");
  for (const relPath of files) {
    const fileHash = hashSingleFile(root, relPath, cache);
    digest.update(JSON.stringify([relPath, fileHash])).update("\n");
  }
  return digest.digest("hex");
}

function stageEnvSnapshot(stage, context) {
  const profileEnv =
    context.envByProfile?.[stage.envProfile] ?? context.env ?? {};
  const snapshot = {};
  for (const name of stage.reads.env) {
    snapshot[name] = profileEnv[name] ?? null;
  }
  return snapshot;
}

/**
 * Compute the deterministic input and output hashes for one stage.
 * `missingRequired` lists any required output path not currently present.
 */
export function computeStageHashes({ stage, root, context, cache, globCache }) {
  const inputFiles = resolveStageFiles(root, stage.reads, globCache);
  const inputFilesHash = hashFileList(root, inputFiles, cache);
  const inputMeta = {
    schema: STAMP_SCHEMA_VERSION,
    id: stage.id,
    reads: stage.reads,
    writes: stage.writes,
    node: stage.reads.node ? (context.node ?? null) : null,
    toolchain: stage.reads.toolchain ? (context.toolchain ?? null) : null,
    wasmTarget: stage.reads.wasmTarget ? (context.wasmTarget ?? null) : null,
    env: stageEnvSnapshot(stage, context),
    inputFilesHash,
  };
  const inputHash = createHash("sha256")
    .update(JSON.stringify(inputMeta))
    .digest("hex");

  const outputFiles = resolveStageFiles(root, stage.writes, globCache);
  const missingRequired = stage.writes.required.filter(
    (relPath) => !fs.existsSync(path.join(root, relPath))
  );
  const outputHash =
    stage.writes.globs.length === 0
      ? "none"
      : hashFileList(root, outputFiles, cache);

  return {
    inputHash,
    outputHash,
    inputCount: inputFiles.length,
    outputCount: outputFiles.length,
    missingRequired,
  };
}

export function stampPathFor(stampDir, stageId) {
  return path.join(stampDir, `${stageId}.json`);
}

export function readStamp(stampFile) {
  try {
    const parsed = JSON.parse(fs.readFileSync(stampFile, "utf8"));
    if (
      parsed &&
      typeof parsed === "object" &&
      parsed.schema === STAMP_SCHEMA_VERSION &&
      typeof parsed.inputHash === "string" &&
      typeof parsed.outputHash === "string"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStamp(stampFile, stamp) {
  fs.mkdirSync(path.dirname(stampFile), { recursive: true });
  const tmp = `${stampFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(stamp, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, stampFile);
}

function displayStampPath(root, stampFile) {
  const rel = toPosix(path.relative(root, stampFile));
  return rel.startsWith("..") ? stampFile : rel;
}

export function evaluateStage({
  stage,
  root,
  stampDir,
  context,
  all,
  cache,
  globCache,
}) {
  const stampFile = stampPathFor(stampDir, stage.id);
  const displayStamp = displayStampPath(root, stampFile);
  if (all) {
    return {
      skip: false,
      reason: "--all",
      stampFile,
      displayStamp,
    };
  }
  const current = computeStageHashes({
    stage,
    root,
    context,
    cache,
    globCache,
  });
  const stamp = readStamp(stampFile);
  if (!stamp || stamp.stage !== stage.id) {
    return {
      skip: false,
      reason: `no stamp ${displayStamp}`,
      stampFile,
      displayStamp,
      current,
    };
  }
  const inputsMatch = stamp.inputHash === current.inputHash;
  const outputsPresent =
    current.missingRequired.length === 0 &&
    (stage.writes.globs.length === 0 || current.outputCount > 0);
  const outputsMatch = outputsPresent && stamp.outputHash === current.outputHash;

  if (inputsMatch && outputsMatch) {
    return {
      skip: true,
      reason: `unchanged; stamp ${displayStamp} in=${current.inputHash.slice(0, 12)} out=${current.outputHash === "none" ? "none" : current.outputHash.slice(0, 12)}`,
      stampFile,
      displayStamp,
      current,
      stamp,
    };
  }
  if (!inputsMatch && !outputsMatch) {
    return {
      skip: false,
      reason: `inputs and outputs changed; stamp ${displayStamp}`,
      stampFile,
      displayStamp,
      current,
    };
  }
  if (!inputsMatch) {
    return {
      skip: false,
      reason: `inputs changed; stamp ${displayStamp}`,
      stampFile,
      displayStamp,
      current,
    };
  }
  return {
    skip: false,
    reason: `outputs changed; stamp ${displayStamp}`,
    stampFile,
    displayStamp,
    current,
  };
}

/** Group consecutive stages that share a non-null parallelGroup. */
export function buildExecutionBatches(stages) {
  const batches = [];
  for (const stage of stages) {
    const prev = batches.at(-1);
    if (
      stage.parallelGroup !== null &&
      prev &&
      prev.parallelGroup === stage.parallelGroup
    ) {
      prev.stages.push(stage);
    } else {
      batches.push({
        parallelGroup: stage.parallelGroup,
        stages: [stage],
      });
    }
  }
  return batches;
}

/**
 * Execute the full follow plan with stamp checking, optional side-by-side
 * execution of independent groups, and stamp updates on success.
 *
 * @param {{
 *   stages?: readonly any[],
 *   root: string,
 *   stampDir?: string,
 *   context: any,
 *   options?: {
 *     all?: boolean,
 *     verify?: boolean,
 *     parallel?: boolean,
 *     stages?: readonly string[] | undefined,
 *   },
 *   runStage: (stage: any, info: { parallel: boolean, label: string, signal?: AbortSignal }) => Promise<void> | void,
 *   labelFor?: (stage: any) => string,
 *   log?: (line: string) => void,
 * }} params
 */
export async function executePlan({
  stages = STAGES,
  root,
  stampDir = path.join(root, STAMP_DIR_RELATIVE),
  context,
  options = { all: false, verify: false, parallel: true },
  runStage,
  labelFor = (stage) => stage.label,
  log = (line) => console.log(line),
}) {
  const cache = new Map();
  const globCache = new Map();
  const timings = [];
  const parallelSavings = [];
  const totalStart = performance.now();

  const invalidateCacheForOutputs = (stage) => {
    if (stage.writes.globs.length === 0) return;
    // Clear cached hashes and globs for every path that may have been created,
    // updated, or removed by this stage.
    const prefixes = new Set();
    for (const glob of stage.writes.globs) {
      const head = glob.split("*")[0].replace(/\/$/, "");
      if (!head) {
        cache.clear();
        globCache.clear();
        return;
      }
      prefixes.add(head);
    }
    for (const key of [...cache.keys()]) {
      for (const prefix of prefixes) {
        if (key === prefix || key.startsWith(`${prefix}/`)) {
          cache.delete(key);
          break;
        }
      }
    }
    for (const key of [...globCache.keys()]) {
      const pattern = key.split("\0")[0];
      const patternHead = pattern.split("*")[0].replace(/\/$/, "");
      for (const prefix of prefixes) {
        if (
          !patternHead ||
          patternHead === prefix ||
          patternHead.startsWith(`${prefix}/`) ||
          prefix.startsWith(`${patternHead}/`)
        ) {
          globCache.delete(key);
          break;
        }
      }
    }
  };

    const runOne = async (stage, { reason, stampFile, parallel, signal }) => {
      const label = labelFor(stage);
      log(`Starting ${label} (${reason})`);
      const start = performance.now();
      try {
        await runStage(stage, { parallel, label, signal });
      } catch (error) {
        const minutes = (performance.now() - start) / 60000;
        timings.push({ id: stage.id, label, minutes, status: "failed" });
        log(`${label} took ${minutes.toFixed(2)} minutes`);
        fs.rmSync(stampFile, { force: true });
        throw error;
      }
      const minutes = (performance.now() - start) / 60000;
      invalidateCacheForOutputs(stage);
      // Compute post-run input & output hashes so stages that update one of
      // their own read files (e.g. workspace-version updating rust/Cargo.toml)
      // match cleanly on the next run.
      const post = computeStageHashes({ stage, root, context, cache, globCache });
      if (post.missingRequired.length > 0) {
        fs.rmSync(stampFile, { force: true });
        throw new Error(
          `${label} finished without required outputs: ${post.missingRequired.join(", ")}`
        );
      }
      writeStamp(stampFile, {
        schema: STAMP_SCHEMA_VERSION,
        stage: stage.id,
        inputHash: post.inputHash,
        outputHash: post.outputHash,
        inputCount: post.inputCount,
        outputCount: post.outputCount,
        recordedAt: new Date().toISOString(),
      });
      log(`${label} took ${minutes.toFixed(2)} minutes`);
      return { id: stage.id, label, minutes, status: "ran" };
    };

  const selectedSet =
    options.stages && options.stages.length > 0
      ? new Set(options.stages)
      : null;
  const activeStages = selectedSet
    ? stages.filter((stage) => selectedSet.has(stage.id))
    : stages;

  for (const batch of buildExecutionBatches(activeStages)) {
    const toRun = [];
    for (const stage of batch.stages) {
      const label = labelFor(stage);
      const explicitlySelected = selectedSet?.has(stage.id) ?? false;
      if (stage.verifyOnly && !options.verify && !explicitlySelected) {
        log(`Skipping ${label} (verify-only; pass --verify or --stage ${stage.id} to run)`);
        timings.push({
          id: stage.id,
          label,
          minutes: 0,
          status: "skipped-verify",
        });
        continue;
      }
      const decision = evaluateStage({
        stage,
        root,
        stampDir,
        context,
        all: options.all,
        cache,
        globCache,
      });
      if (decision.skip) {
        log(`Skipping ${label} (${decision.reason})`);
        timings.push({
          id: stage.id,
          label,
          minutes: 0,
          status: "skipped-stamp",
          stampFile: decision.displayStamp,
        });
        continue;
      }
      toRun.push({ stage, decision });
    }

    if (toRun.length === 0) continue;

    if (toRun.length > 1 && options.parallel) {
      const names = toRun.map(({ stage }) => labelFor(stage)).join(" + ");
      log(`Running side by side: ${names}`);
      const groupStart = performance.now();
      const abortController = new AbortController();
      const settled = await Promise.allSettled(
        toRun.map(({ stage, decision }) =>
          runOne(stage, {
            reason: decision.reason,
            stampFile: decision.stampFile,
            parallel: true,
            signal: abortController.signal,
          }).catch((error) => {
            abortController.abort(error);
            throw error;
          })
        )
      );
      const groupWallMinutes = (performance.now() - groupStart) / 60000;
      let firstError = null;
      let stageSumMinutes = 0;
      for (const outcome of settled) {
        if (outcome.status === "fulfilled") {
          const entry = {
            ...outcome.value,
            parallelGroup: batch.parallelGroup,
          };
          timings.push(entry);
          stageSumMinutes += entry.minutes;
        } else if (!firstError) {
          firstError = outcome.reason;
        }
      }
      if (firstError) throw firstError;
      parallelSavings.push({
        group: batch.parallelGroup,
        stages: toRun.map(({ stage }) => labelFor(stage)),
        wallMinutes: groupWallMinutes,
        stageSumMinutes,
        savedMinutes: Math.max(0, stageSumMinutes - groupWallMinutes),
      });
    } else {
      for (const { stage, decision } of toRun) {
        const entry = await runOne(stage, {
          reason: decision.reason,
          stampFile: decision.stampFile,
          parallel: false,
        });
        timings.push(entry);
      }
    }
  }

  const totalMinutes = (performance.now() - totalStart) / 60000;
  return { timings, parallelSavings, totalMinutes };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function nodeFreePath(toolchainBin, currentPath) {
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

let cachedLinuxJailMode;

function detectLinuxJailMode() {
  if (cachedLinuxJailMode !== undefined) return cachedLinuxJailMode;
  if (spawnSync("unshare", ["-rn", "true"], { stdio: "ignore" }).status === 0) {
    cachedLinuxJailMode = "unshare";
  } else if (
    spawnSync("sudo", ["-n", "true"], { stdio: "ignore" }).status === 0
  ) {
    cachedLinuxJailMode = "sudo-unshare";
  } else {
    cachedLinuxJailMode = "unshare";
  }
  return cachedLinuxJailMode;
}

export function buildLoopbackJailCommand(command, args, env, mode) {
  if (mode === "sudo-unshare") {
    const envArgs = [];
    for (const [key, value] of Object.entries(env ?? {})) {
      if (value !== undefined) envArgs.push(`${key}=${value}`);
    }
    return [
      "sudo",
      [
        "unshare",
        "--net",
        "bash",
        "-euc",
        'ip link set lo up; exec setpriv --reuid="$SUDO_UID" --regid="$SUDO_GID" --init-groups -- "$@"',
        "--",
        "env",
        "-i",
        ...envArgs,
        command,
        ...args,
      ],
    ];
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

function inLoopbackJail(command, args, env) {
  if (process.platform !== "linux" || hasOnlyLoopbackLinux()) {
    return [command, args];
  }
  return buildLoopbackJailCommand(command, args, env, detectLinuxJailMode());
}

function pipePrefixed(stream, target, prefix) {
  let pending = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    pending += chunk;
    let newline = pending.indexOf("\n");
    while (newline >= 0) {
      target.write(`${prefix}${pending.slice(0, newline + 1)}`);
      pending = pending.slice(newline + 1);
      newline = pending.indexOf("\n");
    }
  });
  stream.on("end", () => {
    if (pending.length > 0) target.write(`${prefix}${pending}\n`);
  });
}

const activeTerminators = new Set();
let signalHandlersInstalled = false;

function installSignalHandlers() {
  if (signalHandlersInstalled) return;
  signalHandlersInstalled = true;
  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.once(sig, () => {
      for (const terminate of activeTerminators) terminate();
      process.exit(sig === "SIGINT" ? 130 : 143);
    });
  }
}

function spawnCommand(label, command, args, { cwd, env, parallel, signal }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error(`${label} aborted because a sibling stage failed.`));
      return;
    }
    const useProcessGroup = parallel && process.platform !== "win32";
    const child = spawn(command, args, {
      cwd,
      env,
      detached: useProcessGroup,
      stdio: parallel ? ["ignore", "pipe", "pipe"] : "inherit",
    });
    const terminate = () => {
      if (useProcessGroup && child.pid) {
        try {
          process.kill(-child.pid, "SIGTERM");
          return;
        } catch {
          // Process group already exited.
        }
      }
      if (!child.killed) child.kill("SIGTERM");
    };
    if (useProcessGroup) {
      installSignalHandlers();
      activeTerminators.add(terminate);
    }
    const cleanup = () => {
      signal?.removeEventListener("abort", terminate);
      activeTerminators.delete(terminate);
    };
    signal?.addEventListener("abort", terminate, { once: true });
    if (parallel) {
      const prefix = `[${label}] `;
      pipePrefixed(child.stdout, process.stdout, prefix);
      pipePrefixed(child.stderr, process.stderr, prefix);
    }
    child.on("error", (error) => {
      cleanup();
      reject(new Error(`${label} failed to start: ${error.message}`));
    });
    child.on("close", (code, signalName) => {
      cleanup();
      if (code === 0 && !signal?.aborted) resolve();
      else if (signal?.aborted) {
        reject(new Error(`${label} aborted because a sibling stage failed.`));
      } else {
        reject(
          new Error(
            `${label} failed (${signalName ? `signal ${signalName}` : `exit ${code}`}).`
          )
        );
      }
    });
  });
}

function spawnPureRun(label, { cwd, env, signal }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error(`${label} aborted because a sibling stage failed.`));
      return;
    }
    const child = spawn("bash", ["suite/pure.sh"], {
      cwd,
      env,
      stdio: "inherit",
    });
    const terminate = () => {
      if (!child.killed) child.kill("SIGTERM");
    };
    const cleanup = () => {
      signal?.removeEventListener("abort", terminate);
    };
    signal?.addEventListener("abort", terminate, { once: true });
    child.on("error", (error) => {
      cleanup();
      reject(new Error(`${label} failed to start: ${error.message}`));
    });
    child.on("close", (code, signalName) => {
      cleanup();
      if (code === 0 && !signal?.aborted) resolve();
      else if (signal?.aborted) {
        reject(new Error(`${label} aborted because a sibling stage failed.`));
      } else {
        reject(
          new Error(
            `${label} failed (${signalName ? `signal ${signalName}` : `exit ${code}`}).`
          )
        );
      }
    });
  });
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseFollowArgs(argv);
  } catch (error) {
    fail(error.message);
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (options.list) {
    for (const stage of STAGES) {
      const tags = [
        stage.verifyOnly ? "verify-only" : "default",
        stage.parallelGroup ? `parallel:${stage.parallelGroup}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      console.log(`${stage.id.padEnd(20)} ${stage.label} (${tags})`);
    }
    return;
  }

  const cargo = { RUSTUP_TOOLCHAIN: RUST_TOOLCHAIN };
  for (const name of CARGO_ENV_VARS) {
    if (process.env[name]) cargo[name] = process.env[name];
  }
  const callerTestWorkers = process.env.APICITY_TEST_WORKERS;
  const callerVitestWorkers =
    options.vitestWorkers ??
    (process.env.APICITY_VITEST_WORKERS
      ? parsePositiveInt(
          process.env.APICITY_VITEST_WORKERS,
          "APICITY_VITEST_WORKERS"
        )
      : undefined);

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
  // Share panic=unwind dependencies across Release build, oracle tests, and
  // pure.sh (matching CI's rust-pure job); wasm.mjs strips these overrides so
  // committed WebAssembly modules always use the workspace's release settings.
  const hostCargoEnv = {
    ...cargoEnv,
    CARGO_PROFILE_RELEASE_LTO: cargoEnv.CARGO_PROFILE_RELEASE_LTO ?? "false",
    CARGO_PROFILE_RELEASE_CODEGEN_UNITS:
      cargoEnv.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ?? "16",
    CARGO_PROFILE_RELEASE_PANIC:
      cargoEnv.CARGO_PROFILE_RELEASE_PANIC ?? "unwind",
  };

  if (process.versions.node !== NODE_VERSION) {
    fail(`Use Node ${NODE_VERSION} for rust:follow.`);
  }
  // Asking rustup for the targets first can silently install a missing toolchain.
  const compiler = spawnSync(
    "rustup",
    ["run", RUST_TOOLCHAIN, "cargo", "--version"],
    { env: cargoEnv }
  );
  if (compiler.status !== 0) {
    fail(
      `Install Rust ${RUST_TOOLCHAIN} with rustup before running rust:follow.`
    );
  }
  const targets = spawnSync(
    "rustup",
    ["target", "list", "--installed", "--toolchain", RUST_TOOLCHAIN],
    { encoding: "utf8", env: cargoEnv }
  );
  if (targets.status !== 0 || !targets.stdout.split(/\s+/).includes(WASM_TARGET)) {
    fail(
      `Run rustup target add ${WASM_TARGET} --toolchain ${RUST_TOOLCHAIN} before running rust:follow.`
    );
  }

  const whichCargo = spawnSync(
    "rustup",
    ["which", "--toolchain", RUST_TOOLCHAIN, "cargo"],
    { encoding: "utf8", env: cargoEnv }
  );
  if (whichCargo.status !== 0 || !whichCargo.stdout.trim()) {
    fail(`Could not locate toolchain cargo for Rust ${RUST_TOOLCHAIN}.`);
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

  const pureEnv = {
    ...hostCargoEnv,
    PATH: nodeFreePath(toolchainBin, process.env.PATH),
  };
  delete pureEnv.APICITY_ORACLE;
  delete pureEnv.RUSTUP_TOOLCHAIN;

  const rust = path.resolve(import.meta.dirname, "..");
  const root = path.dirname(rust);
  const codegen = path.join(rust, "target/release/apicity-codegen");
  const apicityTest = path.join(rust, "target/release/apicity-test");

  const resolvedCargoHome =
    cargo.CARGO_HOME ?? path.join(os.homedir(), ".cargo");
  const resolvedRustupHome =
    cargo.RUSTUP_HOME ?? path.join(os.homedir(), ".rustup");

  const context = {
    node: process.versions.node,
    toolchain: RUST_TOOLCHAIN,
    wasmTarget: WASM_TARGET,
    envByProfile: {
      node: {},
      "host-cargo": {
        CARGO_HOME: resolvedCargoHome,
        RUSTUP_HOME: resolvedRustupHome,
        CARGO_PROFILE_RELEASE_LTO: hostToolchainEnv.CARGO_PROFILE_RELEASE_LTO,
        CARGO_PROFILE_RELEASE_CODEGEN_UNITS:
          hostToolchainEnv.CARGO_PROFILE_RELEASE_CODEGEN_UNITS,
        CARGO_PROFILE_RELEASE_PANIC:
          hostToolchainEnv.CARGO_PROFILE_RELEASE_PANIC,
      },
      "wasm-cargo": {
        CARGO_HOME: resolvedCargoHome,
        RUSTUP_HOME: resolvedRustupHome,
      },
      pure: {
        CARGO_HOME: resolvedCargoHome,
        RUSTUP_HOME: resolvedRustupHome,
        CARGO_PROFILE_RELEASE_LTO: pureEnv.CARGO_PROFILE_RELEASE_LTO,
        CARGO_PROFILE_RELEASE_CODEGEN_UNITS:
          pureEnv.CARGO_PROFILE_RELEASE_CODEGEN_UNITS,
        CARGO_PROFILE_RELEASE_PANIC: pureEnv.CARGO_PROFILE_RELEASE_PANIC,
      },
    },
  };

  const readCliVersion = () =>
    JSON.parse(
      fs.readFileSync(path.join(root, "packages/cli/package.json"), "utf8")
    ).version;

  const labelFor = (stage) =>
    stage.id === "workspace-version"
      ? `${stage.label} ${readCliVersion()}`
      : stage.label;

  const parallelWorkers = computeParallelTestWorkers({
    callerTestWorkers,
    cargoBuildJobs: cargo.CARGO_BUILD_JOBS,
  });
  const soloVitestWorkers = computeVitestWorkers({
    callerVitestWorkers,
    parallel: false,
  });
  const parallelVitestWorkers = computeVitestWorkers({
    callerVitestWorkers,
    parallel: true,
    oracleWorkers: parallelWorkers,
    cargoBuildJobs: cargo.CARGO_BUILD_JOBS,
  });

  const runStage = async (stage, { parallel, label, signal }) => {
    switch (stage.id) {
      case "ts-build":
        // Build just the oracle, without rewriting the TypeScript generators' output.
        return spawnCommand(
          label,
          "pnpm",
          ["-r", "--filter", "./packages/**", "run", "build"],
          { cwd: root, env: process.env, parallel, signal }
        );
      case "migrate":
        return spawnCommand(
          label,
          process.execPath,
          [
            "migrate/all.mjs",
            "--traces",
            ...(soloVitestWorkers
              ? ["--max-workers", soloVitestWorkers]
              : []),
          ],
          { cwd: rust, env: process.env, parallel, signal }
        );
      case "workspace-version": {
        const version = readCliVersion();
        const manifest = path.join(rust, "Cargo.toml");
        const text = fs.readFileSync(manifest, "utf8");
        const field = /^(\[workspace\.package\]\r?\nversion = )"[^"]+"/m;
        if (!field.test(text)) {
          throw new Error("Could not find the Rust workspace version.");
        }
        const updated = text.replace(field, `$1"${version}"`);
        if (updated !== text) fs.writeFileSync(manifest, updated);
        return spawnCommand(
          label,
          toolchainCargo,
          ["update", "--workspace"],
          { cwd: rust, env: hostToolchainEnv, parallel, signal }
        );
      }
      case "cargo-fetch":
        return spawnCommand(label, toolchainCargo, ["fetch", "--locked"], {
          cwd: rust,
          env: hostToolchainEnv,
          parallel,
          signal,
        });
      case "release-build":
        return spawnCommand(
          label,
          toolchainCargo,
          ["build", "--release", "--workspace", "--locked", "--offline"],
          { cwd: rust, env: hostToolchainEnv, parallel, signal }
        );
      case "wasm-build":
        return spawnCommand(label, process.execPath, ["migrate/wasm.mjs"], {
          cwd: rust,
          env: toolchainCargoEnv,
          parallel,
          signal,
        });
      case "bindings":
        return spawnCommand(label, codegen, [], {
          cwd: rust,
          env: process.env,
          parallel,
          signal,
        });
      case "capture": {
        const vitestWorkers = parallel
          ? parallelVitestWorkers
          : soloVitestWorkers;
        const [cmd, args] = inLoopbackJail(
          "node",
          [
            "rust/suite/capture.mjs",
            ...(vitestWorkers ? ["--max-workers", vitestWorkers] : []),
          ],
          process.env
        );
        return spawnCommand(label, cmd, args, {
          cwd: root,
          env: process.env,
          parallel,
          signal,
        });
      }
      case "oracle-answers": {
        const env = { ...hostToolchainEnv, APICITY_ORACLE: "write" };
        if (parallel) env.APICITY_TEST_WORKERS = parallelWorkers;
        else if (callerTestWorkers) env.APICITY_TEST_WORKERS = callerTestWorkers;
        const [cmd, args] = inLoopbackJail(
          toolchainCargo,
          [
            "test",
            "--release",
            "--locked",
            "--offline",
            "-p",
            "apicity-cli",
            "-p",
            "apicity-paygate",
            ...(parallel ? ["--", "--test-threads", parallelWorkers] : []),
          ],
          env
        );
        return spawnCommand(label, cmd, args, {
          cwd: rust,
          env,
          parallel,
          signal,
        });
      }
      case "ledger":
        return spawnCommand(label, apicityTest, ["ledger", "--write"], {
          cwd: rust,
          env: process.env,
          parallel,
          signal,
        });
      case "spec-check":
        // HEAD still contains yesterday's spec. Check this run for
        // reproducibility without staging files or making a temporary commit.
        // CI checks against HEAD.
        return spawnCommand(
          label,
          process.execPath,
          ["migrate/all.mjs", "--check", "--against-worktree"],
          { cwd: rust, env: process.env, parallel, signal }
        );
      case "bindings-check":
        return spawnCommand(label, codegen, ["--check"], {
          cwd: rust,
          env: process.env,
          parallel,
          signal,
        });
      case "capture-check": {
        const vitestWorkers = parallel
          ? parallelVitestWorkers
          : soloVitestWorkers;
        const [cmd, args] = inLoopbackJail(
          "node",
          [
            "rust/suite/capture.mjs",
            "--check",
            ...(vitestWorkers ? ["--max-workers", vitestWorkers] : []),
          ],
          process.env
        );
        return spawnCommand(label, cmd, args, {
          cwd: root,
          env: process.env,
          parallel,
          signal,
        });
      }
      case "oracle-check": {
        const env = { ...hostToolchainEnv, APICITY_ORACLE: "node" };
        if (parallel) env.APICITY_TEST_WORKERS = parallelWorkers;
        else if (callerTestWorkers) env.APICITY_TEST_WORKERS = callerTestWorkers;
        const [cmd, args] = inLoopbackJail(
          toolchainCargo,
          [
            "test",
            "--release",
            "--locked",
            "--offline",
            "-p",
            "apicity-cli",
            "-p",
            "apicity-paygate",
            ...(parallel ? ["--", "--test-threads", parallelWorkers] : []),
          ],
          env
        );
        return spawnCommand(label, cmd, args, {
          cwd: rust,
          env,
          parallel,
          signal,
        });
      }
      case "ledger-check":
        return spawnCommand(label, apicityTest, ["ledger", "--check"], {
          cwd: rust,
          env: process.env,
          parallel,
          signal,
        });
      case "pure-run":
        return spawnPureRun(label, {
          cwd: rust,
          env: pureEnv,
          signal,
        });
      default:
        throw new Error(`Unknown follow stage: ${stage.id}`);
    }
  };

  const parsedCargoBuildJobs = Number.parseInt(
    String(cargo.CARGO_BUILD_JOBS ?? ""),
    10
  );
  const cargoBuildJobsDisplay =
    Number.isInteger(parsedCargoBuildJobs) && parsedCargoBuildJobs > 0
      ? String(parsedCargoBuildJobs)
      : "default";
  console.log(
    `rust:follow settings: CARGO_BUILD_JOBS=${cargoBuildJobsDisplay}, vitestWorkers=${soloVitestWorkers ?? "default"} (side-by-side: vitest=${parallelVitestWorkers ?? "default"}, oracle=${parallelWorkers})`
  );

  let result;
  try {
    result = await executePlan({
      stages: STAGES,
      root,
      stampDir: path.join(root, STAMP_DIR_RELATIVE),
      context,
      options,
      runStage,
      labelFor,
    });
  } catch (error) {
    fail(error.message);
  }

  console.log("\nrust:follow stage minutes:");
  for (const entry of result.timings) {
    const suffix =
      entry.status === "skipped-stamp"
        ? " (skipped: unchanged)"
        : entry.status === "skipped-verify"
          ? " (skipped: --verify not set)"
          : entry.parallelGroup
            ? ` (side by side: ${entry.parallelGroup})`
            : "";
    console.log(`  ${entry.label}: ${entry.minutes.toFixed(2)} minutes${suffix}`);
  }
  const savedTotal = result.parallelSavings.reduce(
    (sum, item) => sum + item.savedMinutes,
    0
  );
  if (savedTotal > 0) {
    const stageSum = result.timings.reduce((sum, item) => sum + item.minutes, 0);
    console.log(
      `  Total: ${result.totalMinutes.toFixed(2)} minutes (wall clock; stage sum ${stageSum.toFixed(2)} minutes, saved ${savedTotal.toFixed(2)} minutes side by side)`
    );
  } else {
    console.log(`  Total: ${result.totalMinutes.toFixed(2)} minutes`);
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main(process.argv.slice(2));
}

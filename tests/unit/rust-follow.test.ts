import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildExecutionBatches,
  buildLoopbackJailCommand,
  CARGO_ENV_VARS,
  computeParallelTestWorkers,
  computeVitestWorkers,
  executePlan,
  NODE_VERSION,
  parseFollowArgs,
  readStamp,
  resolveStageFiles,
  RUST_TOOLCHAIN,
  STAMP_DIR_RELATIVE,
  STAMP_SCHEMA_VERSION,
  STAGES,
  stampPathFor,
  WASM_TARGET,
} from "../../rust/migrate/follow.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

interface StageSpec {
  readonly id: string;
  readonly label: string;
  readonly cargo: boolean;
  readonly verifyOnly: boolean;
  readonly parallelGroup: string | null;
  readonly envProfile: string;
  readonly reads: {
    readonly globs: readonly string[];
    readonly exclude: readonly string[];
    readonly node: boolean;
    readonly toolchain: boolean;
    readonly wasmTarget: boolean;
    readonly env: readonly string[];
  };
  readonly writes: {
    readonly globs: readonly string[];
    readonly exclude: readonly string[];
    readonly required: readonly string[];
  };
}

const stages = STAGES as readonly StageSpec[];

function stageById(id: string): StageSpec {
  const found = stages.find((stage) => stage.id === id);
  expect(found, `missing stage ${id}`).toBeDefined();
  return found!;
}

/** Parse workspace dependency edges between crates under `rust/crates/*`. */
function parseWorkspaceCrateDeps(): Map<string, Set<string>> {
  const cratesDir = path.join(repoRoot, "rust/crates");
  const crateNames = new Set(
    readdirSync(cratesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  );
  const graph = new Map<string, Set<string>>();
  for (const name of crateNames) {
    const manifest = readFileSync(
      path.join(cratesDir, name, "Cargo.toml"),
      "utf8"
    );
    const deps = new Set<string>();
    let inDeps = false;
    for (const rawLine of manifest.split("\n")) {
      const line = rawLine.replace(/#.*$/, "").trim();
      if (!line) continue;
      if (line.startsWith("[")) {
        inDeps =
          line === "[dependencies]" ||
          line === "[dev-dependencies]" ||
          line === "[build-dependencies]" ||
          /^\[\s*target\.[^\]]+\.(?:dev-|build-)?dependencies\s*\]$/.test(line);
        continue;
      }
      if (!inDeps) continue;
      const match = /^([a-zA-Z0-9_-]+)\s*=/.exec(line);
      if (match && crateNames.has(match[1])) {
        deps.add(match[1]);
      }
    }
    graph.set(name, deps);
  }
  return graph;
}

function transitiveClosure(
  graph: Map<string, Set<string>>,
  roots: readonly string[]
): Set<string> {
  const visited = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const dep of graph.get(current) ?? []) {
      if (!visited.has(dep)) queue.push(dep);
    }
  }
  return visited;
}

function writeFixtureFile(root: string, relPath: string, content: string) {
  const full = path.join(root, relPath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, "utf8");
}

function createFixtureStages(): StageSpec[] {
  return [
    {
      id: "build",
      label: "Fixture build",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: ["src/**"],
        exclude: [],
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["dist/**"],
        exclude: [],
        required: ["dist/app.js"],
      },
    },
    {
      id: "pair-a",
      label: "Fixture pair A",
      cargo: false,
      verifyOnly: false,
      parallelGroup: "pair",
      envProfile: "node",
      reads: {
        globs: ["dist/**", "tests/**"],
        exclude: [],
        node: true,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["out/a.txt"],
        exclude: [],
        required: ["out/a.txt"],
      },
    },
    {
      id: "pair-b",
      label: "Fixture pair B",
      cargo: true,
      verifyOnly: false,
      parallelGroup: "pair",
      envProfile: "host-cargo",
      reads: {
        globs: ["dist/**", "crates/**"],
        exclude: [],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: ["CARGO_PROFILE_RELEASE_LTO"],
      },
      writes: {
        globs: ["out/b.txt"],
        exclude: [],
        required: ["out/b.txt"],
      },
    },
    {
      id: "verify-a",
      label: "Fixture verify A",
      cargo: false,
      verifyOnly: true,
      parallelGroup: "verify",
      envProfile: "node",
      reads: {
        globs: ["out/a.txt"],
        exclude: [],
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
      id: "verify-b",
      label: "Fixture verify B",
      cargo: true,
      verifyOnly: true,
      parallelGroup: "verify",
      envProfile: "host-cargo",
      reads: {
        globs: ["out/b.txt"],
        exclude: [],
        node: false,
        toolchain: true,
        wasmTarget: false,
        env: ["CARGO_PROFILE_RELEASE_LTO"],
      },
      writes: {
        globs: [],
        exclude: [],
        required: [],
      },
    },
    {
      id: "summary",
      label: "Fixture summary",
      cargo: false,
      verifyOnly: false,
      parallelGroup: null,
      envProfile: "node",
      reads: {
        globs: ["out/a.txt", "out/b.txt"],
        exclude: [],
        node: false,
        toolchain: false,
        wasmTarget: false,
        env: [],
      },
      writes: {
        globs: ["out/summary.txt"],
        exclude: [],
        required: ["out/summary.txt"],
      },
    },
  ];
}

describe("rust:follow stage definitions and soundness pins", () => {
  it("pins toolchain versions, stamp directory under ignored rust/target, and exact stage order", () => {
    expect(NODE_VERSION).toBe("22.17.1");
    expect(RUST_TOOLCHAIN).toBe("1.100.1");
    expect(WASM_TARGET).toBe("wasm32-unknown-unknown");
    expect(STAMP_SCHEMA_VERSION).toBe(1);
    expect(STAMP_DIR_RELATIVE).toBe("rust/target/follow-stamps");
    expect(CARGO_ENV_VARS).toEqual([
      "CARGO_BUILD_JOBS",
      "CARGO_HOME",
      "RUSTUP_HOME",
      "CARGO_PROFILE_RELEASE_LTO",
      "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
      "CARGO_PROFILE_RELEASE_PANIC",
    ]);

    const gitignore = readFileSync(path.join(repoRoot, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\/rust\/target\/$/m);
    const ignored = execFileSync(
      "git",
      [
        "-c",
        "safe.directory=*",
        "check-ignore",
        "--no-index",
        `${STAMP_DIR_RELATIVE}/ts-build.json`,
      ],
      { cwd: repoRoot, encoding: "utf8" }
    ).trim();
    expect(ignored).toBe(`${STAMP_DIR_RELATIVE}/ts-build.json`);

    expect(stages.map((stage) => stage.id)).toEqual([
      "ts-build",
      "migrate",
      "workspace-version",
      "cargo-fetch",
      "release-build",
      "wasm-build",
      "bindings",
      "capture",
      "oracle-answers",
      "ledger",
      "spec-check",
      "bindings-check",
      "capture-check",
      "oracle-check",
      "ledger-check",
      "pure-run",
    ]);
  });

  it("gates only Spec check, Capture check, and Oracle check behind --verify and keeps cheap checks plus Node-free run on", () => {
    const verifyOnlyIds = stages
      .filter((stage) => stage.verifyOnly)
      .map((stage) => stage.id);
    expect(verifyOnlyIds).toEqual([
      "spec-check",
      "capture-check",
      "oracle-check",
    ]);

    for (const id of ["bindings-check", "ledger-check", "pure-run"]) {
      expect(stageById(id).verifyOnly, id).toBe(false);
    }
  });

  it("pins every stage's declared inputs, exclusions, runtime metadata, and outputs", () => {
    const pinned = Object.fromEntries(
      stages.map((stage) => [
        stage.id,
        {
          cargo: stage.cargo,
          verifyOnly: stage.verifyOnly,
          parallelGroup: stage.parallelGroup,
          envProfile: stage.envProfile,
          reads: stage.reads,
          writes: stage.writes,
        },
      ])
    );

    expect(pinned).toEqual({
      "ts-build": {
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
      migrate: {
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
          exclude: [
            "rust/spec/raw/**",
            "rust/spec/suite/**",
            "rust/spec/oracle/**",
          ],
          required: [
            "rust/spec/catalog.json",
            "rust/spec/unicode.json",
            "rust/spec/traces/summary.json",
          ],
        },
      },
      "workspace-version": {
        cargo: true,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "host-cargo",
        reads: {
          globs: [
            "packages/cli/package.json",
            "rust/Cargo.toml",
            "rust/Cargo.lock",
            "rust/crates/*/Cargo.toml",
            "rust/bindings/rust/apicity/Cargo.toml",
          ],
          exclude: [],
          node: false,
          toolchain: true,
          wasmTarget: false,
          env: ["CARGO_HOME", "RUSTUP_HOME"],
        },
        writes: {
          globs: ["rust/Cargo.toml", "rust/Cargo.lock"],
          exclude: [],
          required: ["rust/Cargo.toml", "rust/Cargo.lock"],
        },
      },
      "cargo-fetch": {
        cargo: true,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "host-cargo",
        reads: {
          globs: [
            "rust/Cargo.toml",
            "rust/Cargo.lock",
            "rust/crates/*/Cargo.toml",
            "rust/bindings/rust/apicity/Cargo.toml",
          ],
          exclude: [],
          node: false,
          toolchain: true,
          wasmTarget: false,
          env: ["CARGO_HOME", "RUSTUP_HOME"],
        },
        writes: {
          globs: [],
          exclude: [],
          required: [],
        },
      },
      "release-build": {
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
          env: [
            "CARGO_HOME",
            "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
            "CARGO_PROFILE_RELEASE_LTO",
            "CARGO_PROFILE_RELEASE_PANIC",
            "RUSTUP_HOME",
          ],
        },
        writes: {
          globs: [
            "rust/target/release/apicity",
            "rust/target/release/apicity-paygate",
            "rust/target/release/apicity-codegen",
            "rust/target/release/apicity-test",
          ],
          exclude: [],
          required: [
            "rust/target/release/apicity",
            "rust/target/release/apicity-paygate",
            "rust/target/release/apicity-codegen",
            "rust/target/release/apicity-test",
          ],
        },
      },
      "wasm-build": {
        cargo: true,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "wasm-cargo",
        reads: {
          globs: [
            "rust/migrate/wasm.mjs",
            "rust/Cargo.toml",
            "rust/Cargo.lock",
            "rust/crates/apicity-abi/**",
            "rust/crates/apicity-script/**",
            "rust/crates/apicity-check/**",
            "rust/crates/apicity-core/**",
            "rust/crates/apicity-cost/**",
            "rust/crates/apicity-har/**",
            "rust/crates/apicity-wasm/**",
            "rust/crates/apicity-cost-wasm/**",
            "rust/crates/apicity-har-wasm/**",
            "rust/spec/unicode.json",
            "rust/spec/cost/**",
          ],
          exclude: ["rust/spec/cost/vectors/**"],
          node: true,
          toolchain: true,
          wasmTarget: true,
          env: ["CARGO_HOME", "RUSTUP_HOME"],
        },
        writes: {
          globs: [
            "rust/target/wasm32-unknown-unknown/release/apicity_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_cost_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_har_wasm.wasm",
          ],
          exclude: [],
          required: [
            "rust/target/wasm32-unknown-unknown/release/apicity_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_cost_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_har_wasm.wasm",
          ],
        },
      },
      bindings: {
        cargo: false,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "node",
        reads: {
          globs: [
            "rust/target/release/apicity-codegen",
            "rust/target/wasm32-unknown-unknown/release/apicity_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_cost_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_har_wasm.wasm",
            "rust/spec/providers/**",
            "rust/spec/schemas/**",
            "rust/spec/schema-types/**",
            "rust/spec/surface/**",
            "rust/spec/answers/**",
          ],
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
      capture: {
        cargo: false,
        verifyOnly: false,
        parallelGroup: "capture-and-oracle",
        envProfile: "node",
        reads: {
          globs: [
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
          ],
          exclude: [
            "**/node_modules/**",
            "tests/workflow-state.json",
            "tests/fixtures/harness-generated/*.html",
          ],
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
      "oracle-answers": {
        cargo: true,
        verifyOnly: false,
        parallelGroup: "capture-and-oracle",
        envProfile: "host-cargo",
        reads: {
          globs: [
            "package.json",
            "pnpm-lock.yaml",
            "packages/**/dist/**",
            "packages/**/package.json",
            "packages/cli/skills/**",
            "skills/apicity/SKILL.md",
            "rust/Cargo.toml",
            "rust/Cargo.lock",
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
          ],
          exclude: ["rust/spec/cost/vectors/**", "**/node_modules/**"],
          node: true,
          toolchain: true,
          wasmTarget: false,
          env: [
            "CARGO_HOME",
            "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
            "CARGO_PROFILE_RELEASE_LTO",
            "CARGO_PROFILE_RELEASE_PANIC",
            "RUSTUP_HOME",
          ],
        },
        writes: {
          globs: ["rust/spec/oracle/**"],
          exclude: [],
          required: ["rust/spec/oracle/program.jsonl.gz"],
        },
      },
      ledger: {
        cargo: false,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "node",
        reads: {
          globs: [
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
          ],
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
      "spec-check": {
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
      "bindings-check": {
        cargo: false,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "node",
        reads: {
          globs: [
            "rust/target/release/apicity-codegen",
            "rust/target/wasm32-unknown-unknown/release/apicity_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_cost_wasm.wasm",
            "rust/target/wasm32-unknown-unknown/release/apicity_har_wasm.wasm",
            "rust/spec/providers/**",
            "rust/spec/schemas/**",
            "rust/spec/schema-types/**",
            "rust/spec/surface/**",
            "rust/spec/answers/**",
            "rust/bindings/**",
          ],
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
      "capture-check": {
        cargo: false,
        verifyOnly: true,
        parallelGroup: "verify-checks",
        envProfile: "node",
        reads: {
          globs: [...stageById("capture").reads.globs, "rust/spec/suite/**"],
          exclude: [...stageById("capture").reads.exclude],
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
      "oracle-check": {
        cargo: true,
        verifyOnly: true,
        parallelGroup: "verify-checks",
        envProfile: "host-cargo",
        reads: {
          globs: [
            ...stageById("oracle-answers").reads.globs,
            "rust/spec/oracle/**",
          ],
          exclude: [...stageById("oracle-answers").reads.exclude],
          node: true,
          toolchain: true,
          wasmTarget: false,
          env: [
            "CARGO_HOME",
            "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
            "CARGO_PROFILE_RELEASE_LTO",
            "CARGO_PROFILE_RELEASE_PANIC",
            "RUSTUP_HOME",
          ],
        },
        writes: {
          globs: [],
          exclude: [],
          required: [],
        },
      },
      "ledger-check": {
        cargo: false,
        verifyOnly: false,
        parallelGroup: null,
        envProfile: "node",
        reads: {
          globs: [...stageById("ledger").reads.globs, "rust/suite/ledger.tsv"],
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
      "pure-run": {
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
          env: [
            "CARGO_HOME",
            "CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
            "CARGO_PROFILE_RELEASE_LTO",
            "CARGO_PROFILE_RELEASE_PANIC",
            "RUSTUP_HOME",
          ],
        },
        writes: {
          globs: [],
          exclude: [],
          required: [],
        },
      },
    });
  });

  it("matches Cargo.toml transitive dependencies for wasm-build and oracle stages", () => {
    const graph = parseWorkspaceCrateDeps();

    // WebAssembly crates (normal dependencies only; dev-deps are not compiled by wasm.mjs).
    const wasmCrates = transitiveClosure(graph, [
      "apicity-wasm",
      "apicity-cost-wasm",
      "apicity-har-wasm",
    ]);
    // apicity-vectors is dev-only in apicity-cost-wasm / apicity-cost / apicity-har.
    wasmCrates.delete("apicity-vectors");

    const wasmGlobs = new Set(stageById("wasm-build").reads.globs);
    for (const crate of wasmCrates) {
      expect(
        wasmGlobs.has(`rust/crates/${crate}/**`),
        `wasm-build missing crate ${crate}`
      ).toBe(true);
    }

    const oracleCrates = transitiveClosure(graph, [
      "apicity-cli",
      "apicity-paygate",
    ]);
    oracleCrates.delete("apicity-vectors");

    for (const id of ["oracle-answers", "oracle-check"]) {
      const globs = new Set(stageById(id).reads.globs);
      for (const crate of oracleCrates) {
        expect(
          globs.has(`rust/crates/${crate}/**`),
          `${id} missing crate ${crate}`
        ).toBe(true);
      }
    }

    // No crate under rust/crates depends on generated rust/bindings/rust/apicity.
    for (const [crate, deps] of graph) {
      expect(deps.has("apicity"), `${crate} depends on bindings crate`).toBe(
        false
      );
    }

    // Every workspace binary under rust/crates/*/src/main.rs is tracked in release-build writes.
    const cratesDir = path.join(repoRoot, "rust/crates");
    const actualBins: string[] = [];
    for (const entry of readdirSync(cratesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const mainRs = path.join(cratesDir, entry.name, "src/main.rs");
      if (!existsSync(mainRs)) continue;
      const manifest = readFileSync(
        path.join(cratesDir, entry.name, "Cargo.toml"),
        "utf8"
      );
      const binMatch = /\[\[bin\]\][\s\S]*?name\s*=\s*"([^"]+)"/.exec(manifest);
      const binName = binMatch ? binMatch[1] : entry.name;
      actualBins.push(`rust/target/release/${binName}`);
    }
    expect([...stageById("release-build").writes.required].sort()).toEqual(
      actualBins.sort()
    );
  });

  it("keeps every parallel group to at most one Cargo stage with disjoint writes and reads", () => {
    const batches = buildExecutionBatches(stages) as {
      parallelGroup: string | null;
      stages: StageSpec[];
    }[];
    const parallelBatches = batches.filter((batch) => batch.stages.length > 1);
    expect(parallelBatches.map((batch) => batch.parallelGroup)).toEqual([
      "capture-and-oracle",
      "verify-checks",
    ]);

    for (const batch of parallelBatches) {
      const cargoCount = batch.stages.filter((stage) => stage.cargo).length;
      expect(cargoCount, batch.parallelGroup ?? "").toBeLessThanOrEqual(1);

      // Verify no stage in a parallel batch writes any file another stage in
      // the same batch reads or writes.
      for (const writer of batch.stages) {
        const writtenFiles = new Set(
          resolveStageFiles(repoRoot, writer.writes)
        );
        if (writtenFiles.size === 0) continue;
        for (const peer of batch.stages) {
          if (peer.id === writer.id) continue;
          const peerReads = resolveStageFiles(repoRoot, peer.reads);
          const peerWrites = resolveStageFiles(repoRoot, peer.writes);
          const readOverlap = peerReads.filter((file: string) =>
            writtenFiles.has(file)
          );
          const writeOverlap = peerWrites.filter((file: string) =>
            writtenFiles.has(file)
          );
          expect(
            readOverlap,
            `${writer.id} writes files read by ${peer.id}`
          ).toEqual([]);
          expect(
            writeOverlap,
            `${writer.id} writes files also written by ${peer.id}`
          ).toEqual([]);
        }
      }
    }
  });

  it("resolves non-empty repo inputs for every stage", () => {
    const globCache = new Map<string, string[]>();
    for (const stage of stages) {
      const files = resolveStageFiles(repoRoot, stage.reads, globCache);
      expect(files.length, `${stage.id} reads`).toBeGreaterThan(0);
    }
  });
});

describe("rust:follow CLI flags and parallel worker budget", () => {
  it("parses default, --all, --verify, --stage, --no-parallel, --vitest-workers, --list, leading --, and rejects unknown flags", () => {
    expect(parseFollowArgs([])).toEqual({
      all: false,
      verify: false,
      parallel: true,
      vitestWorkers: undefined,
      stages: undefined,
      list: false,
      help: false,
    });
    expect(
      parseFollowArgs([
        "--",
        "--all",
        "--verify",
        "--vitest-workers",
        "3",
        "--stage",
        "oracle-check,ledger",
        "--stage=oracle-check",
      ])
    ).toEqual({
      all: true,
      verify: true,
      parallel: true,
      vitestWorkers: "3",
      stages: ["oracle-check", "ledger"],
      list: false,
      help: false,
    });
    expect(parseFollowArgs(["--no-parallel", "--vitest-workers=4"])).toEqual({
      all: false,
      verify: false,
      parallel: false,
      vitestWorkers: "4",
      stages: undefined,
      list: false,
      help: false,
    });
    expect(parseFollowArgs(["--list"])).toEqual({
      all: false,
      verify: false,
      parallel: true,
      vitestWorkers: undefined,
      stages: undefined,
      list: true,
      help: false,
    });
    expect(parseFollowArgs(["--help"])).toEqual({
      all: false,
      verify: false,
      parallel: true,
      vitestWorkers: undefined,
      stages: undefined,
      list: false,
      help: true,
    });
    expect(() => parseFollowArgs(["--stage"])).toThrow(
      /requires at least one stage ID/
    );
    expect(() => parseFollowArgs(["--stage", "not-a-stage"])).toThrow(
      /Unknown stage: not-a-stage/
    );
    expect(() => parseFollowArgs(["--vitest-workers"])).toThrow(
      /requires a positive integer/
    );
    expect(() => parseFollowArgs(["--vitest-workers", "0"])).toThrow(
      /positive integer/
    );
    expect(() => parseFollowArgs(["--bogus"])).toThrow(/Unknown option/);
  });

  it("bounds side-by-side CLI and Vitest workers within core budgets and respects explicit overrides", () => {
    expect(
      computeParallelTestWorkers({
        cargoBuildJobs: "3",
        availableParallelism: 10,
      })
    ).toBe("3");
    expect(
      computeParallelTestWorkers({
        cargoBuildJobs: "8",
        availableParallelism: 10,
      })
    ).toBe("5");
    expect(
      computeParallelTestWorkers({
        cargoBuildJobs: undefined,
        availableParallelism: 10,
      })
    ).toBe("5");
    expect(
      computeParallelTestWorkers({
        callerTestWorkers: "2",
        cargoBuildJobs: "3",
        availableParallelism: 10,
      })
    ).toBe("2");

    expect(
      computeVitestWorkers({
        callerVitestWorkers: undefined,
        parallel: false,
        availableParallelism: 10,
      })
    ).toBeUndefined();
    expect(
      computeVitestWorkers({
        callerVitestWorkers: undefined,
        parallel: true,
        oracleWorkers: "3",
        cargoBuildJobs: "3",
        availableParallelism: 10,
      })
    ).toBe("3");
    expect(
      computeVitestWorkers({
        callerVitestWorkers: undefined,
        parallel: true,
        oracleWorkers: "5",
        cargoBuildJobs: undefined,
        availableParallelism: 10,
      })
    ).toBe("5");
    expect(
      computeVitestWorkers({
        callerVitestWorkers: undefined,
        parallel: true,
        oracleWorkers: "2",
        cargoBuildJobs: undefined,
        availableParallelism: 4,
      })
    ).toBe("2");
    expect(
      computeVitestWorkers({
        callerVitestWorkers: "3",
        parallel: false,
        availableParallelism: 10,
      })
    ).toBe("3");
    expect(
      computeVitestWorkers({
        callerVitestWorkers: "3",
        parallel: true,
        oracleWorkers: "3",
        availableParallelism: 10,
      })
    ).toBe("3");
    expect(() =>
      computeVitestWorkers({
        callerVitestWorkers: "0",
        parallel: false,
      })
    ).toThrow(/positive integer/);
  });
});

describe("rust:follow stamp evaluation, invalidation, and side-by-side execution", () => {
  it("skips unchanged stages naming their stamps, reruns on changed input/output/env, supports early cutoff, --all, --verify, and parallel groups", async ({
    onTestFinished,
  }) => {
    const root = mkdtempSync(path.join(tmpdir(), "rust-follow-fixture-"));
    onTestFinished(() => rmSync(root, { recursive: true, force: true }));

    writeFixtureFile(root, "src/index.ts", "export const v = 1;\n");
    writeFixtureFile(root, "tests/a.test.ts", "test-a-v1\n");
    writeFixtureFile(root, "crates/lib.rs", "crate-v1\n");

    const stampDir = path.join(root, "rust/target/follow-stamps");
    const fixtureStages = createFixtureStages();
    const baseContext = {
      node: "22.17.1",
      toolchain: "1.100.1",
      wasmTarget: "wasm32-unknown-unknown",
      envByProfile: {
        node: {},
        "host-cargo": { CARGO_PROFILE_RELEASE_LTO: "false" },
      },
    };

    let buildConstantOutput = false;
    const makeRunner = (
      ran: string[],
      { trackConcurrency = false, failOn = "" } = {}
    ) => {
      let active = 0;
      let maxConcurrent = 0;
      const parallelFlags: Record<string, boolean> = {};
      const runStage = async (
        stage: StageSpec,
        { parallel }: { parallel: boolean }
      ) => {
        ran.push(stage.id);
        parallelFlags[stage.id] = parallel;
        active += 1;
        if (active > maxConcurrent) maxConcurrent = active;
        if (trackConcurrency && stage.parallelGroup !== null) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        try {
          if (stage.id === failOn) {
            throw new Error(`boom in ${stage.id}`);
          }
          if (stage.id === "build") {
            const src = readFileSync(path.join(root, "src/index.ts"), "utf8");
            writeFixtureFile(
              root,
              "dist/app.js",
              buildConstantOutput ? "constant-dist\n" : `built:${src}`
            );
          } else if (stage.id === "pair-a") {
            const dist = readFileSync(path.join(root, "dist/app.js"), "utf8");
            const t = readFileSync(path.join(root, "tests/a.test.ts"), "utf8");
            writeFixtureFile(root, "out/a.txt", `${dist}|${t}`);
          } else if (stage.id === "pair-b") {
            const dist = readFileSync(path.join(root, "dist/app.js"), "utf8");
            const c = readFileSync(path.join(root, "crates/lib.rs"), "utf8");
            writeFixtureFile(root, "out/b.txt", `${dist}|${c}`);
          } else if (stage.id === "summary") {
            const a = readFileSync(path.join(root, "out/a.txt"), "utf8");
            const b = readFileSync(path.join(root, "out/b.txt"), "utf8");
            writeFixtureFile(root, "out/summary.txt", `${a}::${b}`);
          }
        } finally {
          active -= 1;
        }
      };
      return {
        runStage,
        getMaxConcurrent: () => maxConcurrent,
        parallelFlags,
      };
    };

    // 1. Fresh run (no stamps): runs all non-verify stages; runs pair-a and pair-b side by side.
    const ran1: string[] = [];
    const logs1: string[] = [];
    const runner1 = makeRunner(ran1, { trackConcurrency: true });
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: runner1.runStage,
      log: (line: string) => logs1.push(line),
    });
    expect(new Set(ran1)).toEqual(
      new Set(["build", "pair-a", "pair-b", "summary"])
    );
    expect(runner1.getMaxConcurrent()).toBe(2);
    expect(runner1.parallelFlags["pair-a"]).toBe(true);
    expect(runner1.parallelFlags["pair-b"]).toBe(true);
    expect(logs1.some((line) => line.includes("Running side by side:"))).toBe(
      true
    );
    expect(
      logs1.some((line) =>
        line.includes("Skipping Fixture verify A (verify-only")
      )
    ).toBe(true);
    expect(readStamp(stampPathFor(stampDir, "build"))).not.toBeNull();
    expect(readStamp(stampPathFor(stampDir, "verify-a"))).toBeNull();

    // 2. Immediate second run (nothing changed): skips every stage and names each stamp.
    const ran2: string[] = [];
    const logs2: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran2).runStage,
      log: (line: string) => logs2.push(line),
    });
    expect(ran2).toEqual([]);
    for (const id of ["build", "pair-a", "pair-b", "summary"]) {
      expect(
        logs2.some(
          (line) =>
            line.startsWith("Skipping ") &&
            line.includes(`rust/target/follow-stamps/${id}.json`)
        ),
        `expected skip line naming stamp for ${id}`
      ).toBe(true);
    }

    // 3. Mutate ONE input (`tests/a.test.ts`): only pair-a and downstream summary run;
    // build and pair-b stay skipped, and pair-a runs alone (parallel=false).
    writeFixtureFile(root, "tests/a.test.ts", "test-a-v2\n");
    const ran3: string[] = [];
    const logs3: string[] = [];
    const runner3 = makeRunner(ran3);
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: runner3.runStage,
      log: (line: string) => logs3.push(line),
    });
    expect(ran3).toEqual(["pair-a", "summary"]);
    expect(runner3.parallelFlags["pair-a"]).toBe(false);
    expect(
      logs3.some((line) =>
        line.startsWith("Starting Fixture pair A (inputs changed; stamp")
      )
    ).toBe(true);

    // 4. Mutate an output without touching inputs (`out/b.txt`): pair-b reruns
    // and restores `out/b.txt` to its expected bytes; because `out/b.txt` is
    // back to its stamped content, downstream `summary` stays skipped.
    writeFixtureFile(root, "out/b.txt", "tampered\n");
    const ran4: string[] = [];
    const logs4: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran4).runStage,
      log: (line: string) => logs4.push(line),
    });
    expect(ran4).toEqual(["pair-b"]);
    expect(readFileSync(path.join(root, "out/b.txt"), "utf8")).toBe(
      "built:export const v = 1;\n|crate-v1\n"
    );
    expect(
      logs4.some((line) =>
        line.startsWith("Starting Fixture pair B (outputs changed; stamp")
      )
    ).toBe(true);

    // 4b. Delete a required output (`out/b.txt`): pair-b reruns and recreates it.
    rmSync(path.join(root, "out/b.txt"));
    const ran4b: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran4b).runStage,
      log: () => {},
    });
    expect(ran4b).toEqual(["pair-b"]);
    expect(existsSync(path.join(root, "out/b.txt"))).toBe(true);

    // 5. Early cutoff: changing `src/index.ts` reruns `build`, but when `build`
    // writes the same bytes as before, downstream stages stay skipped.
    buildConstantOutput = true;
    writeFixtureFile(root, "src/index.ts", "export const v = 2;\n");
    const ran5a: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran5a).runStage,
      log: () => {},
    });
    expect(new Set(ran5a)).toEqual(
      new Set(["build", "pair-a", "pair-b", "summary"])
    );

    // Now change src/index.ts again while dist/app.js stays "constant-dist\n":
    writeFixtureFile(root, "src/index.ts", "export const v = 3;\n");
    const ran5b: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran5b).runStage,
      log: () => {},
    });
    expect(ran5b).toEqual(["build"]);
    buildConstantOutput = false;

    // 6. Changing an honoured Cargo env var invalidates only stages that read it (`pair-b`).
    const ran6: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: {
        ...baseContext,
        envByProfile: {
          node: {},
          "host-cargo": { CARGO_PROFILE_RELEASE_LTO: "fat" },
        },
      },
      options: { all: false, verify: false, parallel: true },
      runStage: makeRunner(ran6).runStage,
      log: () => {},
    });
    expect(ran6).toEqual(["pair-b"]);

    // 7. `--verify` runs verify-a and verify-b side by side (and stamps them);
    // repeating `--verify` skips them.
    const ran7: string[] = [];
    const runner7 = makeRunner(ran7, { trackConcurrency: true });
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: {
        ...baseContext,
        envByProfile: {
          node: {},
          "host-cargo": { CARGO_PROFILE_RELEASE_LTO: "fat" },
        },
      },
      options: { all: false, verify: true, parallel: true },
      runStage: runner7.runStage,
      log: () => {},
    });
    expect(new Set(ran7)).toEqual(new Set(["verify-a", "verify-b"]));
    expect(runner7.getMaxConcurrent()).toBe(2);

    const ran7b: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: {
        ...baseContext,
        envByProfile: {
          node: {},
          "host-cargo": { CARGO_PROFILE_RELEASE_LTO: "fat" },
        },
      },
      options: { all: false, verify: true, parallel: true },
      runStage: makeRunner(ran7b).runStage,
      log: () => {},
    });
    expect(ran7b).toEqual([]);

    // 8. `--all` ignores stamps; `--no-parallel` runs pairs sequentially.
    const ran8: string[] = [];
    const runner8 = makeRunner(ran8, { trackConcurrency: true });
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: baseContext,
      options: { all: true, verify: true, parallel: false },
      runStage: runner8.runStage,
      log: () => {},
    });
    expect(ran8).toEqual([
      "build",
      "pair-a",
      "pair-b",
      "verify-a",
      "verify-b",
      "summary",
    ]);
    expect(runner8.getMaxConcurrent()).toBe(1);

    // 8b. `--stage verify-b` selects and runs a verify-only stage on its own even without `--verify`.
    const ran8b: string[] = [];
    await executePlan({
      stages: fixtureStages,
      root,
      stampDir,
      context: {
        ...baseContext,
        envByProfile: {
          node: {},
          "host-cargo": { CARGO_PROFILE_RELEASE_LTO: "thin" },
        },
      },
      options: {
        all: false,
        verify: false,
        parallel: true,
        stages: ["verify-b"],
      },
      runStage: makeRunner(ran8b).runStage,
      log: () => {},
    });
    expect(ran8b).toEqual(["verify-b"]);

    // 9. Stage failure deletes its stale stamp so the next run never falsely skips it,
    // and aborts a running sibling in the same parallel group.
    writeFixtureFile(root, "tests/a.test.ts", "test-a-v3\n");
    writeFixtureFile(root, "crates/lib.rs", "crate-v2\n");
    let siblingAborted = false;
    await expect(
      executePlan({
        stages: fixtureStages,
        root,
        stampDir,
        context: baseContext,
        options: { all: false, verify: false, parallel: true },
        runStage: async (
          stage: StageSpec,
          { signal }: { parallel: boolean; signal?: AbortSignal }
        ) => {
          if (stage.id === "pair-b") {
            throw new Error("boom in pair-b");
          }
          if (stage.id === "pair-a") {
            await new Promise<void>((resolve) => {
              if (signal?.aborted) {
                siblingAborted = true;
                resolve();
                return;
              }
              signal?.addEventListener(
                "abort",
                () => {
                  siblingAborted = true;
                  resolve();
                },
                { once: true }
              );
              setTimeout(resolve, 100);
            });
            throw new Error("aborted pair-a");
          }
        },
        log: () => {},
      })
    ).rejects.toThrow(/boom in pair-b|aborted pair-a/);
    expect(siblingAborted).toBe(true);
    expect(readStamp(stampPathFor(stampDir, "pair-b"))).toBeNull();
    expect(readStamp(stampPathFor(stampDir, "pair-a"))).toBeNull();
  });

  it("wraps Linux loopback jail commands for both unshare -rn and sudo unshare --net", () => {
    expect(
      buildLoopbackJailCommand(
        "/usr/bin/node",
        ["rust/suite/capture.mjs"],
        { PATH: "/usr/bin" },
        "unshare"
      )
    ).toEqual([
      "unshare",
      [
        "-rn",
        "sh",
        "-c",
        'ip link set lo up && exec "$@"',
        "--",
        "/usr/bin/node",
        "rust/suite/capture.mjs",
      ],
    ]);

    expect(
      buildLoopbackJailCommand(
        "/rust/cargo",
        ["test", "--release"],
        { PATH: "/rust:/usr/bin", APICITY_ORACLE: "write", EMPTY: undefined },
        "sudo-unshare"
      )
    ).toEqual([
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
        "PATH=/rust:/usr/bin",
        "APICITY_ORACLE=write",
        "/rust/cargo",
        "test",
        "--release",
      ],
    ]);
  });
});

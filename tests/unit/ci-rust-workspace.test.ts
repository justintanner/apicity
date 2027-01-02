import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { gzipText } from "../../rust/migrate/lib/gzip.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

interface Step {
  id?: string;
  name?: string;
  run?: string;
  uses?: string;
  with?: { path?: string; key?: string };
  if?: string;
  "continue-on-error"?: boolean;
}

interface Job {
  "runs-on": string;
  if?: string;
  needs?: string | string[];
  "continue-on-error"?: boolean;
  steps: Step[];
}

interface Workflow {
  name: string;
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}

function workflow(file: string): Workflow {
  const contents = readFileSync(
    path.join(repoRoot, ".github/workflows", file),
    "utf8"
  );
  return yaml.load(contents, { schema: yaml.CORE_SCHEMA }) as Workflow;
}

const ci = workflow("ci.yml");
const workspace = workflow("rust.yml");
const { rust } = workspace.jobs;
const rustPure = workspace.jobs["rust-pure"];
const rustCapture = workspace.jobs["rust-capture"];
const rustParity = workspace.jobs["rust-parity"];
const rustPacked = workspace.jobs["rust-packed"];
const rustOracle = workspace.jobs["rust-oracle"];
const rustSuite = workspace.jobs["rust-suite"];
const commands = rust.steps.flatMap((step) => step.run ?? []);
const pureCommands = rustPure.steps.flatMap((step) => step.run ?? []);
const captureCommands = rustCapture.steps.flatMap((step) => step.run ?? []);
const parityCommands = rustParity.steps.flatMap((step) => step.run ?? []);
const packedCommands = rustPacked.steps.flatMap((step) => step.run ?? []);
const joinCommands = rustSuite.steps.flatMap((step) => step.run ?? []);
const oracle = rust.steps.find((step) => step.id === "oracle");
const canPopulate =
  "github.event_name == 'push' && github.ref == 'refs/heads/main' && steps.restore.outputs.cache-hit != 'true'";
const drift = "node rust/migrate/all.mjs --check";

function checkCargoCache(name: string, job: Job): Step[] {
  const populates = ["rust", "rust-pure", "rust-windows"].includes(name);
  const cache = job.steps.filter((step) =>
    step.uses?.startsWith("actions/cache")
  );
  expect(
    cache.map((s) => s.uses),
    name
  ).toEqual(
    populates
      ? ["actions/cache/restore@v6", "actions/cache/save@v6"]
      : job === rustOracle
        ? ["actions/cache/restore@v6"]
        : []
  );
  const [restore, save] = cache;
  const clean = job.steps.find((s) =>
    s.run?.includes("cargo clean --workspace")
  );
  if (!cache.length) return [];
  expect(restore.id).toBe("restore");
  expect(restore.with?.path?.trim().split("\n")).toEqual([
    "~/.cargo/registry/index",
    "~/.cargo/registry/cache",
    "rust/target/release",
    "rust/target/wasm32-unknown-unknown/release",
  ]);
  expect(restore.with).not.toHaveProperty("restore-keys");
  for (const part of [
    "steps.image.outputs.name",
    "runner.arch",
    "env.RUSTUP_TOOLCHAIN",
    "env.CARGO_PROFILE_RELEASE_LTO",
    "env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS",
    "env.CARGO_PROFILE_RELEASE_PANIC",
    "hashFiles('rust/Cargo.lock', 'rust/Cargo.toml', 'rust/migrate/wasm.mjs')",
  ])
    expect(restore.with?.key, name).toContain(part);
  expect(job.steps.find((s) => s.id === "image")?.run).toContain(
    "${ImageOS:?}-${ImageVersion:?}"
  );
  if (!populates) return [];
  if (!clean) throw new Error(`Missing cargo clean step in ${name}`);
  expect(clean.run).toContain("--target wasm32-unknown-unknown");
  expect(job.steps.slice(-2)).toEqual([clean, save]);
  expect(save.with).toEqual({
    path: restore.with?.path,
    key: "${{ steps.restore.outputs.cache-primary-key }}",
  });

  return [clean, save];
}

describe("Rust workspace CI", () => {
  it("keeps CI on every branch and independent of the Rust jobs", () => {
    expect(ci.name).toBe("CI");
    expect(ci.on).toEqual({
      push: { branches: "**" },
    });
    expect(ci.jobs.test.needs).toBeUndefined();
    const { test, replay, inventory } = ci.jobs;
    expect(replay.needs).toBeUndefined();
    expect(replay).toHaveProperty("strategy", {
      "fail-fast": false,
      matrix: { shard: [1, 2, 3] },
    });
    expect(inventory.needs).toBe("replay");
    expect(ci.jobs["endpoint-telegram"].needs).toEqual(["test", "inventory"]);
    for (const job of [test, replay, inventory]) {
      expect(job.if).toBeUndefined();
      expect(job["continue-on-error"]).toBeUndefined();
      for (const step of job.steps) {
        expect(step.if).toBeUndefined();
        expect(step["continue-on-error"]).toBeUndefined();
      }
    }
    // Replay workers need the same history, recording guard and CLI as test.
    expect(replay.steps.slice(0, 6)).toEqual(test.steps.slice(0, 6));
    for (const name of ["Build packages", "Verify provider artifacts"]) {
      expect(replay.steps).toContain(
        test.steps.find((step) => step.name === name)
      );
    }
    expect(test.steps.map((step) => step.run)).toEqual(
      expect.arrayContaining([
        "pnpm run audit",
        "pnpm run gen:examples:check",
        "pnpm run gen:call-shapes:check",
        "pnpm run gen:frontier:check",
        "pnpm run gen:endpoint-pricing-keys:check",
        "pnpm run doc-gen:check",
        "pnpm run check:readme-types",
        "pnpm run check:packed-types",
        "pnpm run check:runtimes",
        "pnpm run typecheck:tests",
        "pnpm run lint",
      ])
    );
    expect(
      replay.steps.find((step) => step.run?.startsWith("pnpm run test:run"))
        ?.run
    ).toContain(
      "pnpm run test:run --shard=${{ matrix.shard }}/3 --reporter=default --reporter=./.github/scripts/test-names.mjs"
    );
    expect(inventory.steps.at(-1)?.run).toContain(
      'inventory(join("reports", "test-names.json"))'
    );
    expect(ci.jobs).not.toHaveProperty("rust");
    expect(ci.jobs).not.toHaveProperty("rust-pure");
    expect(ci.jobs).not.toHaveProperty("rust-capture");
    expect(ci.jobs).not.toHaveProperty("rust-parity");
    expect(ci.jobs).not.toHaveProperty("rust-windows");
    expect(ci.jobs).not.toHaveProperty("rust-oracle");
    expect(ci.jobs).not.toHaveProperty("rust-packed");
    expect(ci.jobs).not.toHaveProperty("rust-suite");
  });

  it("runs all five parallel jobs for Rust or workflow changes and any manual dispatch", () => {
    const paths = [
      "rust/**",
      ".github/workflows/rust.yml",
      ".github/scripts/test-shards.mjs",
    ];
    expect(workspace.name).toBe("Rust");
    // A final push outside rust/ on a Rust PR still needs checks. The
    // pull_request path filter sees the whole diff, including on drafts.
    expect(workspace.on).toEqual({
      push: { branches: ["main", "stable"], paths },
      pull_request: { paths },
      workflow_dispatch: null,
    });
    expect(Object.keys(workspace.jobs).sort()).toEqual([
      "rust",
      "rust-capture",
      "rust-oracle",
      "rust-packed",
      "rust-parity",
      "rust-pure",
      "rust-suite",
      "rust-windows",
    ]);
    for (const [name, job] of Object.entries(workspace.jobs)) {
      if (job === rustSuite) {
        expect(job.needs).toEqual([
          "rust-capture",
          "rust-packed",
          "rust-parity",
        ]);
      } else {
        expect(job.needs, name).toBeUndefined();
      }
      if (job === rustCapture || job === rustPacked || job === rustOracle) {
        expect(job).toHaveProperty("strategy", {
          "fail-fast": false,
          matrix: { shard: [1, 2, 3, 4] },
        });
      }
      expect(job.if, name).toBeUndefined();
      expect(job["continue-on-error"], name).toBeUndefined();
      const checkout = job.steps.findIndex((step) =>
        step.uses?.startsWith("actions/checkout@")
      );
      expect(job.steps[checkout], name).toMatchObject({
        with: { "fetch-depth": 0, "persist-credentials": false },
      });
      expect(job.steps[checkout + 1], name).toBe(oracle);
      if (name === "rust-pure") {
        expect(
          job.steps.some(
            (step) =>
              step.uses?.startsWith("pnpm/action-setup@") ||
              step.uses?.startsWith("actions/setup-node@") ||
              step.uses?.startsWith("actions/cache@")
          ),
          "rust-pure must not set up pnpm, Node, or a combined cache action"
        ).toBe(false);
      } else {
        expect(job.steps[checkout + 2].uses, name).toMatch(
          /^pnpm\/action-setup@/
        );
      }
      const populationSteps = checkCargoCache(name, job);
      for (const step of job.steps) {
        if (populationSteps.includes(step)) {
          expect(step.if).toBe(canPopulate);
        } else if (
          job === rustSuite &&
          step.uses === "actions/upload-artifact@v7"
        ) {
          expect(step.if).toBe(
            "failure() && hashFiles('rust/target/index.jsonl.gz') != ''"
          );
        } else if (step.run === drift) {
          expect(step.if).toBe("steps.oracle.outputs.follow == 'true'");
        } else {
          expect(step.if).toBeUndefined();
        }
        expect(step["continue-on-error"]).toBeUndefined();
      }
    }
    expect(oracle).toMatchObject({ shell: "bash", run: expect.any(String) });
    expect(parityCommands).toContain(drift);
  });

  it("uses the last follow for hand-written Rust and HEAD for a whole follow PR", ({
    onTestFinished,
  }) => {
    const cwd = mkdtempSync(path.join(tmpdir(), "rust-oracle-"));
    onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
    const write = (file: string, value: string) => {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), value);
    };
    const commit = (message: string) => {
      git("add", ".");
      git("commit", "-qm", message);
    };
    const select = (event: string, branch: string) => {
      const output = path.join(cwd, ".git", "output");
      writeFileSync(output, "");
      execFileSync("bash", ["-eo", "pipefail"], {
        cwd,
        input: oracle?.run,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: event,
          GITHUB_REF: `refs/heads/${branch}`,
          GITHUB_OUTPUT: output,
          PUSH_BEFORE: git("rev-parse", "HEAD^"),
        },
      });
      return readFileSync(output, "utf8").trim();
    };

    git("init", "-q", "-b", "main");
    git("config", "user.name", "CI");
    git("config", "user.email", "ci@example.com");
    git("config", "commit.gpgsign", "false");
    write("rust/spec/catalog", "old");
    write("packages/cli.ts", "old");
    write("tests/recording.har", "old");
    commit("follow");
    write("packages/cli.ts", "new");
    write("tests/recording.har", "new");
    commit("TypeScript moved");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    write("rust/crates/lib.rs", "current");
    commit("hand-written Rust");
    for (const [event, branch] of [
      ["push", "topic"],
      ["push", "main"],
      ["pull_request", "topic"],
    ]) {
      expect(select(event, branch)).toBe("follow=false");
      expect(git("diff", "--name-only")).toBe(
        "packages/cli.ts\ntests/recording.har"
      );
      expect(readFileSync(path.join(cwd, "packages/cli.ts"), "utf8")).toBe(
        "old"
      );
      expect(readFileSync(path.join(cwd, "tests/recording.har"), "utf8")).toBe(
        "old"
      );
      git("restore", ".");
    }

    for (const dir of ["spec", "bindings", "migrate"]) {
      git("switch", "-qc", dir, "origin/main");
      write(`rust/${dir}/catalog`, "new");
      commit(dir);
      write("rust/crates/lib.rs", "fixup");
      commit("fixup");
      expect(select("push", dir)).toBe("follow=true");
      git("switch", "-q", "--detach", "origin/main");
      git("merge", "-q", "--no-ff", "--no-edit", dir);
      expect(select("pull_request", dir)).toBe("follow=true");
      expect(git("diff", "--name-only")).toBe("");
    }
  });

  it("builds the TypeScript oracle before checking the spec and bindings", () => {
    expect(rust["runs-on"]).toMatch(/^ubuntu-/);
    expect(rust).not.toHaveProperty("env.CARGO_PROFILE_RELEASE_PANIC");
    for (const step of rust.steps) {
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
    }
    const script = commands.join("\n");
    let offset = 0;
    for (const command of [
      "pnpm run build",
      "cargo build --manifest-path rust/Cargo.toml --release --workspace --locked",
      "node rust/migrate/wasm.mjs",
      "node --test suite/loading.test.mjs",
      "apicity-codegen --out",
      'cp -f "$out/$file" "bindings/$file"',
      'cp -f "$out/${file%/*}/inline.js" "bindings/${file%/*}/inline.js"',
      "apicity-codegen --check",
      "for suite in vectors answers cost har members sessions; do",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
    expect(script).not.toContain("cargo test");
    const prep = parityCommands.join("\n");
    expect(prep.indexOf("pnpm run build")).toBeGreaterThanOrEqual(0);
    expect(prep.indexOf(drift)).toBeGreaterThan(prep.indexOf("pnpm run build"));
  });

  it("runs the Node-free Rust suite in its own job with only loopback", () => {
    expect(rustPure["runs-on"]).toMatch(/^ubuntu-/);
    expect(rustPure).toHaveProperty(
      "env.CARGO_PROFILE_RELEASE_PANIC",
      "unwind"
    );
    for (const step of rustPure.steps) {
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
    }
    const script = pureCommands.join("\n");
    expect(script.match(/\bcargo (?:build|test)\b/g)).toEqual(["cargo build"]);
    let offset = 0;
    for (const command of [
      "rustup toolchain install",
      "cargo fetch --manifest-path rust/Cargo.toml --locked",
      "cargo build --manifest-path rust/Cargo.toml --release --workspace --tests --bin apicity-test --locked --offline --timings",
      '"CARGO_PROFILE_RELEASE_PANIC=$CARGO_PROFILE_RELEASE_PANIC"',
      "bash rust/suite/pure.sh",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
    const runStep = pureCommands.find((step) =>
      step.includes("bash rust/suite/pure.sh")
    );
    expect(runStep).toBeDefined();
    expect(runStep).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*bash rust\/suite\/pure\.sh/
    );
    expect(runStep).toContain('[[ -e "$dir/node" ]] && continue');

    // Keep comparisons with Node entirely outside the Node-free run.
    expect(rustOracle).toHaveProperty(
      "env.CARGO_PROFILE_RELEASE_PANIC",
      "unwind"
    );
    const live = rustOracle.steps.flatMap((step) => step.run ?? []).join("\n");
    execFileSync("bash", ["-n"], { input: live });
    expect(live).toContain('pnpm -r --filter "./packages/**" run build');
    expect(live).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*setpriv[\s\S]*env -i[\s\S]*APICITY_ORACLE=node bash suite\/oracle\.sh \$\{\{ matrix\.shard \}\} 4/
    );
    expect(live).not.toContain("APICITY_ORACLE=write");
    const compare = readFileSync(
      path.join(repoRoot, "rust/suite/oracle.sh"),
      "utf8"
    );
    expect(compare).toContain(
      "cargo test --release --locked --offline -p apicity-cli -p apicity-paygate"
    );
    expect(compare).toContain("-- --list --format terse");
    expect(compare).toContain('-- --exact "${selected[@]}"');
  });

  it("checks the captured Vitest suite in its own job with only loopback", () => {
    expect(rustCapture["runs-on"]).toMatch(/^ubuntu-/);
    for (const step of [...rustCapture.steps, ...rustSuite.steps]) {
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
    }
    const script = captureCommands.join("\n");
    let offset = 0;
    for (const command of [
      "pnpm install --frozen-lockfile",
      "pnpm run build",
      "node rust/suite/capture.mjs --shard ${{ matrix.shard }}/4 --out rust/target/part",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
    const runStep = captureCommands.find((step) =>
      step.includes("node rust/suite/capture.mjs --shard")
    );
    expect(runStep).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*node rust\/suite\/capture\.mjs --shard/
    );
    expect(joinCommands.join("\n")).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*node rust\/suite\/capture\.mjs --check --join rust\/target\/capture/
    );
  });

  it("checks packed client parity in its own job with only loopback", () => {
    expect(rustParity["runs-on"]).toMatch(/^ubuntu-/);
    for (const step of [...rustParity.steps, ...rustPacked.steps]) {
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
    }
    const script = parityCommands.join("\n");
    let offset = 0;
    for (const command of [
      "pnpm install --frozen-lockfile",
      "pnpm run build",
      "node rust/suite/parity.mjs --check --prepare",
      "pnpm run check:runtimes -- --generated",
      "node rust/suite/bundles.mjs",
      "pnpm exec playwright install --with-deps --only-shell chromium",
      "node rust/suite/browser.mjs",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
    const runStep = parityCommands.find((step) =>
      step.includes("node rust/suite/parity.mjs --check")
    );
    expect(runStep).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*node rust\/suite\/parity\.mjs --check/
    );
    expect(packedCommands.join("\n")).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*pack\.mjs[\s\S]*packed\.mjs --shard "\$1"[\s\S]*packed\.mjs --without-source --shard "\$1"/
    );
    expect(packedCommands.join("\n")).toContain("${{ matrix.shard }}/4");
    expect(joinCommands.join("\n")).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*node rust\/suite\/parity\.mjs --check --join rust\/target\/packed/
    );
    const browser = parityCommands.find((step) =>
      step.includes("node rust/suite/browser.mjs")
    );
    expect(browser).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*setpriv[\s\S]*node rust\/suite\/browser\.mjs/
    );
  });

  it("builds and tests the Rust workspace on Windows", () => {
    const windows = workspace.jobs["rust-windows"];
    expect(windows).toBeDefined();
    expect(windows["runs-on"]).toMatch(/^windows-/);
    expect(windows).toHaveProperty("env.CARGO_PROFILE_RELEASE_PANIC", "unwind");
    const script = windows.steps.flatMap((step) => step.run ?? []).join("\n");
    let offset = 0;
    for (const command of [
      "core.autocrlf false",
      'pnpm -r --filter "./packages/**" run build',
      "cargo build --manifest-path rust/Cargo.toml --release --workspace --locked --lib --bins --tests --timings",
      "cargo test --manifest-path rust/Cargo.toml --release --workspace --locked",
      "apicity-test.exe all",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
  });

  it("can reproduce the committed compressed vectors byte for byte", () => {
    for (const file of [
      "vectors/xai.jsonl.gz",
      "schema-vectors/xai.jsonl.gz",
      "schema-documents.jsonl.gz",
    ]) {
      const bytes = readFileSync(path.join(repoRoot, "rust/spec", file));
      expect(bytes[9]).toBe(255);
      expect(
        gzipText(gunzipSync(bytes).toString("utf8")).equals(bytes),
        file
      ).toBe(true);
    }
  });
});

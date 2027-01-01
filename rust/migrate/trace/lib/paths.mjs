// Where things live. Every path the tracer reads or writes is named here, so
// the workers, the vitest config and the runner agree on them.
import path from "node:path";

/** rust/migrate/trace */
export const TRACE_DIR = path.resolve(import.meta.dirname, "..");

/** The repository root. */
export const REPO = path.resolve(TRACE_DIR, "../../..");

/** One JSON file per provider: factory name, tree and endpoint records. */
export const SPEC_DIR = path.join(REPO, "rust/spec/providers");

/** Where the finished traces are written. */
export const TRACES_DIR = path.join(REPO, "rust/spec/traces");

/** The recorded exchanges Polly replays. Read only: never written here. */
export const RECORDINGS_DIR = path.join(REPO, "tests/recordings");

/** Files the tests feed to endpoints: a blob with the same bytes names one. */
export const FIXTURES_DIR = path.join(REPO, "tests/fixtures");

/** The built TypeScript CLI, whose `bindArguments` verifies each input. */
export const CLI_DIST = path.join(REPO, "packages/cli/dist/src");

/** The suite's own vitest config, which the trace config extends. */
export const BASE_CONFIG = path.join(REPO, "tests/vitest.integration.ts");

/** The setup file every traced worker loads before a test file. */
export const WORKER_SETUP = path.join(TRACE_DIR, "worker/setup.mjs");

/** The module a provider shim wraps its factory with. */
export const WORKER_WRAP = path.join(TRACE_DIR, "worker/wrap.mjs");

/** Environment variable: the directory the workers write their lines to. */
export const WORK_ENV = "APICITY_TRACE_WORK";

/** A path relative to the repository, with forward slashes. */
export function repoRelative(absolute) {
  return path.relative(REPO, absolute).split(path.sep).join("/");
}

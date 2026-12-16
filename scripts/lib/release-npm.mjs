/**
 * Logic for the steps of `.github/workflows/release.yml` that are not the
 * publish command itself (npm plan ac-ekwifd, section A; ac-0hjvkl).
 * `scripts/release-npm.mjs` does the network and process I/O and calls in
 * here for every decision.
 *
 * `readPublishablePackages` is the one function that touches the file
 * system; everything else is pure.
 */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

import { PACKAGE_NAME_PATTERN, parsePackageList } from "./check-npm-trust.mjs";

export const RELEASE_MODES = Object.freeze(["preflight", "dry-run", "publish"]);
export const MIN_NPM_VERSION = "11.5.1";
export const CLI_PACKAGE = "@apicity/cli";
export const NPM_REGISTRY = "https://registry.npmjs.org/";
export const OIDC_AUDIENCE = "npm:registry.npmjs.org";
export const RELEASE_OUTPUT_DIR = "release-npm";
export const PNPM_PUBLISH_SUMMARY_FILE = "pnpm-publish-summary.json";
export const PUBLISH_REPORT_FILE = "publish-report.json";
export const PUBLISH_REPORT_SCHEMA = 1;
export const TARBALLS_JSON_FILE = "tarballs.json";
export const TARBALLS_MD_FILE = "tarballs.md";
export const TARBALLS_SCHEMA = 1;

export const RESULT_STATUS = Object.freeze({
  PUBLISHED: "published",
  SKIPPED: "skipped",
  UPLOADED_NOT_VISIBLE: "uploaded-not-visible",
  UPLOAD_FAILED: "upload-failed",
  NOT_ATTEMPTED: "not-attempted",
  SKIPPED_CLI: "skipped-cli",
});

export const RESULT_STATUS_ORDER = Object.freeze([
  RESULT_STATUS.PUBLISHED,
  RESULT_STATUS.SKIPPED,
  RESULT_STATUS.UPLOADED_NOT_VISIBLE,
  RESULT_STATUS.UPLOAD_FAILED,
  RESULT_STATUS.NOT_ATTEMPTED,
  RESULT_STATUS.SKIPPED_CLI,
]);

export const SHA_PATTERN = /^[0-9a-f]{40}$/;
export const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function quote(value) {
  return JSON.stringify(String(value).slice(0, 80));
}

/**
 * Check the dispatch inputs. They arrive through the environment, and every
 * value is checked against a strict pattern before any step uses it:
 *
 * - `mode`: preflight, dry-run or publish.
 * - `expect_sha`, `expect_version`: required for publish, optional for
 *   dry-run (checked when given), refused for preflight.
 * - `packages`: preflight only; empty means every public package.
 */
export function validateInputs({ mode, expectSha, expectVersion, packages }) {
  const errors = [];
  let names = [];

  if (!RELEASE_MODES.includes(mode)) {
    errors.push(
      `mode must be one of ${RELEASE_MODES.join(", ")}; got ${quote(mode ?? "")}`
    );
  }

  if (expectSha && !SHA_PATTERN.test(expectSha)) {
    errors.push(
      `expect_sha must be a full 40-character lowercase commit SHA; got ${quote(expectSha)}`
    );
  }

  if (expectVersion && !VERSION_PATTERN.test(expectVersion)) {
    errors.push(
      `expect_version must be a three-part version such as 0.33.6; got ${quote(expectVersion)}`
    );
  }

  if (mode === "publish" && (!expectSha || !expectVersion)) {
    errors.push("publish needs both expect_sha and expect_version");
  }

  if (mode === "preflight" && (expectSha || expectVersion)) {
    errors.push(
      "preflight checks publishers only; expect_sha and expect_version belong to dry-run and publish"
    );
  }

  if (packages) {
    if (mode !== "preflight") {
      errors.push(
        "packages is a preflight input; dry-run and publish always cover every public package"
      );
    } else {
      const parsed = parsePackageList(packages);

      if (parsed.ok) {
        names = parsed.names;
      } else {
        errors.push(...parsed.errors);
      }
    }
  }

  return errors.length === 0
    ? { ok: true, errors, names }
    : { ok: false, errors, names: [] };
}

function parseVersion(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/.exec(
    String(version ?? "").trim()
  );

  if (!match) {
    return null;
  }

  return {
    parts: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: Boolean(match[4]),
  };
}

/**
 * Whether `npm --version` output is at least `minimum`. A prerelease of the
 * minimum itself is below it, as semver orders them; anything unparseable is
 * refused.
 */
export function npmVersionOk(version, minimum = MIN_NPM_VERSION) {
  const actual = parseVersion(version);
  const floor = parseVersion(minimum);

  if (!actual || !floor) {
    return false;
  }

  for (let index = 0; index < 3; index += 1) {
    if (actual.parts[index] !== floor.parts[index]) {
      return actual.parts[index] > floor.parts[index];
    }
  }

  return !actual.prerelease;
}

/**
 * The commit and version checks. `publish` refuses to start unless both
 * `github.sha` and the actual checked-out `git rev-parse HEAD` equal the
 * commit the caller expects, and every public manifest carries the expected
 * version. Only the given expectations are checked, so a dry-run without
 * them checks nothing here.
 */
export function assertRelease({
  githubSha,
  headSha,
  expectSha,
  expectVersion,
  packages,
}) {
  const lines = [];

  if (expectSha) {
    if (githubSha !== expectSha) {
      lines.push(
        `github.sha is ${quote(githubSha ?? "")}, not the expected ${expectSha}`
      );
    }

    if (headSha !== expectSha) {
      lines.push(
        `checkout HEAD is ${quote(headSha ?? "")}, not the expected ${expectSha}`
      );
    }
  }

  if (expectVersion) {
    if (packages.length === 0) {
      lines.push("no public @apicity package was found in the checkout");
    }

    for (const pkg of packages) {
      if (pkg.version !== expectVersion) {
        lines.push(
          `${pkg.name} is at ${quote(pkg.version ?? "")}, not the expected ${expectVersion}`
        );
      }
    }
  }

  return { ok: lines.length === 0, lines };
}

/**
 * The publishable packages of a checkout, sorted by name: `packages/cli` and
 * every `packages/provider/*` whose manifest has an `@apicity/` name and is
 * not private. The release formula's publish-ready check uses the same rule.
 */
export function readPublishablePackages(root) {
  const providerRoot = join(root, "packages", "provider");
  const dirs = [
    join(root, "packages", "cli"),
    ...readdirSync(providerRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(providerRoot, entry.name)),
  ];

  return dirs
    .filter((dir) => existsSync(join(dir, "package.json")))
    .map((dir) => ({
      dir,
      manifest: JSON.parse(readFileSync(join(dir, "package.json"), "utf8")),
    }))
    .filter(
      ({ manifest }) =>
        typeof manifest.name === "string" &&
        manifest.name.startsWith("@apicity/") &&
        manifest.private !== true
    )
    .map(({ dir, manifest }) => ({
      name: manifest.name,
      version: manifest.version,
      dir,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

/** npm's escaped form of a package name in a registry path. */
export function escapePackageName(name) {
  if (!PACKAGE_NAME_PATTERN.test(name)) {
    throw new Error(`not an @apicity package name: ${quote(name)}`);
  }

  // The pattern allows exactly one slash, after the scope.
  return name.replaceAll("/", "%2f");
}

export function packumentUrl(name, registry = NPM_REGISTRY) {
  return new URL(escapePackageName(name), registry).href;
}

export function versionUrl(name, version, registry = NPM_REGISTRY) {
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`not a three-part version: ${quote(version)}`);
  }

  return new URL(`${escapePackageName(name)}/${version}`, registry).href;
}

export function exchangeUrl(name, registry = NPM_REGISTRY) {
  return new URL(
    `-/npm/v1/oidc/token/exchange/package/${escapePackageName(name)}`,
    registry
  ).href;
}

/** GitHub's ID-token request URL with npm's audience appended. */
export function idTokenRequestUrl(requestUrl) {
  const url = new URL(requestUrl);
  url.searchParams.append("audience", OIDC_AUDIENCE);
  return url.href;
}

const JWT_LIKE = /eyJ[\w-]*\.[\w-]*\.[\w-]*/g;
const NPM_TOKEN_LIKE = /npm_[A-Za-z0-9]+/g;

/**
 * A registry message made safe for a log line: anything token-shaped is
 * replaced, whitespace collapses, and the text is cut to 160 characters.
 */
export function redact(text) {
  return String(text ?? "")
    .replace(JWT_LIKE, "[redacted]")
    .replace(NPM_TOKEN_LIKE, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

/**
 * Which packages `wait` covers: `--exclude <name>` drops one package,
 * `--only <name>` keeps one. Either way the package must be one of `all`.
 *
 * @param {Array<{ name: string, version: string }>} all
 * @param {string[]} argv
 * @returns {Array<{ name: string, version: string }>}
 */
export function selectWaitPackages(all, argv) {
  const [flag, name] = argv;

  if (argv.length !== 2 || !["--only", "--exclude"].includes(flag)) {
    throw new Error("wait takes --only <name> or --exclude <name>");
  }

  if (!all.some((pkg) => pkg.name === name)) {
    throw new Error(`${quote(name)} is not a public package of this checkout`);
  }

  return flag === "--only"
    ? all.filter((pkg) => pkg.name === name)
    : all.filter((pkg) => pkg.name !== name);
}

/**
 * Normalize `tar -tzf` output for one npm tarball: strip leading `./` and
 * `package/`, drop directory entries, and sort in locale-independent
 * code-point order so runner (Node 24 / Linux) and box (Node 22) lists diff
 * identically.
 *
 * @param {string} tarOutput
 * @returns {string[]}
 */
export function normalizeTarballEntries(tarOutput) {
  const entries = String(tarOutput ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => line.replace(/^\.\//, "").replace(/^package\//, ""))
    .filter((line) => line !== "" && !line.endsWith("/"));

  return [...new Set(entries)].sort((left, right) =>
    left < right ? -1 : left > right ? 1 : 0
  );
}

/**
 * Compact Markdown table of packed tarballs for `$GITHUB_STEP_SUMMARY`.
 *
 * @param {{ nodeVersion: string, packages: Array<{ name: string, version: string, fileCount: number, bytes: number, files: string[] }> }} options
 * @returns {string}
 */
export function renderTarballsSummaryMarkdown({ nodeVersion, packages }) {
  const table = renderMarkdownTable(
    ["package", "version", "files", "bytes"],
    packages.map((pkg) => [pkg.name, pkg.version, pkg.fileCount, pkg.bytes])
  );
  return `### Dry-run tarballs (${packages.length} packages, ${nodeVersion})\n\n${table}`;
}

/**
 * Full Markdown document (`release-npm/tarballs.md`) with summary table and
 * deterministic per-package file lists.
 *
 * @param {{ nodeVersion: string, sha: string, packages: Array<{ name: string, version: string, fileCount: number, bytes: number, files: string[] }> }} options
 * @returns {string}
 */
export function renderTarballsMarkdown({ nodeVersion, sha, packages }) {
  const sections = [
    renderTarballsSummaryMarkdown({ nodeVersion, packages }),
    sha ? `Commit: \`${sha}\`` : "",
    ...packages.map(
      (pkg) =>
        `#### ${pkg.name}@${pkg.version} (${pkg.fileCount} files, ${pkg.bytes} bytes)\n\n${pkg.files.map((file) => `- \`${file}\``).join("\n")}`
    ),
  ].filter(Boolean);

  return `${sections.join("\n\n")}\n`;
}

/**
 * Parse `pnpm-publish-summary.json` produced by `pnpm publish --report-summary`.
 * Returns null if the JSON is malformed or contains unexpected package names
 * or versions.
 *
 * @param {string} text
 * @returns {{ publishedPackages: Array<{ name: string, version: string }> } | null}
 */
export function parsePnpmPublishSummary(text) {
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }

  if (
    data === null ||
    typeof data !== "object" ||
    !Array.isArray(data.publishedPackages)
  ) {
    return null;
  }

  const publishedPackages = [];

  for (const entry of data.publishedPackages) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      typeof entry.name !== "string" ||
      !PACKAGE_NAME_PATTERN.test(entry.name) ||
      typeof entry.version !== "string" ||
      !VERSION_PATTERN.test(entry.version)
    ) {
      return null;
    }

    publishedPackages.push({ name: entry.name, version: entry.version });
  }

  return { publishedPackages };
}

function isPackageNameArray(value) {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) => typeof entry === "string" && PACKAGE_NAME_PATTERN.test(entry)
    )
  );
}

/**
 * Empty accumulated publish report recorded across per-package `pnpm publish
 * --report-summary` invocations.
 */
export function emptyPublishReport() {
  return {
    schema: PUBLISH_REPORT_SCHEMA,
    uploaded: [],
    alreadyPublished: [],
    failed: [],
  };
}

/**
 * Parse `release-npm/publish-report.json`. Returns null when malformed.
 *
 * @param {string} text
 * @returns {{ schema: number, uploaded: string[], alreadyPublished: string[], failed: string[] } | null}
 */
export function parsePublishReport(text) {
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }

  if (
    data === null ||
    typeof data !== "object" ||
    data.schema !== PUBLISH_REPORT_SCHEMA ||
    !isPackageNameArray(data.uploaded) ||
    !isPackageNameArray(data.alreadyPublished) ||
    !isPackageNameArray(data.failed)
  ) {
    return null;
  }

  return {
    schema: PUBLISH_REPORT_SCHEMA,
    uploaded: [...new Set(data.uploaded)],
    alreadyPublished: [...new Set(data.alreadyPublished)],
    failed: [...new Set(data.failed)],
  };
}

/**
 * Merge one `pnpm publish --report-summary` outcome into the accumulated
 * publish report.
 *
 * @param {{ schema: number, uploaded: string[], alreadyPublished: string[], failed: string[] }} report
 * @param {{
 *   packageName: string,
 *   outcome: string,
 *   summary: { publishedPackages: Array<{ name: string, version: string }> } | null,
 *   expectVersion?: string,
 * }} record
 * @returns {{ ok: true, report: { schema: number, uploaded: string[], alreadyPublished: string[], failed: string[] } } | { ok: false, error: string }}
 */
export function mergePublishRecord(
  report,
  { packageName, outcome, summary, expectVersion }
) {
  if (!PACKAGE_NAME_PATTERN.test(packageName ?? "")) {
    return {
      ok: false,
      error: `not an @apicity package name: ${quote(packageName ?? "")}`,
    };
  }

  if (outcome !== "ok" && outcome !== "failed") {
    return {
      ok: false,
      error: `outcome must be ok or failed; got ${quote(outcome ?? "")}`,
    };
  }

  const uploaded = new Set(report.uploaded);
  const alreadyPublished = new Set(report.alreadyPublished);
  const failed = new Set(report.failed);

  if (outcome === "ok") {
    if (!summary) {
      return {
        ok: false,
        error: `${packageName}: missing or malformed ${PNPM_PUBLISH_SUMMARY_FILE} after successful publish`,
      };
    }

    for (const entry of summary.publishedPackages) {
      if (entry.name !== packageName) {
        return {
          ok: false,
          error: `${PNPM_PUBLISH_SUMMARY_FILE} named ${entry.name}, expected ${packageName}`,
        };
      }
      if (expectVersion && entry.version !== expectVersion) {
        return {
          ok: false,
          error: `${PNPM_PUBLISH_SUMMARY_FILE} reported ${entry.name}@${entry.version}, expected ${expectVersion}`,
        };
      }
    }

    if (summary.publishedPackages.length > 0) {
      uploaded.add(packageName);
      alreadyPublished.delete(packageName);
      failed.delete(packageName);
    } else if (!uploaded.has(packageName)) {
      alreadyPublished.add(packageName);
      failed.delete(packageName);
    }
  } else if (
    summary &&
    summary.publishedPackages.some((entry) => entry.name === packageName)
  ) {
    uploaded.add(packageName);
    failed.delete(packageName);
  } else if (!uploaded.has(packageName)) {
    failed.add(packageName);
  }

  return {
    ok: true,
    report: {
      schema: PUBLISH_REPORT_SCHEMA,
      uploaded: [...uploaded],
      alreadyPublished: [...alreadyPublished],
      failed: [...failed],
    },
  };
}

/**
 * The result table of a publish run.
 *
 * - `snapshot`: trust table rows written before publish (`hasVersion` says
 *   whether the version was already on npm).
 * - `visible`: names npm shows at the release version now.
 * - `uploaded`: names pnpm's `--report-summary` confirmed were uploaded in
 *   this run.
 * - `alreadyPublished`: names pnpm skipped as already published during this
 *   run.
 * - `failed`: names whose upload command exited non-zero.
 * - `publishStarted`: whether any publish step actually started.
 * - `cliSkipped`: whether `@apicity/cli` was withheld on purpose because the
 *   provider phase did not finish.
 *
 * Every row lands in one of six distinct states:
 * - `skipped`: already on npm before (or skipped by pnpm as already on npm).
 * - `published`: uploaded per pnpm report and visible on npm.
 * - `uploaded-not-visible`: uploaded per pnpm report, not yet visible on npm
 *   (npm is still scanning or holding it).
 * - `upload-failed`: upload was attempted and failed.
 * - `skipped-cli`: `@apicity/cli` was skipped on purpose so `latest` stays on
 *   the previous complete release.
 * - `not-attempted`: never attempted (earlier provider failed, or publish
 *   never started).
 *
 * @param {{
 *   snapshot: Array<{ name: string, hasVersion?: boolean | null }>,
 *   visible: Set<string>,
 *   uploaded?: Set<string>,
 *   alreadyPublished?: Set<string>,
 *   failed?: Set<string>,
 *   publishStarted?: boolean,
 *   cliSkipped?: boolean,
 * }} options
 */
export function summarizeResult({
  snapshot,
  visible,
  uploaded = new Set(),
  alreadyPublished = new Set(),
  failed = new Set(),
  publishStarted = true,
  cliSkipped = false,
}) {
  return snapshot.map((row) => {
    if (row.hasVersion === true || alreadyPublished.has(row.name)) {
      return {
        name: row.name,
        status: RESULT_STATUS.SKIPPED,
        detail: "already on npm",
      };
    }

    if (uploaded.has(row.name)) {
      if (visible.has(row.name)) {
        return { name: row.name, status: RESULT_STATUS.PUBLISHED, detail: "" };
      }

      return {
        name: row.name,
        status: RESULT_STATUS.UPLOADED_NOT_VISIBLE,
        detail: "uploaded; not yet visible on npm (still scanning or held)",
      };
    }

    if (failed.has(row.name)) {
      return {
        name: row.name,
        status: RESULT_STATUS.UPLOAD_FAILED,
        detail: "upload failed",
      };
    }

    if (row.name === CLI_PACKAGE && cliSkipped) {
      return {
        name: row.name,
        status: RESULT_STATUS.SKIPPED_CLI,
        detail: "skipped on purpose: providers did not complete",
      };
    }

    return {
      name: row.name,
      status: RESULT_STATUS.NOT_ATTEMPTED,
      detail: publishStarted
        ? "never attempted"
        : "never attempted: publish did not start",
    };
  });
}

/**
 * Whether a result table has any package that is neither published nor
 * already on npm.
 *
 * @param {Array<{ status: string }>} rows
 * @returns {boolean}
 */
export function resultHasIncompleteRows(rows) {
  return rows.some(
    (row) =>
      row.status !== RESULT_STATUS.PUBLISHED &&
      row.status !== RESULT_STATUS.SKIPPED
  );
}

/**
 * Render per-status counts in fixed order for stdout and failure messages.
 *
 * @param {Array<{ status: string }>} rows
 * @returns {string}
 */
export function formatResultCounts(rows) {
  return RESULT_STATUS_ORDER.map(
    (status) =>
      `${rows.filter((row) => row.status === status).length} ${status}`
  ).join(", ");
}

/**
 * A Markdown table for `$GITHUB_STEP_SUMMARY`. A cell stays on one line,
 * and its backslashes and pipes are escaped, so no value can end its cell.
 */
export function renderMarkdownTable(headers, rows) {
  const cell = (value) =>
    String(value ?? "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\|/g, "\\|");

  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n");
}

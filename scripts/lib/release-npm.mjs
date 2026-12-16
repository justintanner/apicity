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
 * The commit and version checks. `publish` refuses to start unless the
 * commit GitHub checked out is the one the caller expects and every public
 * manifest carries the expected version. Only the given expectations are
 * checked, so a dry-run without them checks nothing here.
 */
export function assertRelease({
  githubSha,
  expectSha,
  expectVersion,
  packages,
}) {
  const lines = [];

  if (expectSha && githubSha !== expectSha) {
    lines.push(
      `github.sha is ${quote(githubSha ?? "")}, not the expected ${expectSha}`
    );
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
    .map((dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")))
    .filter(
      (manifest) =>
        typeof manifest.name === "string" &&
        manifest.name.startsWith("@apicity/") &&
        manifest.private !== true
    )
    .map((manifest) => ({ name: manifest.name, version: manifest.version }))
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
 * The result table of a publish run. `snapshot` is the trust table written
 * before anything was published (its `hasVersion` says whether the version
 * was already on npm); `visible` is the set of names npm shows at the
 * version now.
 *
 * - skipped: the version was on npm before this run.
 * - published: it was not, and npm shows it now.
 * - failed: it was not, and npm does not show it (not uploaded, or still
 *   held by npm's scan: see the plan's section F).
 */
export function summarizeResult({ snapshot, visible }) {
  return snapshot.map((row) => {
    if (row.hasVersion === true) {
      return { name: row.name, status: "skipped", detail: "already on npm" };
    }

    if (visible.has(row.name)) {
      return { name: row.name, status: "published", detail: "" };
    }

    return {
      name: row.name,
      status: "failed",
      detail: "not visible on npm at this version",
    };
  });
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

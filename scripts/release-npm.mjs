#!/usr/bin/env node

/**
 * The checks `.github/workflows/release.yml` runs around its publish
 * commands (npm plan ac-ekwifd, section A; ac-0hjvkl, ac-n2hbdo). The
 * publish commands themselves stay in release.yml: npm validates the
 * dispatched workflow's file name, so they must sit in that file (plan
 * fact F11).
 *
 *   node scripts/release-npm.mjs npm-version      npm on PATH is >= 11.5.1
 *   node scripts/release-npm.mjs inputs           the dispatch inputs
 *   node scripts/release-npm.mjs assert-release   github.sha, HEAD and versions
 *   node scripts/release-npm.mjs trust            registry + token exchange
 *   node scripts/release-npm.mjs pack-list [--out-dir <dir>]
 *                                                pack tarballs and list files
 *   node scripts/release-npm.mjs list --exclude <name> | --only <name>
 *   node scripts/release-npm.mjs record-publish --package <name> --outcome <ok|failed>
 *   node scripts/release-npm.mjs wait --exclude <name> | --only <name>
 *   node scripts/release-npm.mjs result           publish result table
 *
 * Inputs arrive through the environment only: MODE, EXPECT_SHA,
 * EXPECT_VERSION, PACKAGES, plus GitHub's own GITHUB_SHA, GITHUB_REF,
 * GITHUB_WORKSPACE, GITHUB_STEP_SUMMARY and the two ACTIONS_ID_TOKEN_*
 * variables. `pack-list` also runs locally on the box with no environment
 * variables (for P5 Node-24 vs Node-22 tarball comparison); without
 * `GITHUB_WORKSPACE` and without `--out-dir`, it writes `tarballs.json` and
 * `tarballs.md` into a new temporary directory and prints its path so the
 * checkout stays clean.
 *
 * No token is ever printed or written. The GitHub ID token and the npm token
 * an exchange returns stay in local variables; a row records only HTTP
 * statuses and a redacted message.
 */

import { execFile, execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import {
  TRUST_TABLE_FILE,
  TRUST_TABLE_SCHEMA,
  TRUST_VERDICT,
  classifyTrustRow,
  renderTrustRows,
} from "./lib/check-npm-trust.mjs";
import {
  CLI_PACKAGE,
  MIN_NPM_VERSION,
  PNPM_PUBLISH_SUMMARY_FILE,
  PUBLISH_REPORT_FILE,
  RELEASE_OUTPUT_DIR,
  TARBALLS_JSON_FILE,
  TARBALLS_MD_FILE,
  TARBALLS_SCHEMA,
  assertRelease,
  emptyPublishReport,
  exchangeUrl,
  formatResultCounts,
  idTokenRequestUrl,
  mergePublishRecord,
  normalizeTarballEntries,
  npmVersionOk,
  packumentUrl,
  parsePnpmPublishSummary,
  parsePublishReport,
  readPublishablePackages,
  redact,
  renderMarkdownTable,
  renderTarballsMarkdown,
  renderTarballsSummaryMarkdown,
  resultHasIncompleteRows,
  selectWaitPackages,
  summarizeResult,
  validateInputs,
  versionUrl,
} from "./lib/release-npm.mjs";

const execFileAsync = promisify(execFile);

const REQUEST_TIMEOUT_MS = 30_000;
const POLL_MS = 20_000;
const WAIT_MINUTES = 30;
const PACK_CONCURRENCY = 6;
const EXEC_MAX_BUFFER = 16 * 1024 * 1024;

const env = process.env;
const root = env.GITHUB_WORKSPACE || process.cwd();
const outputDir = join(root, RELEASE_OUTPUT_DIR);

function fail(lines) {
  for (const line of lines) {
    console.log(`::error::${line}`);
  }
  process.exit(1);
}

function usageFail(message) {
  console.error(message);
  process.exit(64);
}

function readGitHead(cwd) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function inputs() {
  return {
    mode: env.MODE ?? "",
    expectSha: env.EXPECT_SHA ?? "",
    expectVersion: env.EXPECT_VERSION ?? "",
    packages: env.PACKAGES ?? "",
  };
}

/** Every step re-checks the inputs it reads, not only the `inputs` step. */
function checkedInputs() {
  const result = validateInputs(inputs());

  if (!result.ok) {
    fail(result.errors);
  }

  return { ...inputs(), names: result.names };
}

function summary(text) {
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  }
}

function writeOutput(file, value, dir = outputDir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
}

async function request(url, init = {}) {
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { response, error: null };
  } catch (error) {
    return {
      response: null,
      error: error?.cause?.code ?? error?.code ?? error?.name ?? "error",
    };
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** `GET /<name>`: whether npm has the package, and its version list. */
async function registryDocument(name, version) {
  const { response, error } = await request(packumentUrl(name), {
    headers: { Accept: "application/vnd.npm.install-v1+json" },
  });

  if (!response) {
    return { status: null, hasVersion: null, detail: `registry: ${error}` };
  }

  if (response.status !== 200) {
    return { status: response.status, hasVersion: null, detail: "" };
  }

  const document = await readJson(response);
  const versions = document?.versions;

  return {
    status: 200,
    hasVersion:
      version && versions && typeof versions === "object"
        ? Object.hasOwn(versions, version)
        : null,
    detail: "",
  };
}

/**
 * The OIDC token exchange for one package: a fresh GitHub ID token with
 * npm's audience, then `POST /-/npm/v1/oidc/token/exchange/package/<name>`.
 * The returned npm token is checked for presence and dropped.
 */
async function exchangeStatus(name) {
  const requestUrl = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;

  if (!requestUrl || !requestToken) {
    return {
      status: null,
      detail: "no ID-token request variables (id-token: write)",
    };
  }

  const github = await request(idTokenRequestUrl(requestUrl), {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${requestToken}`,
    },
  });

  if (!github.response) {
    return { status: null, detail: `GitHub ID token: ${github.error}` };
  }

  if (!github.response.ok) {
    return {
      status: null,
      detail: `GitHub ID token: HTTP ${github.response.status}`,
    };
  }

  const idToken = (await readJson(github.response))?.value;

  if (typeof idToken !== "string" || idToken === "") {
    return { status: null, detail: "GitHub ID token: no value" };
  }

  const npm = await request(exchangeUrl(name), {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!npm.response) {
    return { status: null, detail: `exchange: ${npm.error}` };
  }

  const body = await readJson(npm.response);

  if (npm.response.status === 201) {
    return typeof body?.token === "string" && body.token !== ""
      ? { status: 201, detail: "" }
      : { status: null, detail: "exchange: 201 without a token" };
  }

  return { status: npm.response.status, detail: redact(body?.message) };
}

function npmVersion() {
  const version = execFileSync("npm", ["--version"], {
    encoding: "utf8",
  }).trim();

  if (!npmVersionOk(version)) {
    fail([
      `npm ${version} is too old: trusted publishing needs npm ${MIN_NPM_VERSION} or later`,
    ]);
  }

  console.log(`npm ${version} (>= ${MIN_NPM_VERSION})`);
}

function checkInputs() {
  const { mode, expectSha, expectVersion, names } = checkedInputs();

  console.log(`mode: ${mode}`);
  console.log(`expect_sha: ${expectSha || "(none)"}`);
  console.log(`expect_version: ${expectVersion || "(none)"}`);
  console.log(
    `packages: ${names.length > 0 ? names.join(" ") : "(every public package)"}`
  );
}

function checkRelease() {
  const { expectSha, expectVersion } = checkedInputs();

  if (!expectSha && !expectVersion) {
    console.log("No expect_sha or expect_version given: nothing to check.");
    return;
  }

  const headSha = expectSha ? readGitHead(root) : "";
  const result = assertRelease({
    githubSha: env.GITHUB_SHA,
    headSha,
    expectSha,
    expectVersion,
    packages: readPublishablePackages(root),
  });

  if (!result.ok) {
    fail(result.lines);
  }

  if (expectSha) {
    console.log(`github.sha and checkout HEAD are ${expectSha}`);
  }

  if (expectVersion) {
    console.log(`every public manifest is at ${expectVersion}`);
  }
}

async function trust() {
  const { mode, expectVersion, names } = checkedInputs();
  const packages =
    names.length > 0
      ? names
      : readPublishablePackages(root).map((pkg) => pkg.name);
  const rows = [];

  for (const name of packages) {
    const document = await registryDocument(name, expectVersion);
    const exchange =
      document.status === 404
        ? { status: null, detail: "" }
        : await exchangeStatus(name);
    const row = {
      name,
      registry: document.status,
      exchange: exchange.status,
      hasVersion: document.hasVersion,
      detail: [document.detail, exchange.detail].filter(Boolean).join("; "),
    };

    rows.push({ ...row, verdict: classifyTrustRow(row) });
  }

  writeOutput(TRUST_TABLE_FILE, {
    schema: TRUST_TABLE_SCHEMA,
    mode,
    ref: env.GITHUB_REF ?? "",
    sha: env.GITHUB_SHA ?? "",
    version: expectVersion,
    rows,
  });

  for (const line of renderTrustRows(rows)) {
    console.log(line);
  }

  summary(
    `### Trusted publishers (${mode})\n\n${renderMarkdownTable(
      ["package", "registry", "exchange", "verdict", "detail"],
      rows.map((row) => [
        row.name,
        row.registry ?? "-",
        row.exchange ?? "-",
        row.verdict,
        row.detail,
      ])
    )}`
  );

  const misses = rows.filter((row) => row.verdict !== TRUST_VERDICT.OK);

  if (misses.length > 0) {
    fail(
      misses.map(
        (row) =>
          `${row.name}: ${row.verdict} (registry ${row.registry ?? "-"}, exchange ${row.exchange ?? "-"})`
      )
    );
  }

  console.log(`${rows.length} of ${rows.length} packages ok.`);
}

async function visibleAt(names, version) {
  const visible = new Set();

  for (const name of names) {
    const { response } = await request(versionUrl(name, version));

    if (response?.status === 200) {
      visible.add(name);
    }
  }

  return visible;
}

/** Poll until npm shows every name at `version`, or until `minutes` pass. */
async function pollVisible(names, version, minutes) {
  const deadline = Date.now() + minutes * 60_000;
  const visible = new Set();

  for (;;) {
    const pending = names.filter((name) => !visible.has(name));

    for (const name of await visibleAt(pending, version)) {
      visible.add(name);
    }

    if (visible.size === names.length || Date.now() >= deadline) {
      return visible;
    }

    await sleep(POLL_MS);
  }
}

async function wait(argv) {
  const { expectVersion } = checkedInputs();

  if (!expectVersion) {
    fail(["wait needs expect_version"]);
  }

  let packages;

  try {
    packages = selectWaitPackages(readPublishablePackages(root), argv);
  } catch (error) {
    fail([error.message]);
  }

  const names = packages.map((pkg) => pkg.name);
  const visible = await pollVisible(names, expectVersion, WAIT_MINUTES);
  const missing = names.filter((name) => !visible.has(name));

  if (missing.length > 0) {
    fail([
      `npm does not show ${missing.length} of ${names.length} packages at ${expectVersion} after ${WAIT_MINUTES} minutes: ${missing.join(", ")}`,
    ]);
  }

  console.log(
    `npm shows all ${names.length} packages at ${expectVersion}: ${names.join(", ")}`
  );
}

async function packList(argv) {
  let explicitOutDir = null;

  if (argv.length === 2 && argv[0] === "--out-dir" && argv[1]) {
    explicitOutDir = resolve(argv[1]);
  } else if (argv.length !== 0) {
    usageFail(
      "usage: node scripts/release-npm.mjs pack-list [--out-dir <dir>]"
    );
  }

  if (env.MODE) {
    const { mode } = checkedInputs();

    if (mode !== "dry-run") {
      fail([
        `pack-list runs only in dry-run mode (or locally with MODE unset); got ${mode}`,
      ]);
    }
  }

  const packages = readPublishablePackages(root);

  if (packages.length === 0) {
    fail(["no public @apicity package was found in the checkout"]);
  }

  const workDir = mkdtempSync(join(tmpdir(), "apicity-pack-list-"));
  const results = new Array(packages.length);
  let packError = null;

  try {
    let cursor = 0;
    const workers = Array.from(
      { length: Math.min(PACK_CONCURRENCY, packages.length) },
      async () => {
        for (;;) {
          if (packError !== null) {
            return;
          }

          const index = cursor;
          cursor += 1;
          if (index >= packages.length) {
            return;
          }

          const pkg = packages[index];
          const pkgTmpDir = join(workDir, String(index));
          mkdirSync(pkgTmpDir, { recursive: true });

          await execFileAsync(
            "pnpm",
            ["pack", "--pack-destination", pkgTmpDir],
            { cwd: pkg.dir, maxBuffer: EXEC_MAX_BUFFER }
          );

          const tarballs = readdirSync(pkgTmpDir).filter((file) =>
            file.endsWith(".tgz")
          );

          if (tarballs.length !== 1) {
            throw new Error(
              `${pkg.name}: expected 1 packed tarball, found ${tarballs.length}`
            );
          }

          const tgzPath = join(pkgTmpDir, tarballs[0]);
          const bytes = statSync(tgzPath).size;
          const { stdout } = await execFileAsync("tar", ["-tzf", tgzPath], {
            encoding: "utf8",
            maxBuffer: EXEC_MAX_BUFFER,
          });
          const files = normalizeTarballEntries(stdout);

          if (files.length === 0 || !files.includes("package.json")) {
            throw new Error(
              `${pkg.name}: packed tarball has an empty or invalid file list`
            );
          }

          results[index] = {
            name: pkg.name,
            version: pkg.version,
            fileCount: files.length,
            bytes,
            files,
          };
        }
      }
    );

    await Promise.allSettled(
      workers.map((worker) =>
        worker.catch((error) => {
          if (packError === null) {
            packError = error;
          }
        })
      )
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  if (packError !== null) {
    fail([packError instanceof Error ? packError.message : String(packError)]);
  }

  results.sort((left, right) => left.name.localeCompare(right.name));

  const targetDir =
    explicitOutDir ??
    (env.GITHUB_WORKSPACE
      ? outputDir
      : mkdtempSync(join(tmpdir(), "apicity-pack-list-out-")));

  const sha = env.GITHUB_SHA || readGitHead(root);
  const nodeVersion = process.version;

  writeOutput(
    TARBALLS_JSON_FILE,
    {
      schema: TARBALLS_SCHEMA,
      sha,
      node: nodeVersion,
      packageCount: results.length,
      packages: results,
    },
    targetDir
  );

  const markdown = renderTarballsMarkdown({
    nodeVersion,
    sha,
    packages: results,
  });

  mkdirSync(targetDir, { recursive: true });
  writeFileSync(join(targetDir, TARBALLS_MD_FILE), markdown);
  summary(renderTarballsSummaryMarkdown({ nodeVersion, packages: results }));

  for (const pkg of results) {
    console.log(
      `${pkg.name.padEnd(40)} ${pkg.version.padEnd(10)} ${String(pkg.fileCount).padStart(4)} files  ${pkg.bytes} bytes`
    );
  }

  console.log(
    `Packed ${results.length} packages (${nodeVersion}) -> ${targetDir}`
  );
  console.log(`  ${join(targetDir, TARBALLS_JSON_FILE)}`);
  console.log(`  ${join(targetDir, TARBALLS_MD_FILE)}`);
}

function listPackages(argv) {
  checkedInputs();

  let packages;

  try {
    packages = selectWaitPackages(readPublishablePackages(root), argv);
  } catch (error) {
    fail([error.message]);
  }

  if (packages.length === 0) {
    fail(["no public @apicity packages matched list filter"]);
  }

  for (const pkg of packages) {
    console.log(pkg.name);
  }
}

function parseRecordPublishArgs(argv) {
  let packageName = "";
  let outcome = "";

  if (argv.length !== 4) {
    return null;
  }

  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];

    if (flag === "--package" && packageName === "") {
      packageName = value;
    } else if (flag === "--outcome" && outcome === "") {
      outcome = value;
    } else {
      return null;
    }
  }

  return packageName && outcome ? { packageName, outcome } : null;
}

function recordPublish(argv) {
  const parsedArgs = parseRecordPublishArgs(argv);

  if (!parsedArgs) {
    usageFail(
      "usage: node scripts/release-npm.mjs record-publish --package <name> --outcome <ok|failed>"
    );
  }

  const { mode, expectVersion } = checkedInputs();

  if (mode !== "publish") {
    fail([`record-publish runs only in publish mode; got ${mode}`]);
  }

  const reportPath = join(outputDir, PUBLISH_REPORT_FILE);
  let current = emptyPublishReport();

  if (existsSync(reportPath)) {
    const parsedReport = parsePublishReport(readFileSync(reportPath, "utf8"));

    if (!parsedReport) {
      fail([`malformed ${RELEASE_OUTPUT_DIR}/${PUBLISH_REPORT_FILE}`]);
    }

    current = parsedReport;
  }

  const summaryPath = join(root, PNPM_PUBLISH_SUMMARY_FILE);
  let pnpmSummary = null;

  try {
    if (existsSync(summaryPath)) {
      pnpmSummary = parsePnpmPublishSummary(readFileSync(summaryPath, "utf8"));
    }
  } finally {
    rmSync(summaryPath, { force: true });
  }

  const merged = mergePublishRecord(current, {
    packageName: parsedArgs.packageName,
    outcome: parsedArgs.outcome,
    summary: pnpmSummary,
    expectVersion,
  });

  if (!merged.ok) {
    fail([merged.error]);
  }

  writeOutput(PUBLISH_REPORT_FILE, merged.report);
}

async function result() {
  const { expectVersion } = checkedInputs();
  const snapshot = JSON.parse(
    readFileSync(join(outputDir, TRUST_TABLE_FILE), "utf8")
  ).rows;
  const reportPath = join(outputDir, PUBLISH_REPORT_FILE);
  const reportExists = existsSync(reportPath);
  let report = emptyPublishReport();

  if (reportExists) {
    const parsed = parsePublishReport(readFileSync(reportPath, "utf8"));

    if (!parsed) {
      fail([`malformed ${RELEASE_OUTPUT_DIR}/${PUBLISH_REPORT_FILE}`]);
    }

    report = parsed;
  }

  const providersOutcome = env.PUBLISH_PROVIDERS_OUTCOME ?? "";
  const waitProvidersOutcome = env.WAIT_PROVIDERS_OUTCOME ?? "";
  const cliOutcome = env.PUBLISH_CLI_OUTCOME ?? "";
  const publishStarted =
    reportExists ||
    providersOutcome === "success" ||
    providersOutcome === "failure" ||
    cliOutcome === "success" ||
    cliOutcome === "failure";
  const uploaded = new Set(report.uploaded);
  const alreadyPublished = new Set(report.alreadyPublished);
  const failed = new Set(report.failed);
  const cliSkipped =
    publishStarted &&
    (cliOutcome === "skipped" ||
      (cliOutcome === "" &&
        !uploaded.has(CLI_PACKAGE) &&
        !alreadyPublished.has(CLI_PACKAGE) &&
        !failed.has(CLI_PACKAGE) &&
        (providersOutcome === "failure" ||
          waitProvidersOutcome === "failure" ||
          failed.size > 0)));

  // Only query the registry for packages pnpm's --report-summary confirmed
  // were uploaded in this run. When no publish step started (or nothing
  // uploaded), make zero registry requests.
  const candidates = publishStarted
    ? snapshot
        .filter(
          (row) =>
            row.hasVersion !== true &&
            !alreadyPublished.has(row.name) &&
            uploaded.has(row.name)
        )
        .map((row) => row.name)
    : [];
  const visible =
    candidates.length > 0
      ? await visibleAt(candidates, expectVersion)
      : new Set();
  const rows = summarizeResult({
    snapshot,
    visible,
    uploaded,
    alreadyPublished,
    failed,
    publishStarted,
    cliSkipped,
  });

  writeOutput("result.json", {
    schema: 1,
    sha: env.GITHUB_SHA ?? "",
    version: expectVersion,
    publishStarted,
    rows,
  });

  const table = renderMarkdownTable(
    ["package", "status", "detail"],
    rows.map((row) => [row.name, row.status, row.detail])
  );

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, "result.md"), `${table}\n`);
  summary(`### Publish result ${expectVersion}\n\n${table}`);

  for (const row of rows) {
    console.log(
      `${row.name.padEnd(40)} ${row.status.padEnd(22)} ${row.detail}`
    );
  }

  const summaryLine = formatResultCounts(rows);

  console.log(summaryLine);

  if (resultHasIncompleteRows(rows)) {
    fail([`publish result: ${summaryLine}`]);
  }
}

const [command, ...argv] = process.argv.slice(2);
const commands = {
  "npm-version": npmVersion,
  inputs: checkInputs,
  "assert-release": checkRelease,
  trust,
  "pack-list": () => packList(argv),
  list: () => listPackages(argv),
  "record-publish": () => recordPublish(argv),
  wait: () => wait(argv),
  result,
};

if (!Object.hasOwn(commands, command ?? "")) {
  usageFail(
    `usage: node scripts/release-npm.mjs ${Object.keys(commands).join(" | ")}`
  );
}

await commands[command]();

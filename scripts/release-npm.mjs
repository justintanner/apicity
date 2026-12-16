#!/usr/bin/env node

/**
 * The checks `.github/workflows/release.yml` runs around its publish
 * commands (npm plan ac-ekwifd, section A; ac-0hjvkl). The publish commands
 * themselves stay in release.yml: npm validates the dispatched workflow's
 * file name, so they must sit in that file (plan fact F11).
 *
 *   node scripts/release-npm.mjs npm-version      npm on PATH is >= 11.5.1
 *   node scripts/release-npm.mjs inputs           the dispatch inputs
 *   node scripts/release-npm.mjs assert-release   github.sha and versions
 *   node scripts/release-npm.mjs trust            registry + token exchange
 *   node scripts/release-npm.mjs wait --exclude <name> | --only <name>
 *   node scripts/release-npm.mjs result           published/skipped/failed
 *
 * Inputs arrive through the environment only: MODE, EXPECT_SHA,
 * EXPECT_VERSION, PACKAGES, plus GitHub's own GITHUB_SHA, GITHUB_REF,
 * GITHUB_WORKSPACE, GITHUB_STEP_SUMMARY and the two ACTIONS_ID_TOKEN_*
 * variables. It is meant for the workflow runner; run anywhere else, `trust`
 * finds no ID-token variables and reports every exchange as unproven.
 *
 * No token is ever printed or written. The GitHub ID token and the npm token
 * an exchange returns stay in local variables; a row records only HTTP
 * statuses and a redacted message.
 */

import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import {
  TRUST_TABLE_FILE,
  TRUST_TABLE_SCHEMA,
  TRUST_VERDICT,
  classifyTrustRow,
  renderTrustRows,
} from "./lib/check-npm-trust.mjs";
import {
  MIN_NPM_VERSION,
  RELEASE_OUTPUT_DIR,
  assertRelease,
  exchangeUrl,
  idTokenRequestUrl,
  npmVersionOk,
  packumentUrl,
  readPublishablePackages,
  redact,
  renderMarkdownTable,
  selectWaitPackages,
  summarizeResult,
  validateInputs,
  versionUrl,
} from "./lib/release-npm.mjs";

const REQUEST_TIMEOUT_MS = 30_000;
const POLL_MS = 20_000;
const WAIT_MINUTES = 30;
const RESULT_WAIT_MINUTES = 2;

const env = process.env;
const root = env.GITHUB_WORKSPACE || process.cwd();
const outputDir = join(root, RELEASE_OUTPUT_DIR);

function fail(lines) {
  for (const line of lines) {
    console.log(`::error::${line}`);
  }
  process.exit(1);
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

function writeOutput(file, value) {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, file), `${JSON.stringify(value, null, 2)}\n`);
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

  const result = assertRelease({
    githubSha: env.GITHUB_SHA,
    expectSha,
    expectVersion,
    packages: readPublishablePackages(root),
  });

  if (!result.ok) {
    fail(result.lines);
  }

  if (expectSha) {
    console.log(`github.sha is ${expectSha}`);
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

async function result() {
  const { expectVersion } = checkedInputs();
  const snapshot = JSON.parse(
    readFileSync(join(outputDir, TRUST_TABLE_FILE), "utf8")
  ).rows;
  const candidates = snapshot
    .filter((row) => row.hasVersion !== true)
    .map((row) => row.name);
  const visible = await pollVisible(
    candidates,
    expectVersion,
    RESULT_WAIT_MINUTES
  );
  const rows = summarizeResult({ snapshot, visible });

  writeOutput("result.json", {
    schema: 1,
    sha: env.GITHUB_SHA ?? "",
    version: expectVersion,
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
      `${row.name.padEnd(40)} ${row.status.padEnd(10)} ${row.detail}`
    );
  }

  const counts = ["published", "skipped", "failed"].map(
    (status) =>
      `${rows.filter((row) => row.status === status).length} ${status}`
  );

  console.log(counts.join(", "));

  if (rows.some((row) => row.status === "failed")) {
    fail([`publish result: ${counts.join(", ")}`]);
  }
}

const [command, ...argv] = process.argv.slice(2);
const commands = {
  "npm-version": npmVersion,
  inputs: checkInputs,
  "assert-release": checkRelease,
  trust,
  wait: () => wait(argv),
  result,
};

if (!Object.hasOwn(commands, command ?? "")) {
  console.error(
    `usage: node scripts/release-npm.mjs ${Object.keys(commands).join(" | ")}`
  );
  process.exit(64);
}

await commands[command]();

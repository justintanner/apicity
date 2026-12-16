/**
 * Pure verdicts for the npm trusted-publisher check (npm plan ac-ekwifd,
 * sections A and J; ac-0hjvkl).
 *
 * Two callers share this module:
 *
 * - `scripts/release-npm.mjs trust`, inside `.github/workflows/release.yml`,
 *   asks two questions per package, whether the registry has it and whether
 *   the OIDC token exchange answers 201, classifies the two HTTP statuses
 *   with `classifyTrustRow`, and writes the table `release-npm/trust.json`.
 * - `scripts/check-npm-trust.mjs`, on the box, dispatches that workflow in
 *   `preflight` mode, waits, downloads the table and turns it into one exit
 *   code with `classifyTrustRun`. It re-derives every verdict from the raw
 *   statuses instead of trusting the verdict column the run wrote.
 *
 * This module does no I/O: no network, no process, no file. A table row
 * holds statuses and a short detail, never a token.
 */

export const RELEASE_WORKFLOW = "release.yml";
export const RELEASE_REF = "stable";
export const TRUST_ARTIFACT = "release-npm";
export const TRUST_TABLE_FILE = "trust.json";
export const TRUST_TABLE_SCHEMA = 1;
export const TRUST_TABLE_MODE = "preflight";
export const TRUST_TABLE_REF = "refs/heads/stable";

/** A published name this repository can own: `@apicity/<lowercase-kebab>`. */
export const PACKAGE_NAME_PATTERN = /^@apicity\/[a-z0-9][a-z0-9-]{0,63}$/;

/** At most this many names in one `packages` input. */
export const MAX_PACKAGES = 100;

export const TRUST_VERDICT = Object.freeze({
  OK: "ok",
  NO_PUBLISHER: "no-publisher",
  NOT_ON_NPM: "not-on-npm",
  UNREACHABLE: "unreachable",
});

export const TRUST_EXIT = Object.freeze({
  OK: 0,
  NO_PUBLISHER: 1,
  UNREACHABLE: 2,
  NOT_ON_NPM: 3,
  USAGE: 64,
});

/** Exchange statuses that mean npm answered and refused this workflow. */
const REFUSED_EXCHANGE = new Set([400, 401, 403, 404]);

/**
 * One package's verdict from its two HTTP answers. `registry` is the status
 * of `GET /<name>`, `exchange` the status of
 * `POST /-/npm/v1/oidc/token/exchange/package/<name>`; either is null when no
 * answer came back.
 *
 * Only a registry 404 means "not on npm", and only a refused exchange of a
 * package the registry has means "no working publisher". Anything else that
 * is not a 201 (no answer, a 5xx, a 429) is unproven: an outage must never
 * be reported as a missing publisher.
 */
export function classifyTrustRow({ registry, exchange }) {
  if (registry === 404) {
    return TRUST_VERDICT.NOT_ON_NPM;
  }

  if (registry !== 200) {
    return TRUST_VERDICT.UNREACHABLE;
  }

  if (exchange === 201) {
    return TRUST_VERDICT.OK;
  }

  if (REFUSED_EXCHANGE.has(exchange)) {
    return TRUST_VERDICT.NO_PUBLISHER;
  }

  return TRUST_VERDICT.UNREACHABLE;
}

/**
 * One exit code for many verdicts. A definite finding outranks an unproven
 * one: a package npm has but this workflow cannot publish (1), then a
 * package npm does not have yet (3), then anything unproven (2). An empty
 * list proves nothing, so it is 2 as well.
 */
export function exitCodeForVerdicts(verdicts) {
  if (verdicts.length === 0) {
    return TRUST_EXIT.UNREACHABLE;
  }

  if (verdicts.includes(TRUST_VERDICT.NO_PUBLISHER)) {
    return TRUST_EXIT.NO_PUBLISHER;
  }

  if (verdicts.includes(TRUST_VERDICT.NOT_ON_NPM)) {
    return TRUST_EXIT.NOT_ON_NPM;
  }

  if (verdicts.every((verdict) => verdict === TRUST_VERDICT.OK)) {
    return TRUST_EXIT.OK;
  }

  return TRUST_EXIT.UNREACHABLE;
}

/**
 * Split a `packages` value (space- or newline-separated names) and check
 * every name. Returns the names in order, or the errors.
 */
export function parsePackageList(value) {
  const names = String(value ?? "")
    .split(/\s+/)
    .filter((name) => name !== "");
  const errors = [];

  for (const name of names) {
    if (!PACKAGE_NAME_PATTERN.test(name)) {
      errors.push(
        `not an @apicity package name: ${JSON.stringify(name.slice(0, 80))}`
      );
    }
  }

  const duplicates = names.filter(
    (name, index) => names.indexOf(name) !== index
  );

  for (const name of new Set(duplicates)) {
    errors.push(`named twice: ${name}`);
  }

  if (names.length > MAX_PACKAGES) {
    errors.push(`${names.length} names; at most ${MAX_PACKAGES}`);
  }

  return errors.length === 0 ? { ok: true, names } : { ok: false, errors };
}

/**
 * Arguments of `pnpm run check:npm-trust`: package names, and
 * `--timeout-minutes <n>` for the wait (default 20).
 */
export function parseCheckArgs(argv) {
  const names = [];
  let timeoutMinutes = 20;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      return { help: true };
    }

    if (arg === "--timeout-minutes" || arg.startsWith("--timeout-minutes=")) {
      const raw = arg.startsWith("--timeout-minutes=")
        ? arg.slice("--timeout-minutes=".length)
        : argv[++index];
      const value =
        typeof raw === "string" && /^[1-9]\d*$/.test(raw)
          ? Number(raw)
          : Number.NaN;

      if (!Number.isInteger(value) || value < 1 || value > 120) {
        return {
          error: `--timeout-minutes takes a whole number from 1 to 120, got ${JSON.stringify(raw ?? "")}`,
        };
      }

      timeoutMinutes = value;
      continue;
    }

    if (arg.startsWith("-")) {
      return { error: `unknown option ${JSON.stringify(arg)}` };
    }

    names.push(arg);
  }

  const parsed = parsePackageList(names.join(" "));

  if (!parsed.ok) {
    return { error: parsed.errors.join("; ") };
  }

  return { names: parsed.names, timeoutMinutes };
}

/**
 * The run id and URL from what `gh workflow run` printed. gh prints the
 * created run's URL when the API returns it.
 */
export function parseRunUrl(text) {
  const match =
    /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/(\d+)/.exec(
      String(text ?? "")
    );

  return match ? { runId: match[1], url: match[0] } : null;
}

function isStatus(value) {
  return value === null || (Number.isInteger(value) && value >= 100);
}

/**
 * Read `trust.json` text into `{ mode, ref, rows }`, or null when it is not
 * a preflight table on `refs/heads/stable` that this module wrote. A
 * malformed or mismatched table proves nothing.
 */
export function parseTrustTable(text) {
  let table;

  try {
    table = JSON.parse(text);
  } catch {
    return null;
  }

  if (
    table === null ||
    typeof table !== "object" ||
    table.schema !== TRUST_TABLE_SCHEMA ||
    table.mode !== TRUST_TABLE_MODE ||
    table.ref !== TRUST_TABLE_REF ||
    !Array.isArray(table.rows)
  ) {
    return null;
  }

  const rows = [];

  for (const row of table.rows) {
    if (
      row === null ||
      typeof row !== "object" ||
      typeof row.name !== "string" ||
      !PACKAGE_NAME_PATTERN.test(row.name) ||
      !isStatus(row.registry) ||
      !isStatus(row.exchange)
    ) {
      return null;
    }

    rows.push({
      name: row.name,
      registry: row.registry,
      exchange: row.exchange,
      detail: typeof row.detail === "string" ? row.detail.slice(0, 200) : "",
    });
  }

  return { mode: table.mode, ref: table.ref, rows };
}

function pad(value, width) {
  return String(value).padEnd(width);
}

/** A fixed-width text table: package, registry, exchange, verdict, detail. */
export function renderTrustRows(rows) {
  const width = Math.max(7, ...rows.map((row) => row.name.length));
  const lines = [
    `${pad("package", width)}  registry  exchange  verdict       detail`,
  ];

  for (const row of rows) {
    lines.push(
      `${pad(row.name, width)}  ${pad(row.registry ?? "-", 8)}  ${pad(row.exchange ?? "-", 8)}  ${pad(row.verdict, 12)}  ${row.detail ?? ""}`.trimEnd()
    );
  }

  return lines;
}

const REMEDY = {
  [TRUST_EXIT.NO_PUBLISHER]: [
    "no-publisher: npm has the package, but no trusted publisher accepts this",
    `  workflow (${RELEASE_WORKFLOW}, environment npm-publish). Add or repair it on`,
    "  npmjs.com (npm plan ac-ekwifd, section B) before a release publishes it.",
  ],
  [TRUST_EXIT.NOT_ON_NPM]: [
    "not-on-npm: npm does not have the package yet, so it cannot have a trusted",
    "  publisher. A new package needs its first version and its publisher before",
    "  a release (npm plan ac-ekwifd, section C).",
  ],
  [TRUST_EXIT.UNREACHABLE]: [
    "unproven: GitHub or the registry did not give an answer this check can",
    "  use. This is not evidence that a publisher is missing. Retry.",
  ],
};

function verdictName(exitCode) {
  return (
    {
      [TRUST_EXIT.OK]: "ok",
      [TRUST_EXIT.NO_PUBLISHER]: "no-publisher",
      [TRUST_EXIT.UNREACHABLE]: "unproven",
      [TRUST_EXIT.NOT_ON_NPM]: "not-on-npm",
    }[exitCode] ?? "unproven"
  );
}

function unproven(lines) {
  return {
    exitCode: TRUST_EXIT.UNREACHABLE,
    verdict: verdictName(TRUST_EXIT.UNREACHABLE),
    rows: [],
    lines: [...lines, ...REMEDY[TRUST_EXIT.UNREACHABLE]],
  };
}

/**
 * Map what the box learned about one preflight run onto one exit code.
 *
 * - `requested`: the names the box asked about.
 * - `dispatch`: `{ ok: true, runId, url }` or `{ ok: false, reason }`.
 * - `run`: the run's final `{ status, conclusion }`, or null when it was
 *   never read; `timedOut` when the wait ended first.
 * - `table`: `parseTrustTable`'s result, or null when the artifact was
 *   missing or unreadable.
 *
 * Exit 0 only when every requested package has a row, every row is ok and
 * the run concluded success.
 */
export function classifyTrustRun({ requested, dispatch, run, table }) {
  if (!Array.isArray(requested) || requested.length === 0) {
    return unproven([
      "no public @apicity packages were requested; cannot prove trusted publishers.",
    ]);
  }

  if (!dispatch || dispatch.ok !== true) {
    return unproven([
      `could not dispatch ${RELEASE_WORKFLOW} (mode=preflight) on ${RELEASE_REF}: ${dispatch?.reason ?? "no answer"}`,
    ]);
  }

  const where = `run ${dispatch.url}`;

  if (!run || run.status !== "completed") {
    return unproven([
      `${where} did not complete within the wait (status ${run?.status ?? "unknown"}).`,
    ]);
  }

  if (!table) {
    return unproven([
      `${where} concluded ${run.conclusion ?? "unknown"} without a readable ${TRUST_ARTIFACT}/${TRUST_TABLE_FILE}.`,
    ]);
  }

  if (table.mode !== TRUST_TABLE_MODE || table.ref !== TRUST_TABLE_REF) {
    return unproven([
      `${where} produced a trust table for mode=${JSON.stringify(table.mode ?? null)}, ref=${JSON.stringify(table.ref ?? null)}, not ${TRUST_TABLE_MODE} on ${TRUST_TABLE_REF}.`,
    ]);
  }

  const rows = table.rows.map((row) => ({
    ...row,
    verdict: classifyTrustRow(row),
  }));
  const seen = new Set(rows.map((row) => row.name));

  for (const name of requested) {
    if (!seen.has(name)) {
      rows.push({
        name,
        registry: null,
        exchange: null,
        verdict: TRUST_VERDICT.UNREACHABLE,
        detail: "missing from the run's table",
      });
    }
  }

  let exitCode = exitCodeForVerdicts(rows.map((row) => row.verdict));
  const lines = [`check:npm-trust: ${where} concluded ${run.conclusion}.`];

  lines.push(...renderTrustRows(rows));

  const counts = Object.values(TRUST_VERDICT)
    .map((verdict) => [
      verdict,
      rows.filter((row) => row.verdict === verdict).length,
    ])
    .filter(([, count]) => count > 0)
    .map(([verdict, count]) => `${count} ${verdict}`);

  lines.push(`${rows.length} packages: ${counts.join(", ")}.`);

  if (exitCode === TRUST_EXIT.OK && run.conclusion !== "success") {
    exitCode = TRUST_EXIT.UNREACHABLE;
    lines.push(
      `Every row is ok, but the run concluded ${run.conclusion}: the result is not proven.`
    );
  }

  if (exitCode === TRUST_EXIT.OK) {
    lines.push(
      `ok: every package is on npm and its token exchange answered 201 in ${RELEASE_WORKFLOW} on ${RELEASE_REF}.`
    );
  } else {
    lines.push(...REMEDY[exitCode]);
  }

  return { exitCode, verdict: verdictName(exitCode), rows, lines };
}

/**
 * Orchestrate one `check:npm-trust` execution with injectable I/O and clock.
 *
 * - An empty `requested` list fails closed (exit 2) without dispatching.
 * - The wait `deadline` starts AFTER `dispatch()` returns, so a slow
 *   `gh workflow run` call does not eat into the polling budget.
 *
 * @param {{
 *   requested: string[],
 *   timeoutMinutes: number,
 *   dispatch: (names: string[]) => Promise<{ ok: boolean, runId?: string, url?: string, reason?: string }>,
 *   waitForRun: (runId: string, deadline: number) => Promise<{ status?: string, conclusion?: string | null, timedOut?: boolean } | null>,
 *   downloadTable: (runId: string) => Promise<{ mode?: string, ref?: string, rows: Array<{ name: string, registry: number | null, exchange: number | null, detail?: string }> } | null>,
 *   now?: () => number,
 * }} options
 */
export async function runTrustCheck({
  requested,
  timeoutMinutes,
  dispatch,
  waitForRun,
  downloadTable,
  now = Date.now,
}) {
  if (!Array.isArray(requested) || requested.length === 0) {
    return classifyTrustRun({
      requested: [],
      dispatch: null,
      run: null,
      table: null,
    });
  }

  const dispatched = await dispatch(requested);
  const deadline = dispatched?.ok ? now() + timeoutMinutes * 60_000 : 0;
  const run = dispatched?.ok
    ? await waitForRun(dispatched.runId, deadline)
    : null;
  const table =
    run?.status === "completed" ? await downloadTable(dispatched.runId) : null;

  return classifyTrustRun({
    requested,
    dispatch: dispatched,
    run,
    table,
  });
}

export function renderTrustMessage(result) {
  return result.lines.join("\n");
}

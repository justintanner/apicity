#!/usr/bin/env node
/**
 * Refresh the frontier snapshots from their leaderboard pages.
 *
 *   pnpm run fetch:frontier                    # every type
 *   pnpm run fetch:frontier -- i2v v2v         # only these types
 *   pnpm run fetch:frontier -- --dry-run       # print the changes, write nothing
 *
 * For each requested type this downloads the `sourceUrl` that
 * `scripts/frontier/catalog.json` gives it, reads the top 10 with the
 * catalog's `parser`, and rewrites `scripts/frontier/<type>/leaderboard.json`
 * and `endpoints.json`. A model new to the board gets an empty endpoint list
 * to fill in by hand; a model that left takes its endpoints with it. `r2v`
 * has no page: it is re-derived from the `t2v` and `i2v` snapshots whenever
 * either is refreshed or when it is requested by name.
 *
 * A type with no directory yet is skipped by a full run. Naming it starts
 * its snapshot from the catalog, with a methodology sentence for its metric
 * to review before committing.
 *
 * This is a routine a person runs. The build, the tests and CI never download
 * a leaderboard. Afterwards run `pnpm run gen:frontier` and `pnpm run doc-gen`.
 *
 * Exit 0 on success, 1 when a page could not be fetched, parsed or validated
 * (nothing is written for that run), 2 on a usage error.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import prettier from "prettier";

import {
  deriveEntries,
  pageLeaderboardIds,
  parseLeaderboard,
  reconcileEndpointMap,
  refreshedSnapshot,
} from "./lib/frontier-leaderboard-parse.mjs";
import {
  endpointMapProblems,
  FRONTIER_DIR,
  loadCatalog,
  snapshotProblems,
} from "./lib/frontier-models.mjs";

const USER_AGENT = "Mozilla/5.0 (compatible; frontier-leaderboard-refresh)";
const TIMEOUT_MS = 60_000;

/** A new snapshot's methodology, by metric, until a person rewrites it. */
const STARTING_METHODOLOGY = {
  elo: "Elo from blind pairwise comparisons in the Artificial Analysis arena.",
  wer: "Word error rate (%) across the Artificial Analysis transcription datasets; lower is better.",
  index:
    "Composite 0-100 index from Artificial Analysis evaluations; higher is better.",
};

class UsageError extends Error {}

function typePath(type, file) {
  return path.join(FRONTIER_DIR, type, file);
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function hasSnapshot(type) {
  return existsSync(typePath(type, "leaderboard.json"));
}

function readType(type) {
  return {
    snapshot: readJson(typePath(type, "leaderboard.json")),
    endpointMap: readJson(typePath(type, "endpoints.json")),
  };
}

/** An empty snapshot for a type with no directory yet. */
function startingType(item) {
  return {
    snapshot: {
      leaderboardId: item.leaderboardId,
      sourceUrl: item.sourceUrl,
      capturedOn: "",
      methodology: STARTING_METHODOLOGY[item.metric.key],
      entries: [],
    },
    endpointMap: {},
  };
}

async function downloadPage(url) {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "text/html" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.text();
}

/** The page must still carry the catalog's `pageMarker` or leaderboard id. */
function assertIdentity(item, html) {
  const marker = item.pageMarker ?? item.leaderboardId;
  if (html.includes(marker)) return;
  const found = pageLeaderboardIds(html).join(", ") || "none";
  throw new Error(
    `${item.type}: ${item.sourceUrl} no longer names ${marker} (found: ${found}). Update scripts/frontier/catalog.json and the snapshot's leaderboardId, then rerun.`
  );
}

function assertValid(item, snapshot, endpointMap) {
  const problems = [
    ...snapshotProblems(snapshot, item.metric),
    ...endpointMapProblems(snapshot, endpointMap),
  ];
  if (problems.length > 0) {
    throw new Error(`${item.type}: ${problems.join("; ")}`);
  }
}

function buildUpdate(item, previous, entries, capturedOn, notes = []) {
  const snapshot = refreshedSnapshot(previous.snapshot, entries, capturedOn);
  const { map, added, dropped } = reconcileEndpointMap(
    previous.endpointMap,
    entries
  );
  assertValid(item, snapshot, map);
  return {
    type: item.type,
    metric: item.metric,
    previous,
    snapshot,
    endpointMap: map,
    added,
    dropped,
    notes,
  };
}

async function fetchUpdate(item, capturedOn) {
  const html = await downloadPage(item.sourceUrl);
  assertIdentity(item, html);
  const entries = parseLeaderboard(item.parser, html);
  const starting = !hasSnapshot(item.type);
  const previous = starting ? startingType(item) : readType(item.type);
  const notes = starting
    ? [
        `new snapshot: review its methodology in scripts/frontier/${item.type}/leaderboard.json`,
      ]
    : [];
  return buildUpdate(item, previous, entries, capturedOn, notes);
}

function sourceEntries(leaderboardId, catalog, updates) {
  const item = catalog.find((entry) => entry.leaderboardId === leaderboardId);
  if (item === undefined) {
    throw new Error(`derived source ${leaderboardId} is not in the catalog`);
  }
  const update = updates.find((candidate) => candidate.type === item.type);
  return (update ?? readType(item.type)).snapshot.entries;
}

function deriveUpdate(item, catalog, updates, capturedOn) {
  const previous = readType(item.type);
  const sources = previous.snapshot.sources.map((leaderboardId) =>
    sourceEntries(leaderboardId, catalog, updates)
  );
  const { entries, unmapped } = deriveEntries(sources, previous.endpointMap);
  const notes =
    unmapped.length > 0
      ? [
          `source models with no ${item.type} endpoint mapped (add one to endpoints.json and rerun \`fetch:frontier -- ${item.type}\` if apicity serves it): ${unmapped.join(", ")}`,
        ]
      : [];
  return buildUpdate(item, previous, entries, capturedOn, notes);
}

/** An entry's score: its Elo on an Elo board, else its `score`. */
function scoreOf(entry) {
  return entry.elo ?? entry.score;
}

function entryLine(entry) {
  return `${entry.rank}. ${entry.model} (${entry.creator}) ${scoreOf(entry)}`;
}

function describeUpdate(update) {
  const before = new Map(
    update.previous.snapshot.entries.map((entry) => [entry.model, entry])
  );
  const label = update.metric.label;
  const rows = update.snapshot.entries.map((entry) => {
    const old = before.get(entry.model);
    if (old === undefined) return `  ${entryLine(entry)}  [new]`;
    const moved = old.rank === entry.rank ? "" : `  [was #${old.rank}]`;
    const score =
      scoreOf(old) === scoreOf(entry) ? "" : `  [${label} was ${scoreOf(old)}]`;
    return `  ${entryLine(entry)}${moved}${score}`;
  });
  const lines = [`${update.type} (${update.snapshot.capturedOn})`, ...rows];
  if (update.added.length > 0) {
    lines.push(`  needs endpoints: ${update.added.join(", ")}`);
  }
  if (update.dropped.length > 0) {
    lines.push(`  left the board: ${update.dropped.join(", ")}`);
  }
  return [...lines, ...update.notes.map((note) => `  note: ${note}`)].join(
    "\n"
  );
}

async function writeJson(filePath, value) {
  const options = await prettier.resolveConfig(filePath);
  const text = await prettier.format(JSON.stringify(value, null, 2), {
    ...options,
    filepath: filePath,
  });
  writeFileSync(filePath, text);
}

async function writeUpdate(update) {
  mkdirSync(path.join(FRONTIER_DIR, update.type), { recursive: true });
  await writeJson(typePath(update.type, "leaderboard.json"), update.snapshot);
  await writeJson(typePath(update.type, "endpoints.json"), update.endpointMap);
}

function selectTypes(requested, catalog) {
  const known = catalog.map((item) => item.type);
  const unknown = requested.filter((type) => !known.includes(type));
  if (unknown.length > 0) {
    throw new UsageError(
      `unknown type ${unknown.join(", ")}; choose from ${known.join(", ")}`
    );
  }
  return requested.length === 0 ? known : requested;
}

function needsDerive(item, selected, catalog) {
  if (selected.includes(item.type)) return true;
  const sources = readType(item.type).snapshot.sources;
  return catalog.some(
    (entry) =>
      selected.includes(entry.type) && sources.includes(entry.leaderboardId)
  );
}

async function collectUpdates(selected, named, catalog, capturedOn) {
  const fetched = [];
  for (const item of catalog) {
    if (item.derived || !selected.includes(item.type)) continue;
    if (!named && !hasSnapshot(item.type)) {
      console.error(
        `skipping ${item.type}: no snapshot yet (run \`fetch:frontier -- ${item.type}\` to start one)`
      );
      continue;
    }
    console.error(`fetching ${item.type} ${item.sourceUrl}`);
    fetched.push(await fetchUpdate(item, capturedOn));
  }
  const derived = catalog
    .filter((item) => item.derived && needsDerive(item, selected, catalog))
    .map((item) => deriveUpdate(item, catalog, fetched, capturedOn));
  return [...fetched, ...derived];
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { "dry-run": { type: "boolean", default: false } },
    allowPositionals: true,
  });
  const catalog = loadCatalog();
  const selected = selectTypes(positionals, catalog);
  const capturedOn = new Date().toISOString().slice(0, 10);
  const updates = await collectUpdates(
    selected,
    positionals.length > 0,
    catalog,
    capturedOn
  );
  console.log(updates.map(describeUpdate).join("\n\n"));
  if (values["dry-run"]) {
    console.log("\ndry run: nothing written");
    return;
  }
  for (const update of updates) {
    await writeUpdate(update);
  }
  console.log(
    "\nwrote scripts/frontier. Fill in any empty endpoint lists, then run `pnpm run gen:frontier` and `pnpm run doc-gen`."
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(error instanceof UsageError ? 2 : 1);
});

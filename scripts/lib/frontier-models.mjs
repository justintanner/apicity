/**
 * Checked-in frontier leaderboards, one directory per task type.
 *
 * The catalog and the per-type snapshots are hand-maintained JSON. This
 * module renders them into the cost registry and docs/frontier.md. It never
 * downloads a leaderboard or a price. The price column is the bundled
 * `@apicity/cost` table and the score column `formatFrontierScore`, both
 * read by scripts/lib/frontier-price-catalog.ts.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";

import { LEADERBOARD_PARSERS } from "./frontier-leaderboard-parse.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Repository root, resolved from this module's own location. */
export const REPO_ROOT = path.resolve(HERE, "..", "..");

export const FRONTIER_DIR = path.join(REPO_ROOT, "scripts", "frontier");

export const CATALOG_PATH = path.join(FRONTIER_DIR, "catalog.json");

export const DOCS_PATH = path.join(REPO_ROOT, "docs", "frontier.md");

export const FRONTIER_DATA_PATH = path.join(
  REPO_ROOT,
  "packages",
  "provider",
  "cost",
  "src",
  "frontier",
  "data.ts"
);

export const ENDPOINT_DOCS_PATH = path.join(
  REPO_ROOT,
  "scripts",
  "endpoint-docs.tsv"
);

/**
 * @typedef {{
 *   key: "elo" | "wer" | "index",
 *   label: string,
 *   unit?: "%",
 *   higherIsBetter: boolean,
 * }} FrontierMetricShape
 */

/**
 * How a board scores its models. Elo and the index rank highest first; a
 * word error rate ranks lowest first. `@apicity/cost` declares the same
 * shape as `FrontierMetric`.
 *
 * @type {Record<"elo" | "wer" | "index", FrontierMetricShape>}
 */
export const FRONTIER_METRICS = {
  elo: { key: "elo", label: "Elo", higherIsBetter: true },
  wer: { key: "wer", label: "WER (%)", unit: "%", higherIsBetter: false },
  index: { key: "index", label: "Index", higherIsBetter: true },
};

const ELO = FRONTIER_METRICS.elo;
const WER = FRONTIER_METRICS.wer;
const INDEX = FRONTIER_METRICS.index;

/**
 * Closed type list. Names, aliases and metrics are pinned; URLs, parsers and
 * page markers stay in the JSON.
 */
export const TYPE_IDENTITY = [
  {
    type: "t2i",
    name: "text-to-image",
    aliases: [],
    derived: false,
    metric: ELO,
  },
  {
    type: "i2i",
    name: "image-to-image",
    aliases: ["image-editing"],
    derived: false,
    metric: ELO,
  },
  {
    type: "t2v",
    name: "text-to-video",
    aliases: [],
    derived: false,
    metric: ELO,
  },
  {
    type: "i2v",
    name: "image-to-video",
    aliases: [],
    derived: false,
    metric: ELO,
  },
  {
    type: "v2v",
    name: "video-to-video",
    aliases: ["video-editing"],
    derived: false,
    metric: ELO,
  },
  {
    type: "r2v",
    name: "reference-to-video",
    aliases: [],
    derived: true,
    metric: ELO,
  },
  {
    type: "stt",
    name: "speech-to-text",
    aliases: ["asr", "stt-non-streaming"],
    derived: false,
    metric: WER,
  },
  {
    type: "stt-streaming",
    name: "speech-to-text-streaming",
    aliases: ["asr-streaming", "streaming-stt"],
    derived: false,
    metric: WER,
  },
  {
    type: "tts",
    name: "text-to-speech",
    aliases: ["tts-provider-voice", "speech-arena"],
    derived: false,
    metric: ELO,
  },
  {
    type: "tts-clone",
    name: "text-to-speech-controlled-voice",
    aliases: ["voice-cloning", "controlled-voice", "tts-controlled-voice"],
    derived: false,
    metric: ELO,
  },
  {
    type: "s2s",
    name: "speech-to-speech",
    aliases: ["realtime-voice", "sts"],
    derived: false,
    metric: INDEX,
  },
  {
    type: "music-vocal",
    name: "music-generation-vocal",
    aliases: ["music", "t2m", "music-vocals"],
    derived: false,
    metric: ELO,
  },
  {
    type: "music-instrumental",
    name: "music-generation-instrumental",
    aliases: ["instrumental", "music-inst"],
    derived: false,
    metric: ELO,
  },
];

export const COVERAGE_SENTENCE =
  "Coverage policy (2026-10-22): each type lists the top 10 of its " +
  "Artificial Analysis leaderboard; reference-to-video is derived because " +
  "no leaderboard exists.";

/**
 * How docs/frontier.md says each metric ranks, in the sentence under the
 * coverage policy. A new metric key needs its phrase here.
 *
 * @type {Record<"elo" | "wer" | "index", string>}
 */
const METRIC_RANKING_PHRASES = {
  elo: "Elo, highest first",
  wer: "word error rate, lowest first",
  index: "a 0-100 index, highest first",
};

const MAX_RANKS = 10;
const PROSE_WIDTH = 80;
const UNMAPPED_LABEL = "not yet in apicity";
const NO_DATA_LABEL = "no data yet";

/**
 * A dedicated leaf's path or URL has to carry one of these. `exclude` is
 * removed before the match so `edit` does not count `editVideo`.
 */
export const TYPE_KEYWORDS = {
  t2i: { include: ["text-to-image", "textToImage"], exclude: [] },
  i2i: {
    include: ["edit", "image-to-image", "imageToImage", "instructEdit"],
    exclude: ["editVideo"],
  },
  t2v: { include: ["text-to-video", "textToVideo"], exclude: [] },
  i2v: { include: ["image-to-video", "imageToVideo"], exclude: [] },
  v2v: {
    include: [
      "edit-video",
      "editVideo",
      "video-to-video",
      "videoToVideo",
      "transformation",
    ],
    exclude: [],
  },
  r2v: {
    include: ["reference-to-video", "referenceToVideo"],
    exclude: [],
  },
  stt: {
    include: [
      "speech-to-text",
      "speechToText",
      "transcriptions",
      "transcribe",
      "stt",
    ],
    exclude: [],
  },
  "stt-streaming": {
    include: [
      "speech-to-text",
      "speechToText",
      "transcriptions",
      "transcribe",
      "stt",
      "realtime",
    ],
    exclude: [],
  },
  tts: {
    include: ["text-to-speech", "textToSpeech", "audio/speech", "tts"],
    exclude: [],
  },
  "tts-clone": {
    include: [
      "text-to-speech",
      "textToSpeech",
      "audio/speech",
      "tts",
      "voice",
      "Voice",
    ],
    exclude: [],
  },
  s2s: {
    include: ["speech-to-speech", "speechToSpeech", "realtime"],
    exclude: [],
  },
  "music-vocal": {
    include: ["music", "Music", "song", "lyria", "suno"],
    exclude: [],
  },
  "music-instrumental": {
    include: ["music", "Music", "song", "lyria", "suno", "instrumental"],
    exclude: [],
  },
};

const DATA_HEADER = `// Generated by pnpm run gen:frontier. Do not edit.
//
// The committed frontier registry, rendered from scripts/frontier.
// Regenerate with:
//
//   pnpm run gen:frontier
//
// \`pnpm run gen:frontier:check\` fails on drift and is wired into ci:local.`;

const VERBS = new Set(["get", "post", "put", "patch", "delete", "head"]);

const ENDPOINT_FIELDS = new Set([
  "provider",
  "dotPath",
  "modelId",
  "pricingKey",
  "adapter",
  "note",
  "transport",
]);

const TRANSPORTS = new Set(["http", "websocket"]);

const METRIC_FIELDS = new Set(["key", "label", "unit", "higherIsBetter"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`could not read ${filePath}: ${message}`);
  }
}

function sameList(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((item, index) => item === right[index])
  );
}

function wrapProse(text, width = PROSE_WIDTH) {
  const tokens = text.match(/\[[^\]]+\]\([^)]+\)|\S+/g) ?? [];
  const lines = [];
  let line = "";
  for (const token of tokens) {
    // A link longer than the width is one token. The comma after it must stay
    // on that link, or the next line starts with ", captured".
    const punctuation = /^[,.;:!?]+$/.test(token);
    if (line.length === 0) {
      line = token;
      continue;
    }
    if (punctuation) {
      line += token;
      continue;
    }
    if (line.length + 1 + token.length > width) {
      lines.push(line);
      line = token;
    } else {
      line += ` ${token}`;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines.join("\n");
}

export function textCarriesTypeKeyword(type, text) {
  const rule = TYPE_KEYWORDS[type];
  if (!rule || typeof text !== "string") return false;
  let haystack = text;
  for (const blocked of rule.exclude) {
    haystack = haystack.split(blocked).join("\0");
  }
  return rule.include.some((keyword) => haystack.includes(keyword));
}

export function loadCatalog(catalogPath = CATALOG_PATH) {
  return readJson(catalogPath);
}

export function loadEndpointDocRows(tsvPath = ENDPOINT_DOCS_PATH) {
  const lines = fs.readFileSync(tsvPath, "utf8").split("\n").filter(Boolean);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const [provider, dotPath, method, fullUrl, docsUrl] = lines[i].split("\t");
    rows.push({
      provider,
      dotPath,
      method,
      fullUrl,
      docsUrl: docsUrl ?? "",
    });
  }
  return rows;
}

/**
 * Concatenate a provider's TypeScript sources. The URL comment above each
 * factory leaf is the live endpoint record the comment lint already requires.
 */
export function providerSourceText(provider, repoRoot = REPO_ROOT) {
  const dir = path.join(repoRoot, "packages", "provider", provider, "src");
  const parts = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(child);
      } else if (entry.name.endsWith(".ts")) {
        parts.push(fs.readFileSync(child, "utf8"));
      }
    }
  };
  walk(dir);
  return parts.join("\n");
}

/**
 * True when `url` occurs in `source` and is not only a prefix of a longer
 * path (`…/videos` must not match `…/videos/upscale`).
 */
export function sourceHasExactUrl(source, url) {
  const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escaped}(?![A-Za-z0-9_./-])`).test(source);
}

/** Same key, label, unit and direction, and no other field. */
function sameMetric(left, right) {
  return (
    isObject(left) &&
    isObject(right) &&
    Object.keys(left).every((key) => METRIC_FIELDS.has(key)) &&
    left.key === right.key &&
    left.label === right.label &&
    left.unit === right.unit &&
    left.higherIsBetter === right.higherIsBetter
  );
}

export function catalogProblems(catalog) {
  const problems = [];
  if (!Array.isArray(catalog)) return ["catalog must be an array"];
  if (catalog.length !== TYPE_IDENTITY.length) {
    problems.push(
      `catalog must list ${TYPE_IDENTITY.length} types in FRONTIER_TYPES order`
    );
  }
  TYPE_IDENTITY.forEach((identity, index) => {
    const item = catalog[index];
    const where = `catalog[${index}]`;
    if (!isObject(item)) {
      problems.push(`${where} must be an object`);
      return;
    }
    if (item.type !== identity.type) {
      problems.push(`${where}.type must be ${identity.type}`);
    }
    if (item.name !== identity.name) {
      problems.push(`${where}.name must be ${identity.name}`);
    }
    if (item.derived !== identity.derived) {
      problems.push(`${where}.derived must be ${String(identity.derived)}`);
    }
    if (!sameList(item.aliases, identity.aliases)) {
      problems.push(
        `${where}.aliases must be ${JSON.stringify(identity.aliases)}`
      );
    }
    if (typeof item.leaderboardId !== "string") {
      problems.push(`${where}.leaderboardId must be a string`);
    } else if (!identity.derived && item.leaderboardId.trim() === "") {
      problems.push(`${where}.leaderboardId must be a non-empty string`);
    }
    if (typeof item.sourceUrl !== "string") {
      problems.push(`${where}.sourceUrl must be a string`);
    } else if (identity.derived) {
      if (item.sourceUrl !== "" && !item.sourceUrl.startsWith("https://")) {
        problems.push(`${where}.sourceUrl must be empty or an https URL`);
      }
    } else if (!item.sourceUrl.startsWith("https://")) {
      problems.push(`${where}.sourceUrl must be an https URL`);
    }
    if (!sameMetric(item.metric, identity.metric)) {
      problems.push(
        `${where}.metric must be ${JSON.stringify(identity.metric)}`
      );
    }
    // A derived type has no page, so it names no parser or page marker.
    if (identity.derived) {
      if (item.parser !== undefined || item.pageMarker !== undefined) {
        problems.push(`${where} is derived and names no parser or pageMarker`);
      }
    } else if (!Object.hasOwn(LEADERBOARD_PARSERS, item.parser ?? "")) {
      problems.push(
        `${where}.parser must be one of ${Object.keys(LEADERBOARD_PARSERS).join(", ")}`
      );
    }
    if (
      item.pageMarker !== undefined &&
      (typeof item.pageMarker !== "string" || item.pageMarker.trim() === "")
    ) {
      problems.push(`${where}.pageMarker must be a non-empty string`);
    }
  });
  return problems;
}

/**
 * Shape checks for one leaderboard.json.
 *
 * A derived snapshot (`derived: true`) names the leaderboards it re-ranks in
 * `sources` instead of a `leaderboardId`. `derivedProblems` checks its
 * entries against those boards.
 *
 * `metric` is the board's catalog metric. An Elo board's entries carry an
 * integer `elo` (and `score`, if given, equal to it). A `wer` or `index`
 * board's entries carry a `score` from 0 to 100 and no `elo`, best first:
 * WER rises down the ranks and the index falls.
 */
export function snapshotProblems(snapshot, metric = ELO) {
  const problems = [];
  if (!isObject(snapshot)) return ["snapshot must be an object"];
  if (snapshot.derived !== undefined && typeof snapshot.derived !== "boolean") {
    problems.push("snapshot.derived must be a boolean when present");
  }
  if (snapshot.derived === true) {
    if (snapshot.leaderboardId !== undefined) {
      problems.push(
        "a derived snapshot names its sources instead of a leaderboardId"
      );
    }
    if (
      !Array.isArray(snapshot.sources) ||
      snapshot.sources.length === 0 ||
      !snapshot.sources.every(
        (source) => typeof source === "string" && source.trim() !== ""
      )
    ) {
      problems.push("snapshot.sources must list the source leaderboard ids");
    } else if (new Set(snapshot.sources).size !== snapshot.sources.length) {
      problems.push("snapshot.sources lists a leaderboard twice");
    }
  } else {
    if (
      typeof snapshot.leaderboardId !== "string" ||
      snapshot.leaderboardId.trim() === ""
    ) {
      problems.push("snapshot.leaderboardId must be a non-empty string");
    }
    if (snapshot.sources !== undefined) {
      problems.push("snapshot.sources belongs to a derived snapshot");
    }
  }
  if (
    typeof snapshot.sourceUrl !== "string" ||
    !snapshot.sourceUrl.startsWith("https://")
  ) {
    problems.push("snapshot.sourceUrl must be an https URL");
  }
  if (
    typeof snapshot.capturedOn !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.capturedOn)
  ) {
    problems.push("snapshot.capturedOn must be YYYY-MM-DD");
  }
  if (
    typeof snapshot.methodology !== "string" ||
    snapshot.methodology.trim() === ""
  ) {
    problems.push("snapshot.methodology must be a non-empty string");
  }
  if (!Array.isArray(snapshot.entries) || snapshot.entries.length === 0) {
    problems.push("snapshot.entries must be a non-empty array");
    return problems;
  }
  if (snapshot.entries.length > MAX_RANKS) {
    problems.push(
      `snapshot.entries has ${snapshot.entries.length} rows; coverage is the top ${MAX_RANKS}`
    );
  }

  const seenRanks = new Set();
  const seenModels = new Set();
  snapshot.entries.forEach((entry, index) => {
    const where = `snapshot.entries[${index}]`;
    if (!isObject(entry)) {
      problems.push(`${where} must be an object`);
      return;
    }
    if (!Number.isInteger(entry.rank) || entry.rank < 1) {
      problems.push(`${where}.rank must be a positive integer`);
    } else if (seenRanks.has(entry.rank)) {
      problems.push(`${where}.rank ${entry.rank} is duplicated`);
    } else {
      seenRanks.add(entry.rank);
    }
    if (typeof entry.model !== "string" || entry.model.trim() === "") {
      problems.push(`${where}.model must be a non-empty string`);
    } else if (seenModels.has(entry.model)) {
      problems.push(
        `${where}.model ${JSON.stringify(entry.model)} is duplicated`
      );
    } else {
      seenModels.add(entry.model);
    }
    if (typeof entry.creator !== "string" || entry.creator.trim() === "") {
      problems.push(`${where}.creator must be a non-empty string`);
    }
    problems.push(...entryScoreProblems(entry, where, metric));
  });

  const count = snapshot.entries.length;
  let contiguous = true;
  for (let rank = 1; rank <= count; rank++) {
    if (!seenRanks.has(rank)) {
      problems.push(`snapshot ranks must be contiguous; missing ${rank}`);
      contiguous = false;
    }
  }
  for (const rank of seenRanks) {
    if (rank > count) {
      problems.push(
        `snapshot ranks must be contiguous 1..${count}; found ${rank}`
      );
      contiguous = false;
    }
  }
  if (contiguous && metric?.key !== "elo") {
    problems.push(...scoreOrderProblems(snapshot.entries, metric));
  }
  return problems;
}

function entryScoreProblems(entry, where, metric) {
  if (metric?.key === "elo") {
    if (!Number.isInteger(entry.elo))
      return [`${where}.elo must be an integer`];
    if (entry.score !== undefined && entry.score !== entry.elo) {
      return [`${where}.score must equal its elo on an Elo board`];
    }
    return [];
  }
  const problems = [];
  if (
    typeof entry.score !== "number" ||
    !Number.isFinite(entry.score) ||
    entry.score < 0 ||
    entry.score > 100
  ) {
    problems.push(`${where}.score must be a number from 0 to 100`);
  }
  if (entry.elo !== undefined) {
    problems.push(`${where}.elo belongs to an Elo board, not ${metric?.key}`);
  }
  return problems;
}

/** Best first: WER may not fall down the ranks, an index may not rise. */
function scoreOrderProblems(entries, metric) {
  const ranked = [...entries]
    .filter((entry) => typeof entry.score === "number")
    .sort((a, b) => a.rank - b.rank);
  const problems = [];
  for (let index = 1; index < ranked.length; index++) {
    const before = ranked[index - 1];
    const after = ranked[index];
    const worse = metric.higherIsBetter
      ? after.score > before.score
      : after.score < before.score;
    if (worse) {
      const order = metric.higherIsBetter ? "fall" : "rise";
      problems.push(
        `snapshot ${metric.key} scores must ${order} or hold from rank 1; rank ${after.rank} (${after.score}) beats rank ${before.rank} (${before.score})`
      );
    }
  }
  return problems;
}

/**
 * A derived list re-ranks the models of its source snapshots.
 *
 * Each entry has to come from a source and carry the better of its source
 * Elos, with the creator that board gives it; when a model has the same Elo
 * on both boards, the earlier source in `sources` supplies it. Entries run
 * from the best Elo down, and equal Elos keep source order, then source
 * rank. Every entry needs an endpoint: the list holds only models apicity
 * serves for the type.
 *
 * @param {object} snapshot the derived leaderboard.json
 * @param {Record<string, unknown>} endpointMap its endpoints.json
 * @param {Array<{ leaderboardId: string, entries: object[] }>} sources the
 *   source snapshots, in `snapshot.sources` order
 */
export function derivedProblems(snapshot, endpointMap, sources) {
  const problems = [];
  if (!isObject(snapshot) || !Array.isArray(snapshot.entries)) return problems;
  const best = new Map();
  sources.forEach((source, sourceIndex) => {
    const entries = Array.isArray(source?.entries) ? source.entries : [];
    for (const entry of entries) {
      if (!isObject(entry) || typeof entry.model !== "string") continue;
      const current = best.get(entry.model);
      if (current === undefined || entry.elo > current.elo) {
        best.set(entry.model, {
          elo: entry.elo,
          creator: entry.creator,
          board: source.leaderboardId,
          sourceIndex,
          rank: entry.rank,
        });
      }
    }
  });

  const ranked = [];
  snapshot.entries.forEach((entry, index) => {
    if (!isObject(entry) || typeof entry.model !== "string") return;
    const where = `snapshot.entries[${index}] ${JSON.stringify(entry.model)}`;
    const origin = best.get(entry.model);
    if (origin === undefined) {
      problems.push(`${where} is in no source snapshot`);
      return;
    }
    if (entry.elo !== origin.elo) {
      problems.push(
        `${where} elo must be ${origin.elo}, its better source Elo (${origin.board})`
      );
    }
    if (entry.creator !== origin.creator) {
      problems.push(
        `${where} creator must be ${JSON.stringify(origin.creator)}, as ${origin.board} gives it`
      );
    }
    const list = isObject(endpointMap) ? endpointMap[entry.model] : undefined;
    if (!Array.isArray(list) || list.length === 0) {
      problems.push(`${where} has no endpoint; a derived entry needs one`);
    }
    ranked.push({ model: entry.model, ...origin });
  });

  const actual = ranked.map((item) => item.model);
  const expected = [...ranked]
    .sort(
      (a, b) =>
        b.elo - a.elo || a.sourceIndex - b.sourceIndex || a.rank - b.rank
    )
    .map((item) => item.model);
  if (!sameList(expected, actual)) {
    problems.push(
      `entries must run from the best Elo down: ${expected.map((model) => JSON.stringify(model)).join(", ")}`
    );
  }
  return problems;
}

function endpointRecordProblems(entry, where) {
  const problems = [];
  if (!isObject(entry)) {
    problems.push(`${where} must be an object`);
    return problems;
  }
  for (const key of Object.keys(entry)) {
    if (!ENDPOINT_FIELDS.has(key)) {
      problems.push(`${where} has unknown field ${key}`);
    }
  }
  if (typeof entry.provider !== "string" || entry.provider === "") {
    problems.push(`${where}.provider must be a non-empty string`);
  }
  if (typeof entry.dotPath !== "string" || entry.dotPath === "") {
    problems.push(`${where}.dotPath must be a non-empty string`);
  }
  if (
    entry.modelId !== undefined &&
    (typeof entry.modelId !== "string" || entry.modelId === "")
  ) {
    problems.push(`${where}.modelId must be a non-empty string when present`);
  }
  if (
    entry.pricingKey !== undefined &&
    (typeof entry.pricingKey !== "string" || entry.pricingKey === "")
  ) {
    problems.push(
      `${where}.pricingKey must be a non-empty string when present`
    );
  } else if (entry.modelId === undefined && entry.pricingKey === undefined) {
    problems.push(
      `${where} needs pricingKey (a PRICING key, a fal endpoint id, or "unpriced")`
    );
  }
  if (
    entry.adapter !== undefined &&
    (typeof entry.adapter !== "string" || entry.adapter === "")
  ) {
    problems.push(`${where}.adapter must be a non-empty string when present`);
  } else if (entry.adapter !== undefined && entry.modelId === undefined) {
    problems.push(`${where}.adapter requires modelId`);
  }
  if (
    entry.note !== undefined &&
    (typeof entry.note !== "string" || entry.note === "")
  ) {
    problems.push(`${where}.note must be a non-empty string when present`);
  }
  if (entry.transport !== undefined && !TRANSPORTS.has(entry.transport)) {
    problems.push(`${where}.transport must be "http" or "websocket"`);
  } else if (entry.transport === "websocket" && entry.note === undefined) {
    // The call returns a session or secret, not the result: say how to use it.
    problems.push(`${where} has transport "websocket" and needs a note`);
  }
  return problems;
}

export function endpointMapProblems(snapshot, endpointMap) {
  const problems = [];
  if (!isObject(endpointMap)) return ["endpoint map must be an object"];
  const models = Array.isArray(snapshot?.entries)
    ? snapshot.entries
        .filter((entry) => isObject(entry) && typeof entry.model === "string")
        .map((entry) => entry.model)
    : [];
  const expected = new Set(models);
  for (const model of expected) {
    if (!Object.prototype.hasOwnProperty.call(endpointMap, model)) {
      problems.push(
        `endpoint map is missing ${JSON.stringify(model)} (use [] when unmapped)`
      );
    }
  }
  for (const model of Object.keys(endpointMap)) {
    if (!expected.has(model)) {
      problems.push(
        `endpoint map has ${JSON.stringify(model)}, which is not in the snapshot`
      );
    }
    const list = endpointMap[model];
    if (!Array.isArray(list)) {
      problems.push(`endpoint map ${JSON.stringify(model)} must be an array`);
      continue;
    }
    const seen = new Set();
    list.forEach((entry, index) => {
      const where = `endpoint map ${JSON.stringify(model)}[${index}]`;
      problems.push(...endpointRecordProblems(entry, where));
      if (!isObject(entry)) return;
      const key = [
        entry.provider,
        entry.dotPath,
        entry.modelId ?? "",
        entry.adapter ?? "",
      ].join("\t");
      if (seen.has(key)) {
        problems.push(
          `${where} duplicates ${entry.provider} ${entry.dotPath} ${entry.modelId ?? ""} ${entry.adapter ?? ""}`
        );
      } else {
        seen.add(key);
      }
    });
  }
  return problems;
}

function findDocRow(docsRows, provider, dotPath, transport) {
  const at = docsRows.filter(
    (row) => row.provider === provider && row.dotPath === dotPath
  );
  // A websocket entry means the socket: it resolves to the WS row when the
  // path has one (an HTTP call may share the path), else to the POST row.
  if (transport === "websocket") {
    const sockets = at.filter((row) => row.method === "WS");
    if (sockets.length > 0) return sockets;
  }
  return at.filter((row) => row.method === "POST");
}

/**
 * Every mapped endpoint must resolve.
 *
 * A dedicated leaf (no modelId) has to carry the type keyword in its dot
 * path or its URL, or `ctx.leafDocuments(type, entry)`, when given, has to
 * find the mode in the leaf's own request schema. A shared callable's
 * modelId has to be in `ctx.registryHas(type, entry)`.
 */
export function resolutionProblems(type, endpointMap, ctx) {
  const problems = [];
  if (!isObject(endpointMap)) return problems;
  const { docsRows, registryHas, sourceHasUrl, leafDocuments } = ctx ?? {};
  if (
    typeof registryHas !== "function" ||
    typeof sourceHasUrl !== "function" ||
    !Array.isArray(docsRows)
  ) {
    return [
      "resolution context is missing docsRows, registryHas, or sourceHasUrl",
    ];
  }

  for (const [model, list] of Object.entries(endpointMap)) {
    if (!Array.isArray(list)) continue;
    list.forEach((entry, index) => {
      if (!isObject(entry) || typeof entry.provider !== "string") return;
      if (typeof entry.dotPath !== "string" || entry.dotPath === "") return;
      const where =
        `${JSON.stringify(model)}[${index}] ${entry.provider} ` +
        `${entry.dotPath}`;
      const rows = findDocRow(
        docsRows,
        entry.provider,
        entry.dotPath,
        entry.transport
      );
      if (rows.length !== 1) {
        const methods = entry.transport === "websocket" ? "POST or WS" : "POST";
        problems.push(
          `${where} expected one ${methods} endpoint-docs row for ${entry.dotPath}, found ${rows.length}`
        );
        return;
      }
      const fullUrl = rows[0].fullUrl ?? "";
      if (rows[0].method === "WS" && !/^wss:\/\//.test(fullUrl)) {
        problems.push(`${where} WS row URL ${fullUrl} must start with wss://`);
      }
      if (!sourceHasUrl(entry.provider, fullUrl)) {
        problems.push(
          `${where} URL ${fullUrl} is not in packages/provider/${entry.provider}/src`
        );
      }
      if (entry.modelId === undefined) {
        const named =
          textCarriesTypeKeyword(type, entry.dotPath) ||
          textCarriesTypeKeyword(type, fullUrl);
        const documented =
          typeof leafDocuments === "function" && leafDocuments(type, entry);
        if (!named && !documented) {
          problems.push(`${where} is not a ${type} endpoint`);
        }
        return;
      }
      if (!registryHas(type, entry)) {
        problems.push(
          `${where} model ${entry.modelId} is not in the ${entry.provider} ${type} model registry`
        );
      }
    });
  }
  return problems;
}

function typeDirectories(repoRoot) {
  return fs
    .readdirSync(path.join(repoRoot, "scripts", "frontier"), {
      withFileTypes: true,
    })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function knownType(type) {
  return TYPE_IDENTITY.some((identity) => identity.type === type);
}

/**
 * Catalog shape plus every present type directory.
 *
 * A missing directory is an empty registry entry, not an error. A present
 * directory must have both JSON files and a valid top-10 snapshot. A derived
 * type's snapshot must also match the source snapshots it names.
 */
export function structuralProblems(repoRoot = REPO_ROOT) {
  const problems = [];
  let catalog;
  try {
    catalog = loadCatalog(
      path.join(repoRoot, "scripts", "frontier", "catalog.json")
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return [message];
  }
  problems.push(...catalogProblems(catalog).map((problem) => problem));

  const codes = new Set(TYPE_IDENTITY.map((identity) => identity.type));
  for (const name of typeDirectories(repoRoot)) {
    if (!codes.has(name)) {
      problems.push(`scripts/frontier/${name} is not a frontier type`);
    }
  }

  if (!Array.isArray(catalog)) return problems;
  for (const identity of TYPE_IDENTITY) {
    const dir = path.join(repoRoot, "scripts", "frontier", identity.type);
    if (!fs.existsSync(dir)) continue;
    const leaderboardPath = path.join(dir, "leaderboard.json");
    const endpointPath = path.join(dir, "endpoints.json");
    if (!fs.existsSync(leaderboardPath) || !fs.existsSync(endpointPath)) {
      problems.push(
        `scripts/frontier/${identity.type} needs leaderboard.json and endpoints.json`
      );
      continue;
    }
    const snapshot = readJson(leaderboardPath);
    const endpointMap = readJson(endpointPath);
    const prefix = identity.type;
    for (const problem of snapshotProblems(snapshot, identity.metric)) {
      problems.push(`${prefix}: ${problem}`);
    }
    for (const problem of endpointMapProblems(snapshot, endpointMap)) {
      problems.push(`${prefix}: ${problem}`);
    }
    const item = catalog.find((entry) => entry?.type === identity.type);
    if (isObject(item) && isObject(snapshot)) {
      if (
        typeof snapshot.leaderboardId === "string" &&
        snapshot.leaderboardId !== item.leaderboardId
      ) {
        problems.push(
          `${prefix}: leaderboardId does not match scripts/frontier/catalog.json`
        );
      }
      if (
        typeof snapshot.sourceUrl === "string" &&
        snapshot.sourceUrl !== item.sourceUrl
      ) {
        problems.push(
          `${prefix}: sourceUrl does not match scripts/frontier/catalog.json`
        );
      }
    }
    if (!isObject(snapshot)) continue;
    if ((snapshot.derived === true) !== identity.derived) {
      problems.push(
        identity.derived
          ? `${prefix}: the snapshot must be derived: true`
          : `${prefix}: only a derived type may set derived: true`
      );
      continue;
    }
    if (identity.derived && Array.isArray(snapshot.sources)) {
      for (const problem of derivedSourceProblems(
        snapshot,
        endpointMap,
        catalog,
        repoRoot
      )) {
        problems.push(`${prefix}: ${problem}`);
      }
    }
  }
  return problems;
}

/**
 * Resolve a derived snapshot's sources through the catalog and check the
 * derivation. The snapshot links its first source.
 */
function derivedSourceProblems(snapshot, endpointMap, catalog, repoRoot) {
  const problems = [];
  const sources = [];
  for (const leaderboardId of snapshot.sources) {
    const item = catalog.find(
      (entry) =>
        isObject(entry) &&
        entry.derived === false &&
        entry.leaderboardId === leaderboardId
    );
    if (item === undefined) {
      problems.push(
        `source ${JSON.stringify(leaderboardId)} is not a leaderboard in scripts/frontier/catalog.json`
      );
      continue;
    }
    const sourcePath = path.join(
      repoRoot,
      "scripts",
      "frontier",
      item.type,
      "leaderboard.json"
    );
    if (!fs.existsSync(sourcePath)) {
      problems.push(
        `source ${JSON.stringify(leaderboardId)} has no snapshot in scripts/frontier/${item.type}`
      );
      continue;
    }
    sources.push({ item, snapshot: readJson(sourcePath) });
  }
  if (problems.length > 0) return problems;
  if (snapshot.sourceUrl !== sources[0].item.sourceUrl) {
    problems.push(
      `sourceUrl must be the ${sources[0].item.type} sourceUrl, its first source`
    );
  }
  problems.push(
    ...derivedProblems(
      snapshot,
      endpointMap,
      sources.map((source) => ({
        leaderboardId: source.item.leaderboardId,
        entries: source.snapshot?.entries,
      }))
    )
  );
  return problems;
}

/**
 * One registry entry. `score` is the board's metric; an Elo board keeps its
 * snapshot's `elo` and repeats it as `score`.
 */
export function entryScore(entry, metric) {
  return metric.key === "elo" ? entry.elo : entry.score;
}

function registryEntry(entry, metric, endpointMap) {
  const row = {
    rank: entry.rank,
    model: entry.model,
    creator: entry.creator,
    score: entryScore(entry, metric),
  };
  if (metric.key === "elo") row.elo = entry.elo;
  row.endpoints = endpointMap[entry.model] ?? [];
  return row;
}

function loadPresent(repoRoot) {
  const present = new Map();
  for (const identity of TYPE_IDENTITY) {
    const dir = path.join(repoRoot, "scripts", "frontier", identity.type);
    if (!fs.existsSync(dir)) continue;
    present.set(identity.type, {
      snapshot: readJson(path.join(dir, "leaderboard.json")),
      endpointMap: readJson(path.join(dir, "endpoints.json")),
    });
  }
  return present;
}

/**
 * Every type, with entries filled only where a directory exists.
 *
 * `sources` lists, for a derived type, the leaderboards it re-ranks. The docs
 * link them; the registry does not carry them.
 *
 * @returns {{
 *   types: object[],
 *   frontier: Record<
 *     string,
 *     { metric: FrontierMetricShape, entries: object[] }
 *   >,
 *   sources: Record<string, Array<{ leaderboardId: string, sourceUrl: string }>>,
 * }}
 */
export function loadFrontierModel(repoRoot = REPO_ROOT) {
  const catalog = loadCatalog(
    path.join(repoRoot, "scripts", "frontier", "catalog.json")
  );
  const present = loadPresent(repoRoot);
  const types = [];
  const frontier = {};
  const sources = {};
  for (const identity of TYPE_IDENTITY) {
    const item = catalog.find((entry) => entry.type === identity.type);
    const loaded = present.get(identity.type);
    const capturedOn = loaded?.snapshot.capturedOn ?? "";
    const methodology = loaded?.snapshot.methodology ?? "";
    const leaderboardId = item.leaderboardId;
    const sourceUrl = item.sourceUrl;
    types.push({
      type: identity.type,
      name: identity.name,
      aliases: identity.aliases,
      leaderboardId,
      sourceUrl,
      capturedOn,
      methodology,
      derived: identity.derived,
      metric: identity.metric,
    });
    const entries = loaded
      ? loaded.snapshot.entries.map((entry) =>
          registryEntry(entry, identity.metric, loaded.endpointMap)
        )
      : [];
    frontier[identity.type] = {
      leaderboardId,
      sourceUrl,
      capturedOn,
      methodology,
      metric: identity.metric,
      entries,
    };
    if (identity.derived && Array.isArray(loaded?.snapshot.sources)) {
      sources[identity.type] = loaded.snapshot.sources.map((id) => ({
        leaderboardId: id,
        sourceUrl:
          catalog.find((entry) => entry.leaderboardId === id)?.sourceUrl ?? "",
      }));
    }
  }
  return { types, frontier, sources };
}

export async function renderFrontierModule(repoRoot = REPO_ROOT) {
  const problems = structuralProblems(repoRoot);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const { types, frontier } = loadFrontierModel(repoRoot);
  const source = `${DATA_HEADER}

export const FRONTIER_TYPES = ${JSON.stringify(types, null, 2)};

export const FRONTIER = ${JSON.stringify(frontier, null, 2)};
`;
  const config = (await prettier.resolveConfig(FRONTIER_DATA_PATH)) ?? {};
  return prettier.format(source, {
    ...config,
    filepath: FRONTIER_DATA_PATH,
  });
}

/**
 * First README group heading for a dot path, matching doc-gen's sectionKey
 * after HTTP verbs are removed. The anchor is that heading lowercased.
 */
export function readmeGroup(dotPath) {
  const segments = dotPath.split(".").filter((segment) => !VERBS.has(segment));
  for (const segment of segments) {
    if (/^v\d+$/i.test(segment)) continue;
    if (segment === "api") continue;
    return segment;
  }
  return "general";
}

function endpointHref(provider, dotPath, readmes) {
  const group = readmeGroup(dotPath);
  const readme = readmes.get(provider) ?? "";
  const base = `../packages/provider/${provider}/README.md`;
  if (
    readme.includes(`\n### ${group}\n`) ||
    readme.startsWith(`### ${group}\n`)
  ) {
    return `${base}#${group.toLowerCase()}`;
  }
  return base;
}

function endpointLink(entry, readmes) {
  const name = entry.modelId ?? entry.dotPath;
  const label = entry.adapter ? `${name} adapter=${entry.adapter}` : name;
  const href = endpointHref(entry.provider, entry.dotPath, readmes);
  const link = `[${entry.provider} \`${label}\`](${href})`;
  return entry.transport === "websocket" ? `${link} (WebSocket)` : link;
}

export function formatEndpoints(endpoints, readmes = new Map()) {
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    return UNMAPPED_LABEL;
  }
  return endpoints.map((entry) => endpointLink(entry, readmes)).join(", ");
}

function providerReadmes(providers, repoRoot) {
  const readmes = new Map();
  for (const provider of providers) {
    const readmePath = path.join(
      repoRoot,
      "packages",
      "provider",
      provider,
      "README.md"
    );
    readmes.set(
      provider,
      fs.existsSync(readmePath) ? fs.readFileSync(readmePath, "utf8") : ""
    );
  }
  return readmes;
}

const priceCatalogs = new Map();

/**
 * Prices for the current endpoints.json files, keyed by type, model, index,
 * and score text for the current snapshots, keyed by type and model.
 *
 * One tsx process. The renderer, `frontier()` and `apicity frontier` share
 * frontierPrice and formatFrontierScore.
 *
 * @returns {{
 *   prices: Record<string, { price: object | null, text: string }>,
 *   scores: Record<string, string>,
 * }}
 */
function loadFrontierPrices(repoRoot = REPO_ROOT) {
  const cached = priceCatalogs.get(repoRoot);
  if (cached !== undefined) return cached;
  const script = path.join(HERE, "frontier-price-catalog.ts");
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", script, repoRoot],
    { cwd: REPO_ROOT, encoding: "utf8" }
  );
  if (result.status !== 0) {
    const detail = result.stderr || result.stdout || "no output";
    throw new Error(`frontier price catalog failed:\n${detail}`);
  }
  const catalog = JSON.parse(result.stdout);
  priceCatalogs.set(repoRoot, catalog);
  return catalog;
}

function joinList(items) {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * The sentence under the coverage policy: every type, grouped by the metric
 * its board ranks by, in catalog order. Derived from the type list, so a new
 * type or metric cannot leave it stale.
 *
 * @param {readonly object[]} types each `{ type, metric: { key } }`, as
 *   `loadFrontierModel` returns them
 * @returns {string}
 */
export function metricsSentence(types) {
  /** @type {Map<string, string[]>} */
  const groups = new Map();
  for (const info of types) {
    const codes = groups.get(info.metric.key) ?? [];
    codes.push(`\`${info.type}\``);
    groups.set(info.metric.key, codes);
  }
  const clauses = [...groups].map(([key, codes]) => {
    const phrase = METRIC_RANKING_PHRASES[key];
    if (phrase === undefined) {
      throw new Error(`no ranking phrase for frontier metric ${key}`);
    }
    return `${phrase}, for ${joinList(codes)}`;
  });
  const last = clauses.pop() ?? "";
  const list =
    clauses.length === 0 ? last : `${clauses.join("; ")}; and ${last}`;
  return `The ${types.length} types rank by their board's metric: ${list}.`;
}

/**
 * Mention rate dates when they are not exactly the leaderboard capture date.
 * Dynamic and unpriced rows have no date.
 */
function priceAsOfSentence(dates, capturedOn) {
  const unique = [...new Set(dates)].sort();
  if (unique.length === 0) return "";
  if (unique.length === 1 && unique[0] === capturedOn) return "";
  return ` Prices as of ${joinList(unique)}.`;
}

function pricedCells(type, entry, catalog) {
  const texts = [];
  const dates = [];
  entry.endpoints.forEach((endpoint, index) => {
    const key = `${type}\t${entry.model}\t${index}`;
    const hit = catalog.prices[key];
    if (hit === undefined) {
      throw new Error(`frontier price catalog is missing ${key}`);
    }
    texts.push(hit.text);
    if (hit.price !== null && typeof hit.price.asOf === "string") {
      dates.push(hit.price.asOf);
    }
  });
  return { text: texts.length === 0 ? "-" : texts.join(", "), dates };
}

/** One line per model whose endpoints carry a limitation note. */
function limitationLines(entries) {
  const lines = [];
  const seen = new Set();
  for (const entry of entries) {
    if (!Array.isArray(entry.endpoints)) continue;
    const notes = [
      ...new Set(
        entry.endpoints
          .map((endpoint) => endpoint.note)
          .filter((note) => typeof note === "string" && note !== "")
      ),
    ];
    for (const note of notes) {
      const line = `${entry.model}: ${note}`;
      if (seen.has(line)) continue;
      seen.add(line);
      lines.push(line);
    }
  }
  return lines;
}

function typeSection(info, snapshot, sources, readmes, catalog) {
  const heading = `## ${info.name} (\`${info.type}\`)`;
  if (snapshot.entries.length === 0) {
    const intro = info.derived
      ? "Derived. Artificial Analysis publishes no reference-to-video leaderboard."
      : `[${info.leaderboardId}](${info.sourceUrl})`;
    return `${heading}\n\n${intro}\n\n${NO_DATA_LABEL}\n`;
  }
  // A derived list links every board it re-ranks; its methodology says how.
  const boards = info.derived
    ? sources
        .map((source) => `[${source.leaderboardId}](${source.sourceUrl})`)
        .join(" and ")
    : `[${info.leaderboardId}](${info.sourceUrl})`;
  const dates = [];
  const rows = snapshot.entries.map((entry) => {
    const price = pricedCells(info.type, entry, catalog);
    dates.push(...price.dates);
    const score = catalog.scores[`${info.type}\t${entry.model}`];
    if (score === undefined) {
      throw new Error(
        `frontier score catalog is missing ${info.type} ${entry.model}`
      );
    }
    return { entry, score, price: price.text };
  });
  const prose = wrapProse(
    `${boards}, captured ${info.capturedOn}. ${info.methodology}${priceAsOfSentence(dates, info.capturedOn)}`
  );
  const label = info.metric.label;
  const lines = [
    heading,
    "",
    prose,
    "",
    `| Rank | Model | Creator | ${label} | Price | apicity endpoints |`,
    `| ---- | ----- | ------- | ${"-".repeat(label.length)} | ----- | ----------------- |`,
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.entry.rank} | ${row.entry.model} | ${row.entry.creator} | ${row.score} | ${row.price} | ${formatEndpoints(row.entry.endpoints, readmes)} |`
    );
  }
  const limitations = limitationLines(snapshot.entries);
  if (limitations.length > 0) {
    lines.push("");
    lines.push(limitations.map((line) => wrapProse(line)).join("\n\n"));
  }
  return `${lines.join("\n")}\n`;
}

export async function renderFrontierDocument(repoRoot = REPO_ROOT) {
  const problems = structuralProblems(repoRoot);
  if (problems.length > 0) {
    throw new Error(problems.join("\n"));
  }
  const { types, frontier, sources } = loadFrontierModel(repoRoot);
  const providers = new Set();
  for (const snapshot of Object.values(frontier)) {
    for (const entry of snapshot.entries) {
      for (const endpoint of entry.endpoints) {
        if (typeof endpoint.provider === "string") {
          providers.add(endpoint.provider);
        }
      }
    }
  }
  const readmes = providerReadmes(providers, repoRoot);
  const catalog = loadFrontierPrices(repoRoot);
  const sections = types.map((info) =>
    typeSection(
      info,
      frontier[info.type],
      sources[info.type] ?? [],
      readmes,
      catalog
    )
  );
  const refresh = wrapProse(
    'Run `pnpm run fetch:frontier` to download every leaderboard into `scripts/frontier/<type>/leaderboard.json` (name types to refresh only those, `--dry-run` to preview), or paste a new leaderboard by hand. The script gives a new model an empty list in `scripts/frontier/<type>/endpoints.json` and drops a model that left the board; fill in the empty lists so every model has an endpoint list or an explicit empty list. A dedicated leaf sets pricingKey to its PRICING key (for fal, the upstream endpoint id) or "unpriced". A shared callable prices by modelId. Keep ranks contiguous from 1 and stop at 10, or list every model when the board has fewer than 10. Bump the capture date, run `pnpm run gen:frontier` and `pnpm run doc-gen`, and commit the JSON with the regenerated registry and this file. A `t2v` or `i2v` refresh also re-derives `r2v`, which the script does from the models already in the `r2v` endpoint map: list the models of both top 10 that have a reference-to-video endpoint, better Elo first, each with that Elo and that board\'s creator. The generator refuses a derived list that no longer matches its sources. Each catalog entry names its metric and the parser that reads its page. Elo boards keep `elo` on every entry; the speech-to-text boards rank by word error rate, lowest first, and the speech-to-speech board by a 0-100 index, highest first, and their entries carry `score` and no `elo`. A new type with no directory yet shows no data. A full refresh skips it; naming the type, as in `pnpm run fetch:frontier -- <type>`, starts its snapshot, and its methodology needs a review before the commit. `pnpm run fetch:frontier` is the only code that downloads a leaderboard, and only when a person runs it: nothing in the build, tests, or CI may download a leaderboard or a price. An adapter row sets adapter to the upstream selector and note to the limitation that selector carries. A row whose call opens a realtime session sets transport to "websocket" and note to how the session is used.'
  );
  const source = [
    "# Frontier models",
    "",
    wrapProse(COVERAGE_SENTENCE),
    "",
    wrapProse(metricsSentence(types)),
    "",
    ...sections,
    "## Refresh",
    "",
    refresh,
    "",
  ].join("\n");
  const config = (await prettier.resolveConfig(DOCS_PATH)) ?? {};
  return prettier.format(source, { ...config, filepath: DOCS_PATH });
}

/**
 * Write or compare docs/frontier.md.
 *
 * @returns {Promise<string | null>} `docs/frontier.md` when `--check` drifts
 */
export async function syncFrontierDoc({ check, repoRoot = REPO_ROOT }) {
  const docPath = path.join(repoRoot, "docs", "frontier.md");
  const next = await renderFrontierDocument(repoRoot);
  const current = fs.existsSync(docPath)
    ? fs.readFileSync(docPath, "utf8")
    : "";
  if (next === current) return null;
  if (check) return "docs/frontier.md";
  fs.mkdirSync(path.dirname(docPath), { recursive: true });
  fs.writeFileSync(docPath, next);
  return null;
}

export function isKnownFrontierType(type) {
  return knownType(type);
}

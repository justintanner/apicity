/**
 * Pure helpers behind `pnpm run fetch:frontier`.
 *
 * Everything here takes text or parsed JSON and returns values: the download
 * itself lives in `scripts/fetch-frontier.mjs`, the only file allowed to reach
 * a leaderboard page. A leaderboard page is a Next.js document whose data
 * rides in its flight payload. `LEADERBOARD_PARSERS` reads the five shapes
 * the catalog's `parser` names:
 *
 * - `arena-boards`: `[[null, rows], [category, rows], ...]`, where the `null`
 *   key is the overall board (image, video and text-to-speech arenas).
 * - `music-initial-data`: the music arena's `"initialData":[rows]`.
 * - `stt-non-streaming`: model objects carrying
 *   `representativeHostModel.aaWerIndex`, a word error rate fraction.
 * - `stt-streaming`: host-model objects carrying `aaWerStreamingIndex`.
 * - `s2s-index`: the Speech to Speech Index chart (`{ id, label, value }`),
 *   whose creators come from the page's `arenaResults`.
 *
 * Elo parsers return `{ rank, model, creator, elo }`; WER and index parsers
 * return `{ rank, model, creator, score }`.
 */

/**
 * @typedef {{ rank: number, model: string, creator: string, elo: number }} EloEntry
 * @typedef {{ rank: number, model: string, creator: string, score: number }} ScoreEntry
 */

const MAX_RANKS = 10;
const CHUNK_PATTERN = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
const BOARDS_MARKER = '[[null,[{"formatted":';
const MUSIC_MARKER = '"initialData":[';
const STT_ANCHOR = '"representativeHostModel":{';
const STT_STREAMING_ANCHOR = '"aaWerStreamingIndex":';
const ARENA_MARKER = '"arenaResults":[';
const CHART_MARKER = '"data":[{"id":';
const OBJECT_START = '{"id":"';
const LEADERBOARD_ID_PATTERN =
  /\bAA-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)* v\d+(?:\.\d+)+/g;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Join the page's flight chunks into one string. */
export function decodeFlightPayload(html) {
  const chunks = [...html.matchAll(CHUNK_PATTERN)].map((match) =>
    JSON.parse(match[1])
  );
  if (chunks.length === 0) {
    throw new Error("page carries no flight payload");
  }
  return chunks.join("");
}

/**
 * End index (exclusive) of the JSON value that opens at `start` with `open`,
 * or -1 when it never closes.
 */
function closeIndex(text, start, open, close) {
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === open) depth++;
    else if (char === close && --depth === 0) return index + 1;
  }
  return -1;
}

/** End index (exclusive) of the JSON array that opens at `start`. */
function arrayEnd(text, start) {
  const end = closeIndex(text, start, "[", "]");
  if (end === -1) {
    throw new Error("leaderboard rows are not a closed JSON array");
  }
  return end;
}

/** The JSON array that follows the first `marker`, which ends in `[`. */
function arrayAfter(payload, marker, what) {
  const at = payload.indexOf(marker);
  if (at === -1) throw new Error(`payload carries no ${what}`);
  const start = at + marker.length - 1;
  return JSON.parse(payload.slice(start, arrayEnd(payload, start)));
}

/**
 * Every object `{"id":"…", …}` that contains an occurrence of `anchor`,
 * parsed, first occurrence of each id kept. Nested objects that open before
 * the anchor and close before it (a creator, a host) are skipped on the way
 * back to the object that holds it.
 */
function objectsAround(payload, anchor) {
  const found = new Map();
  let at = payload.indexOf(anchor);
  while (at !== -1) {
    let start = payload.lastIndexOf(OBJECT_START, at);
    while (start !== -1) {
      const end = closeIndex(payload, start, "{", "}");
      const value =
        end > at ? parseOrUndefined(payload.slice(start, end)) : undefined;
      if (isObject(value)) {
        if (!found.has(value.id)) found.set(value.id, value);
        break;
      }
      start = payload.lastIndexOf(OBJECT_START, start - 1);
    }
    at = payload.indexOf(anchor, at + anchor.length);
  }
  return [...found.values()];
}

function parseOrUndefined(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Rank 1..N, best first, `max` rows at most. Rows sort on `raw`, the page's
 * unrounded value, so two scores that round alike keep the page's order of
 * merit; equal values keep page order. `raw` is dropped from the result.
 */
function ranked(rows, higherIsBetter, max) {
  return rows
    .map((row, order) => ({ row, order }))
    .sort(
      (a, b) =>
        (higherIsBetter ? b.row.raw - a.row.raw : a.row.raw - b.row.raw) ||
        a.order - b.order
    )
    .slice(0, max)
    .map(({ row }, index) => ({
      rank: index + 1,
      model: row.model,
      creator: row.creator,
      score: row.score,
    }));
}

function requireNames(row, where) {
  if (typeof row.model !== "string" || row.model.trim() === "") {
    throw new Error(`${where} has no model name`);
  }
  if (typeof row.creator !== "string" || row.creator.trim() === "") {
    throw new Error(`${where} has no creator name`);
  }
}

/** A WER fraction (0.0173) as the percentage the snapshot keeps (1.73). */
function werPercent(fraction) {
  return Number((fraction * 100).toFixed(2));
}

/** The `[category, rows]` pairs of a decoded payload. */
export function extractBoards(payload) {
  const start = payload.indexOf(BOARDS_MARKER);
  if (start === -1) {
    throw new Error("payload carries no leaderboard rows");
  }
  return JSON.parse(payload.slice(start, arrayEnd(payload, start)));
}

function overallRows(boards) {
  const overall = boards.find(
    (board) => Array.isArray(board) && board[0] === null
  );
  if (overall === undefined || !Array.isArray(overall[1])) {
    throw new Error("payload carries no overall leaderboard");
  }
  return overall[1];
}

function toEntry(row, index) {
  const where = `leaderboard row ${index + 1}`;
  const formatted = isObject(row) ? row.formatted : undefined;
  const values = isObject(row) ? row.values : undefined;
  if (!isObject(formatted) || !isObject(values)) {
    throw new Error(`${where} has no formatted/values pair`);
  }
  const elo = Number(String(formatted.elo).replaceAll(",", ""));
  const creator = isObject(values.creator) ? values.creator.name : undefined;
  if (!Number.isInteger(formatted.rank) || !Number.isInteger(elo)) {
    throw new Error(`${where} has no integer rank and Elo`);
  }
  if (typeof values.name !== "string" || typeof creator !== "string") {
    throw new Error(`${where} has no model and creator name`);
  }
  return { rank: formatted.rank, model: values.name, creator, elo };
}

/**
 * `arena-boards`: the overall board's top rows as snapshot entries, in rank
 * order.
 *
 * @returns {EloEntry[]}
 */
export function parseLeaderboardEntries(html, max = MAX_RANKS) {
  const rows = overallRows(extractBoards(decodeFlightPayload(html)));
  return rows
    .map(toEntry)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max);
}

/**
 * `music-initial-data`: the music arena's rows, which ride in
 * `"initialData":[…]` in the same `formatted`/`values` shape as the other
 * arenas.
 *
 * @returns {EloEntry[]}
 */
export function parseMusicEntries(html, max = MAX_RANKS) {
  const rows = arrayAfter(
    decodeFlightPayload(html),
    MUSIC_MARKER,
    "music leaderboard rows"
  );
  return rows
    .map(toEntry)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max);
}

/**
 * `stt-non-streaming`: every model carrying
 * `representativeHostModel.aaWerIndex`, lowest word error rate first. The
 * score is the WER percentage to two decimals; a model with no WER yet is
 * left out. The model is its `shortName` (`name` can append the host, as in
 * "Scribe v3, ElevenLabs").
 *
 * @returns {ScoreEntry[]}
 */
export function parseSttEntries(html, max = MAX_RANKS) {
  const models = objectsAround(decodeFlightPayload(html), STT_ANCHOR);
  if (models.length === 0) {
    throw new Error("payload carries no speech-to-text models");
  }
  const rows = models
    .filter((item) => Number.isFinite(item.representativeHostModel?.aaWerIndex))
    .map((item, index) => {
      const raw = item.representativeHostModel.aaWerIndex;
      const row = {
        model: item.shortName || item.name,
        creator: isObject(item.creator) ? item.creator.name : undefined,
        score: werPercent(raw),
        raw,
      };
      requireNames(row, `speech-to-text model ${index + 1}`);
      return row;
    });
  return ranked(rows, false, max);
}

/**
 * `stt-streaming`: every streaming host model carrying
 * `aaWerStreamingIndex`, one row per `model.id` (its lowest WER), lowest
 * first. The model is the host model's `displayName`; the creator is the
 * model's, else the host's.
 *
 * @returns {ScoreEntry[]}
 */
export function parseSttStreamingEntries(html, max = MAX_RANKS) {
  const hosts = objectsAround(
    decodeFlightPayload(html),
    STT_STREAMING_ANCHOR
  ).filter((item) => Number.isFinite(item.aaWerStreamingIndex));
  if (hosts.length === 0) {
    throw new Error("payload carries no streaming speech-to-text models");
  }
  const best = new Map();
  hosts.forEach((item, index) => {
    const key = item.model?.id ?? item.id;
    const raw = item.aaWerStreamingIndex;
    const row = {
      model: item.displayName || item.model?.shortName || item.model?.name,
      creator: item.model?.creator?.name ?? item.host?.name,
      score: werPercent(raw),
      raw,
    };
    requireNames(row, `streaming speech-to-text model ${index + 1}`);
    const current = best.get(key);
    if (current === undefined || raw < current.raw) best.set(key, row);
  });
  return ranked([...best.values()], false, max);
}

/**
 * `s2s-index`: the Speech to Speech Index chart, highest first, scored to one
 * decimal. The chart is the `data` series whose every id is an
 * `arenaResults` model with that `stsQualityIndexV2Score`; each creator is
 * that model's `creatorName`.
 *
 * @returns {ScoreEntry[]}
 */
export function parseS2sEntries(html, max = MAX_RANKS) {
  const payload = decodeFlightPayload(html);
  const arena = arrayAfter(payload, ARENA_MARKER, "speech-to-speech arena");
  const byId = new Map(
    arena
      .filter(
        (item) => isObject(item) && (item.sliceKey ?? "overall") === "overall"
      )
      .map((item) => [item.id, item])
  );
  const chart = indexChart(payload, byId);
  const rows = chart.map((point, index) => {
    const row = {
      model: point.label,
      creator: byId.get(point.id).creatorName,
      score: Number(point.value.toFixed(1)),
      raw: point.value,
    };
    requireNames(row, `speech-to-speech index row ${index + 1}`);
    return row;
  });
  return ranked(rows, true, max);
}

function indexChart(payload, byId) {
  const matches = (point) =>
    isObject(point) &&
    Number.isFinite(point.value) &&
    Math.abs(point.value - byId.get(point.id)?.stsQualityIndexV2Score) < 1e-9;
  let at = payload.indexOf(CHART_MARKER);
  while (at !== -1) {
    const start = at + '"data":'.length;
    const end = closeIndex(payload, start, "[", "]");
    if (end !== -1) {
      const series = JSON.parse(payload.slice(start, end));
      if (series.length > 0 && series.every(matches)) return series;
    }
    at = payload.indexOf(CHART_MARKER, at + CHART_MARKER.length);
  }
  throw new Error("payload carries no Speech to Speech Index chart");
}

/**
 * The catalog's `parser` names. Each takes page HTML and returns snapshot
 * entries in rank order.
 */
export const LEADERBOARD_PARSERS = {
  "arena-boards": parseLeaderboardEntries,
  "music-initial-data": parseMusicEntries,
  "stt-non-streaming": parseSttEntries,
  "stt-streaming": parseSttStreamingEntries,
  "s2s-index": parseS2sEntries,
};

/**
 * Run the parser a catalog entry names.
 *
 * @returns {Array<EloEntry | ScoreEntry>}
 */
export function parseLeaderboard(parser, html, max = MAX_RANKS) {
  const parse = Object.hasOwn(LEADERBOARD_PARSERS, parser)
    ? LEADERBOARD_PARSERS[parser]
    : undefined;
  if (parse === undefined) {
    throw new Error(
      `unknown leaderboard parser ${JSON.stringify(parser)}; expected one of ${Object.keys(LEADERBOARD_PARSERS).join(", ")}`
    );
  }
  return parse(html, max);
}

/** Every `AA-<Name> v<version>` identity the page text mentions. */
export function pageLeaderboardIds(html) {
  return [...new Set(html.match(LEADERBOARD_ID_PATTERN) ?? [])].sort();
}

/**
 * A fresh snapshot: the previous identity and methodology, new date and rows.
 */
export function refreshedSnapshot(previous, entries, capturedOn) {
  return { ...previous, capturedOn, entries };
}

/**
 * Carry an endpoint map over to a new entry list.
 *
 * Models still listed keep their endpoints, new models start as `[]`, and
 * models that left the list are dropped and reported.
 *
 * @returns {{ map: Record<string, unknown[]>, added: string[], dropped: string[] }}
 */
export function reconcileEndpointMap(endpointMap, entries) {
  const models = entries.map((entry) => entry.model);
  const known = (model) => Object.hasOwn(endpointMap, model);
  const map = Object.fromEntries(
    models.map((model) => [model, known(model) ? endpointMap[model] : []])
  );
  return {
    map,
    added: models.filter((model) => !known(model)),
    dropped: Object.keys(endpointMap).filter(
      (model) => !models.includes(model)
    ),
  };
}

function bestBySource(sources) {
  const best = new Map();
  sources.forEach((entries, sourceIndex) => {
    for (const entry of entries) {
      const current = best.get(entry.model);
      if (current === undefined || entry.elo > current.elo) {
        best.set(entry.model, { ...entry, sourceIndex });
      }
    }
  });
  return best;
}

/**
 * Re-rank a derived board from its sources.
 *
 * Mirrors `derivedProblems` in `frontier-models.mjs`: each model carries the
 * better of its source Elos (the earlier source wins a tie), only models with
 * an endpoint are listed, and rows run from the best Elo down, then source
 * order, then source rank.
 *
 * @param {object[][]} sources entry lists, in `snapshot.sources` order
 * @param {Record<string, unknown[]>} endpointMap the derived endpoints.json
 * @returns {{ entries: object[], unmapped: string[] }} `unmapped` lists source
 *   models with no endpoint in the map, which a person has to look up
 */
export function deriveEntries(sources, endpointMap, max = MAX_RANKS) {
  const candidates = [...bestBySource(sources).values()];
  const served = (item) => (endpointMap[item.model] ?? []).length > 0;
  const entries = candidates
    .filter(served)
    .sort(
      (a, b) =>
        b.elo - a.elo || a.sourceIndex - b.sourceIndex || a.rank - b.rank
    )
    .slice(0, max)
    .map((item, index) => ({
      rank: index + 1,
      model: item.model,
      creator: item.creator,
      elo: item.elo,
    }));
  return {
    entries,
    unmapped: candidates
      .filter((item) => !served(item))
      .map((item) => item.model),
  };
}

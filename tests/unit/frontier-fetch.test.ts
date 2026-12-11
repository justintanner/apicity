/**
 * `pnpm run fetch:frontier`: the page parsing, the snapshot reconciliation,
 * and the rule that only a person runs the download.
 *
 * No test here contacts the network: the parser takes page text.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  LEADERBOARD_PARSERS,
  deriveEntries,
  pageLeaderboardIds,
  parseLeaderboard,
  parseLeaderboardEntries,
  parseMusicEntries,
  parseS2sEntries,
  parseSttEntries,
  parseSttStreamingEntries,
  reconcileEndpointMap,
  refreshedSnapshot,
} from "../../scripts/lib/frontier-leaderboard-parse.mjs";
import {
  FRONTIER_METRICS,
  TYPE_IDENTITY,
  derivedProblems,
  loadCatalog,
  snapshotProblems,
} from "../../scripts/lib/frontier-models.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

interface Entry {
  rank: number;
  model: string;
  creator: string;
  elo: number;
}

interface PageRow {
  formatted: { rank: number; elo: string };
  values: { name: string; elo: number; creator: { name: string } };
}

function pageRow(rank: number, name: string, creator: string, elo: number) {
  return {
    formatted: { rank, elo: Math.round(elo).toLocaleString("en-US") },
    values: { name, elo, creator: { name: creator } },
  } satisfies PageRow;
}

/** A page whose flight payload is split mid-row across two chunks. */
function pageHtml(boards: unknown[]): string {
  const payload = `1:["$","div",null,{"children":"AA-Video-I2V v2.1 [board]"}]\n3c:${JSON.stringify(boards)}\n4:"tail ]"`;
  const cut = Math.floor(payload.length / 2);
  const chunks = [payload.slice(0, cut), payload.slice(cut)];
  const scripts = chunks.map(
    (chunk) =>
      `<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script>`
  );
  return `<html><body><p>AA-Video-I2V v2.1 and AA-Symmetry v1.1</p>${scripts.join("")}</body></html>`;
}

const OVERALL = [
  pageRow(1, 'Alpha "One" [beta]', "Acme", 1161.39),
  pageRow(2, "Bravo", "Bolt", 1150.5),
  pageRow(3, "Charlie", "Cog", 999.4),
];
const CATEGORY = [pageRow(1, "Bravo", "Bolt", 1300)];
const HTML = pageHtml([
  [null, OVERALL],
  ["anime", CATEGORY],
]);

describe("frontier leaderboard page parsing", () => {
  it("produces entries the snapshot validator accepts", () => {
    const snapshot = refreshedSnapshot(
      {
        leaderboardId: "AA-Video-I2V v2.1",
        sourceUrl: "https://example.com/board",
        capturedOn: "2026-01-01",
        methodology: "Elo.",
        entries: [],
      },
      parseLeaderboardEntries(HTML),
      "2026-11-16"
    );
    expect(snapshotProblems(snapshot)).toEqual([]);
    expect(snapshot.capturedOn).toBe("2026-11-16");
    expect(snapshot.methodology).toBe("Elo.");
  });

  it("lists the leaderboard identities a page names", () => {
    expect(pageLeaderboardIds(HTML)).toEqual([
      "AA-Symmetry v1.1",
      "AA-Video-I2V v2.1",
    ]);
  });

  it("refuses a page with no payload, no rows, or a malformed row", () => {
    expect(() => parseLeaderboardEntries("<html></html>")).toThrow(
      "no flight payload"
    );
    expect(() => parseLeaderboardEntries(pageHtml([]))).toThrow(
      "no leaderboard rows"
    );
    const nameless = { ...OVERALL[0], values: { elo: 1 } };
    expect(() =>
      parseLeaderboardEntries(pageHtml([[null, [OVERALL[1], nameless]]]))
    ).toThrow("leaderboard row 2 has no model and creator name");
  });
});

/** Flight chunks around any payload text, split mid-payload. */
function flightHtml(payload: string, visible = ""): string {
  const cut = Math.floor(payload.length / 2);
  const scripts = [payload.slice(0, cut), payload.slice(cut)].map(
    (chunk) =>
      `<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script>`
  );
  return `<html><body><p>${visible}</p>${scripts.join("")}</body></html>`;
}

/** A snapshot of parsed entries, checked against the type's metric. */
function checked(type: string, entries: object[]): string[] {
  const identity = TYPE_IDENTITY.find((item) => item.type === type);
  return snapshotProblems(
    {
      leaderboardId: "AA-Test v1.0",
      sourceUrl: "https://example.com/board",
      capturedOn: "2026-12-11",
      methodology: "Synthetic.",
      entries,
    },
    identity?.metric
  );
}

function creator(name: string) {
  return { id: `creator-${name}`, name, color: "#000000" };
}

/** A speech-to-text model as the non-streaming page lists it. */
function sttModel(
  id: string,
  shortName: string | undefined,
  name: string,
  by: string,
  aaWerIndex: number | null
) {
  return {
    id,
    name,
    ...(shortName === undefined ? {} : { shortName }),
    highlighted: false,
    defaultSelected: true,
    creator: creator(by),
    representativeHostModel: { id: `host-${id}`, aaWerIndex },
  };
}

/** A streaming host model: per host, with the model nested. */
function streamingHost(
  id: string,
  modelId: string,
  displayName: string,
  host: string,
  aaWerStreamingIndex: number,
  modelCreator?: string
) {
  return {
    id,
    name: `${displayName}, ${host}`,
    displayName,
    host: { id: `host-${host}`, name: host, slug: host.toLowerCase() },
    family: { id: `family-${modelId}`, name: displayName },
    model: {
      id: modelId,
      name: `${displayName}, ${host}`,
      shortName: `${displayName} RE-RUN`,
      ...(modelCreator === undefined ? {} : { creator: creator(modelCreator) }),
    },
    aaWerStreamingIndex,
  };
}

describe("frontier audio and music page parsing", () => {
  it("names a parser for every catalog type that has a page", () => {
    const catalog = loadCatalog() as Array<{
      type: string;
      derived: boolean;
      parser?: string;
    }>;
    expect(Object.keys(LEADERBOARD_PARSERS)).toEqual([
      "arena-boards",
      "music-initial-data",
      "stt-non-streaming",
      "stt-streaming",
      "s2s-index",
    ]);
    expect(
      Object.fromEntries(catalog.map((item) => [item.type, item.parser]))
    ).toEqual({
      t2i: "arena-boards",
      i2i: "arena-boards",
      t2v: "arena-boards",
      i2v: "arena-boards",
      v2v: "arena-boards",
      r2v: undefined,
      stt: "stt-non-streaming",
      "stt-streaming": "stt-streaming",
      tts: "arena-boards",
      "tts-clone": "arena-boards",
      s2s: "s2s-index",
      "music-vocal": "music-initial-data",
      "music-instrumental": "music-initial-data",
    });
    expect(() => parseLeaderboard("nope", HTML)).toThrow(
      "unknown leaderboard parser"
    );
    expect(() => parseLeaderboard("toString", HTML)).toThrow(
      "unknown leaderboard parser"
    );
  });

  it("reads a text-to-speech arena with arena-boards", () => {
    const entries = parseLeaderboard("arena-boards", HTML);
    expect(entries).toEqual(parseLeaderboardEntries(HTML));
    expect(checked("tts", entries)).toEqual([]);
  });

  it("reads the music arena's initialData rows by rank", () => {
    const rows = [
      pageRow(2, "Suno v6", "Suno", 1148.44),
      pageRow(1, "ACE Music v1", "ACE Studio", 1159.41),
      pageRow(3, "Suno v6-mini", "Suno", 1139.34),
    ];
    const payload = `45:"MusicArenaLeaderboard"\n3e:[["$","$L46",null,{"title":"AA-Music-Vocal v1.1","initialData":${JSON.stringify(rows)},"messages":{"rank":"Rank"}}]]\n`;
    const entries = parseLeaderboard(
      "music-initial-data",
      flightHtml(payload, "AA-Music-Vocal v1.1")
    );
    expect(entries).toEqual([
      { rank: 1, model: "ACE Music v1", creator: "ACE Studio", elo: 1159 },
      { rank: 2, model: "Suno v6", creator: "Suno", elo: 1148 },
      { rank: 3, model: "Suno v6-mini", creator: "Suno", elo: 1139 },
    ]);
    expect(checked("music-vocal", entries)).toEqual([]);
    expect(checked("music-instrumental", entries.slice(0, 2))).toEqual([]);
    expect(() => parseMusicEntries(flightHtml('1:"no rows"'))).toThrow(
      "no music leaderboard rows"
    );
  });

  it("ranks speech-to-text models by WER percentage, lowest first", () => {
    const listed = [
      sttModel(
        "scribe",
        "Scribe v3",
        "Scribe v3, ElevenLabs",
        "ElevenLabs",
        0.0195
      ),
      sttModel(
        "mai",
        "MAI-Transcribe-2.5",
        "MAI-Transcribe-2.5",
        "Microsoft AI",
        0.019481
      ),
      sttModel("live", "Scribe v3 Live", "Scribe v3 Live", "ElevenLabs", null),
      sttModel(
        "fun",
        undefined,
        "Fun-Realtime-ASR-preview",
        "Alibaba",
        0.0172795
      ),
    ];
    const extra = Array.from({ length: 9 }, (_, index) =>
      sttModel(
        `m${index}`,
        `Model ${index}`,
        `Model ${index}`,
        "Acme",
        0.03 + index / 1000
      )
    );
    // The selector repeats one listed model and adds the rest inline.
    const payload = `79:["$","$L7e",null,{"defaultSelectedModels":${JSON.stringify(listed)}}]\n8a:["$","$L8b",null,{"selectorList":["$79:props:defaultSelectedModels:0",${JSON.stringify(extra)},${JSON.stringify(listed[1])}]}]\n`;
    const entries = parseSttEntries(flightHtml(payload, "AA-WER v2.2"));
    expect(entries).toHaveLength(10);
    expect(entries.slice(0, 4)).toEqual([
      {
        rank: 1,
        model: "Fun-Realtime-ASR-preview",
        creator: "Alibaba",
        score: 1.73,
      },
      // 1.9481% and 1.95% both print 1.95; the lower raw WER ranks first.
      {
        rank: 2,
        model: "MAI-Transcribe-2.5",
        creator: "Microsoft AI",
        score: 1.95,
      },
      { rank: 3, model: "Scribe v3", creator: "ElevenLabs", score: 1.95 },
      { rank: 4, model: "Model 0", creator: "Acme", score: 3 },
    ]);
    expect(entries.map((entry) => entry.model)).not.toContain("Scribe v3 Live");
    expect(entries[9]).toEqual({
      rank: 10,
      model: "Model 6",
      creator: "Acme",
      score: 3.6,
    });
    expect(checked("stt", entries)).toEqual([]);
    expect(() => parseSttEntries(flightHtml('1:"no models"'))).toThrow(
      "no speech-to-text models"
    );
  });

  it("keeps each streaming model's lowest WER and its creator or host", () => {
    const hosts = [
      streamingHost(
        "h1",
        "zoom",
        "Zoom Scribe V2.1 Pro Live",
        "Zoom",
        0.024402
      ),
      streamingHost(
        "h2",
        "gemini",
        "Gemini Transcribe Live 1",
        "Google",
        0.027
      ),
      streamingHost(
        "h3",
        "gemini",
        "Gemini Transcribe Live 1",
        "Vertex",
        0.025786,
        "Google"
      ),
      streamingHost(
        "h4",
        "ink",
        "Cartesia Ink-2 (external endpoints)",
        "Cartesia",
        0.03172
      ),
    ];
    const payload = `36:[["$","div",null,{"children":["$","$L64",null,{"hostModels":${JSON.stringify(hosts)}}]}]]\n`;
    const entries = parseLeaderboard(
      "stt-streaming",
      flightHtml(payload, "AA-WER Streaming")
    );
    expect(entries).toEqual([
      {
        rank: 1,
        model: "Zoom Scribe V2.1 Pro Live",
        creator: "Zoom",
        score: 2.44,
      },
      {
        rank: 2,
        model: "Gemini Transcribe Live 1",
        creator: "Google",
        score: 2.58,
      },
      {
        rank: 3,
        model: "Cartesia Ink-2 (external endpoints)",
        creator: "Cartesia",
        score: 3.17,
      },
    ]);
    expect(checked("stt-streaming", entries)).toEqual([]);
    expect(() => parseSttStreamingEntries(flightHtml('1:"none"'))).toThrow(
      "no streaming speech-to-text models"
    );
  });

  it("reads the Speech to Speech Index chart and joins arena creators", () => {
    const arena = [
      {
        id: "phonic",
        name: "Phonic 1.1 (High)",
        creatorName: "Phonic",
        sliceKey: "overall",
        elo: 1050,
        stsQualityIndexV2Score: 90.1301101626016,
      },
      {
        id: "grok",
        name: "Grok Voice 3.0",
        creatorName: "SpaceXAI",
        sliceKey: "overall",
        elo: 1100,
        stsQualityIndexV2Score: 85.5157793650794,
      },
      {
        id: "gemini",
        name: "Gemini 3.8 Live",
        creatorName: "Google",
        sliceKey: "overall",
        elo: 1112,
        stsQualityIndexV2Score: 75.9520028673835,
      },
      {
        id: "agents",
        name: "ElevenLabs Agents",
        creatorName: "ElevenLabs",
        sliceKey: "overall",
        elo: 1113,
        stsQualityIndexV2Score: null,
      },
    ];
    const point = (id: string, label: string, value: number) => ({
      id,
      label,
      color: "#000000",
      logo: "/logo.svg",
      value,
      displayValue: value.toFixed(1),
    });
    // The index chart is not first: a latency chart of the same models is.
    const latency = [
      point("grok", "Grok Voice 3.0", 0.44),
      point("phonic", "Phonic 1.1 (High)", 0.9),
    ];
    const index = [
      point("grok", "Grok Voice 3.0", 85.5157793650794),
      point("gemini", "Gemini 3.8 Live", 75.9520028673835),
      point("phonic", "Phonic 1.1 (High)", 90.1301101626016),
    ];
    const payload = [
      `70:["$","$L72",null,{"data":${JSON.stringify(latency)}}]`,
      `71:["$","$L72",null,{"data":${JSON.stringify(index)}}]`,
      `9a:["$","$L9b",null,{"arenaResults":${JSON.stringify(arena)}}]`,
      "",
    ].join("\n");
    const entries = parseLeaderboard(
      "s2s-index",
      flightHtml(payload, "Speech to Speech Index")
    );
    expect(entries).toEqual([
      { rank: 1, model: "Phonic 1.1 (High)", creator: "Phonic", score: 90.1 },
      { rank: 2, model: "Grok Voice 3.0", creator: "SpaceXAI", score: 85.5 },
      { rank: 3, model: "Gemini 3.8 Live", creator: "Google", score: 76 },
    ]);
    expect(checked("s2s", entries)).toEqual([]);
    const chartless = [payload.split("\n")[0], payload.split("\n")[2]].join(
      "\n"
    );
    expect(() => parseS2sEntries(flightHtml(chartless))).toThrow(
      "no Speech to Speech Index chart"
    );
    expect(() => parseS2sEntries(flightHtml(payload.split("\n")[1]))).toThrow(
      "no speech-to-speech arena"
    );
  });

  it("checks a parsed board against its metric, not Elo", () => {
    const wer = [
      { rank: 1, model: "A", creator: "X", score: 1.73 },
      { rank: 2, model: "B", creator: "Y", score: 1.95 },
    ];
    expect(checked("stt", wer)).toEqual([]);
    // A WER board read as Elo would fail: it has no elo.
    expect(checked("tts", wer).some((problem) => problem.includes("elo"))).toBe(
      true
    );
    expect(FRONTIER_METRICS.wer).toEqual({
      key: "wer",
      label: "WER (%)",
      unit: "%",
      higherIsBetter: false,
    });
  });
});

describe("frontier snapshot reconciliation", () => {
  const entries: Entry[] = [
    { rank: 1, model: "Kept", creator: "A", elo: 1200 },
    { rank: 2, model: "New", creator: "B", elo: 1100 },
  ];

  it("keeps mapped endpoints, opens new models empty, drops departed ones", () => {
    const kept = [{ provider: "fal", dotPath: "a.b", pricingKey: "a/b" }];
    const result = reconcileEndpointMap({ Gone: [], Kept: kept }, entries);
    expect(result.map).toEqual({ Kept: kept, New: [] });
    expect(Object.keys(result.map)).toEqual(["Kept", "New"]);
    expect(result.added).toEqual(["New"]);
    expect(result.dropped).toEqual(["Gone"]);
  });

  it("derives a board its own validator accepts", () => {
    const first: Entry[] = [
      { rank: 1, model: "Both", creator: "First", elo: 1100 },
      { rank: 2, model: "Tie", creator: "First", elo: 1000 },
      { rank: 3, model: "Unserved", creator: "First", elo: 990 },
    ];
    const second: Entry[] = [
      { rank: 1, model: "Both", creator: "Second", elo: 1150 },
      { rank: 2, model: "Other", creator: "Second", elo: 1000 },
      { rank: 3, model: "Tie", creator: "Second", elo: 1000 },
    ];
    const endpoint = [{ provider: "fal", dotPath: "a.b", pricingKey: "a/b" }];
    const endpointMap = { Both: endpoint, Tie: endpoint, Other: endpoint };
    const derived = deriveEntries([first, second], endpointMap);
    expect(derived.entries).toEqual([
      { rank: 1, model: "Both", creator: "Second", elo: 1150 },
      { rank: 2, model: "Tie", creator: "First", elo: 1000 },
      { rank: 3, model: "Other", creator: "Second", elo: 1000 },
    ]);
    expect(derived.unmapped).toEqual(["Unserved"]);
    expect(
      derivedProblems({ entries: derived.entries }, endpointMap, [
        { leaderboardId: "first", entries: first },
        { leaderboardId: "second", entries: second },
      ])
    ).toEqual([]);
  });
});

describe("frontier download is a manual routine", () => {
  const packageJson = JSON.parse(
    readFileSync(path.join(repoRoot, "package.json"), "utf8")
  ) as { scripts: Record<string, string> };

  it("exposes the download as its own script", () => {
    expect(packageJson.scripts["fetch:frontier"]).toBe(
      "node scripts/fetch-frontier.mjs"
    );
  });

  it("is invoked by no other script, hook, or workflow", () => {
    const callers = Object.entries(packageJson.scripts)
      .filter(([name]) => name !== "fetch:frontier")
      .filter(([, command]) => /fetch[:-]frontier/.test(command))
      .map(([name]) => name);
    expect(callers).toEqual([]);
    const workflow = readFileSync(
      path.join(repoRoot, ".github/workflows/ci.yml"),
      "utf8"
    );
    expect(workflow).not.toMatch(/fetch[:-]frontier/);
  });

  it("takes its URLs from the catalog and keeps parsing off the network", () => {
    const script = readFileSync(
      path.join(repoRoot, "scripts/fetch-frontier.mjs"),
      "utf8"
    );
    expect(script).toContain("loadCatalog()");
    // Each page is read by the catalog's parser and identified by its marker.
    expect(script).toContain("parseLeaderboard(item.parser, html)");
    expect(script).toContain("item.pageMarker ?? item.leaderboardId");
    expect(script).not.toContain("artificialanalysis.ai");
    const parser = readFileSync(
      path.join(repoRoot, "scripts/lib/frontier-leaderboard-parse.mjs"),
      "utf8"
    );
    expect(parser).not.toMatch(/\bfetch\s*\(/);
    expect(parser).not.toContain("node:http");
  });
});

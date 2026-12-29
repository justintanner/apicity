import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";
import { PRICING } from "../../packages/provider/cost/src";
import {
  KIE_PRICING_METADATA_PATH,
  KIE_PRICING_SNAPSHOT_PATH,
} from "../../scripts/lib/kie-pricing-evidence-paths.mjs";
import { buildReconciliationManifest } from "../../scripts/lib/kie-pricing-reconciliation.mjs";
import { feedDrift } from "../../scripts/lib/kie-feed-drift.mjs";
import happyWan from "../fixtures/kie-pricing-evidence/happywan-2026-12-08.json";
import happyWanPrime4k from "../fixtures/kie-pricing-evidence/happywan-prime-4k-2026-12-17.json";
import neonProbe from "../fixtures/kie-pricing-evidence/gemini-4-neon-cache-probe-2026-12-13.json";

// scripts/kie-feed-drift.mjs compares the table with a live pull, which CI cannot
// make. These hold its comparator to the frozen pull and to the rows one live pull
// printed, tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json, so a
// table edit that contradicts that dated reading fails here too.
const FIXTURE =
  "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json";

interface Row {
  official: { modelDescription: string; usdPrice: string; creditPrice: string };
  rateBasis?: { usdPrice: string };
  disposition: string;
}

interface Manifest {
  rows: Row[];
}

interface Cell {
  description: string;
  key: string;
  variant: string;
  tableUsd: number | null;
  feedUsd: number[];
}

interface Report {
  compared: number;
  same: number;
  differ: Cell[];
  notCompared: Array<{ description: string; reason: string }>;
  uncoveredKeys: string[];
  notices: Array<{ family: string; notice: string }>;
}

const build = async (options: {
  snapshotPath: string;
  metadataPath: string;
  live?: boolean;
}) =>
  (await buildReconciliationManifest({
    root: process.cwd(),
    generatedAt: "2026-11-04T00:00:00.000Z",
    ...options,
  })) as unknown as Manifest;

const report = (manifest: Manifest) =>
  feedDrift({ manifest, pricing: PRICING.kie }) as unknown as Report;

const cellsOf = (result: Report, description: string) =>
  result.differ.filter((cell) => cell.description === description);

function withPrice(
  manifest: Manifest,
  description: string,
  usd: string,
  credits: string
): Manifest {
  const copy = structuredClone(manifest);
  const row = copy.rows.find(
    (candidate) => candidate.official.modelDescription.trim() === description
  );
  if (!row) throw new Error(`no feed row: ${description}`);
  row.official.usdPrice = usd;
  row.official.creditPrice = credits;
  if (row.rateBasis) row.rateBasis.usdPrice = usd;
  return copy;
}

describe("KIE feed drift", () => {
  let live: Manifest;

  beforeAll(async () => {
    live = await build({
      snapshotPath: FIXTURE,
      metadataPath: FIXTURE,
      live: true,
    });
  });

  it("finds the table agreeing with every row of the 2026-11-05 pull", () => {
    const result = report(live);
    expect(result.differ).toEqual([]);
    expect(result.compared).toBe(result.same);
    // 134 rows, and the 8 pixverse-v6-max rows each price two tabs.
    expect(result.compared).toBe(142);
    expect(result.notCompared).toEqual([]);
  });

  it("catches the drift that prompted it, which the frozen guard could not see", async () => {
    const frozen = {
      snapshotPath: KIE_PRICING_SNAPSHOT_PATH,
      metadataPath: KIE_PRICING_METADATA_PATH,
    };
    const key = "pixverse-v6/reference-to-video";
    const cells = (manifest: Manifest) =>
      report(manifest).differ.filter((cell) => cell.key === key);

    expect(cells(await build(frozen))).toEqual([]);

    const caught = cells(await build({ ...frozen, live: true }));
    expect(caught).toHaveLength(8);
    expect(caught).toContainEqual(
      expect.objectContaining({
        description: "pixverse-v6, Reference To Video, 360p(no audio)",
        variant: "360p|no-audio",
        tableUsd: 0.02,
        feedUsd: [0.0225, 0.0225],
      })
    );
  });

  // The rough first version of this check read MiniMax H3's image row against the
  // per-second cell and reported 0.04 against 0.02.
  it.each([
    [
      "MiniMax H3, image input, 768p, 2k",
      "0.01",
      "2",
      "minimax-h3/reference-to-video",
      "extra",
      0.02,
    ],
    [
      "MiniMax H3, text to video, 768p",
      "0.03",
      "6",
      "minimax-h3/text-to-video",
      "768P",
      0.04,
    ],
    // Each axis of a multi-axis row reaches its own cell.
    [
      "kling 3.0 omni, reference-to-video, 1080p with video input",
      "0.15",
      "30",
      "kling-3.0-omni/reference-to-video",
      "1080p|video",
      0.151,
    ],
    [
      "kling 3.0 omni, text-to-video, 720p with native audio",
      "0.1",
      "20",
      "kling-3.0-omni/text-to-video",
      "720p|audio",
      0.101,
    ],
    [
      "kling 4.0, reference-to-video, 1080P with video input",
      "0.15",
      "30",
      "kling-4.0/reference-to-video",
      "1080p|video",
      0.1275,
    ],
    [
      "pixverse-v6-max, Text /Image to Video, 540p(with audio)",
      "0.05",
      "10",
      "pixverse-v6-max/image-to-video",
      "540p|audio",
      0.044,
    ],
    [
      "Vidu Q4, image-to-video, 540p",
      "0.05",
      "10",
      "vidu-q4/image-to-video",
      "540p",
      0.036,
    ],
    [
      "wan 2.6, text to video, 10.0s-1080p",
      "1.1",
      "220",
      "wan/2-6-text-to-video",
      "10|1080p",
      1.05,
    ],
    // Input tokens, at a rate the table states per million.
    ["gpt-5-2, Chat, Input", "0.5", "100", "gpt-5-2", "input", 0.4375],
  ])(
    "reports a move in %s against its own cell",
    (description, usd, credits, key, variant, tableUsd) => {
      const [cell] = cellsOf(
        report(withPrice(live, description, usd, credits)),
        description
      );
      expect(cell).toMatchObject({ key, variant, tableUsd });
    }
  );

  it("reports a move on both tabs of a row that prices a text and image pair", () => {
    const description =
      "pixverse-v6-max, Text /Image to Video, 540p(with audio)";
    expect(
      cellsOf(report(withPrice(live, description, "0.05", "10")), description)
        .map((cell) => cell.key)
        .sort()
    ).toEqual([
      "pixverse-v6-max/image-to-video",
      "pixverse-v6-max/text-to-video",
    ]);
  });

  it("reads Wan 2.2 Turbo's per-second row against its 5 s per-video cell", () => {
    const description = "Wan 2.2 A14B Turbo API text to Video, 720p";
    expect(cellsOf(report(live), description)).toEqual([]);
    expect(
      cellsOf(report(withPrice(live, description, "0.09", "18")), description)
    ).toEqual([
      expect.objectContaining({
        key: "wan/2-2-a14b-text-to-video-turbo",
        variant: "720p",
        tableUsd: 0.4,
      }),
    ]);
  });

  it("takes a cell that matches a row's credits or its USD, and neither is drift", () => {
    // The feed rounds gpt-5-2's 87.5 credits (0.4375 USD) to 0.44.
    const description = "gpt-5-2, Chat, Input";
    expect(
      live.rows.find(
        (row) => row.official.modelDescription.trim() === description
      )?.official
    ).toMatchObject({ creditPrice: "87.5", usdPrice: "0.44" });
    expect(cellsOf(report(live), description)).toEqual([]);
  });

  it("prices the Wan 2.6 1080p cells at this pull's figures, on all three tabs", () => {
    for (const tab of ["text", "image", "video"]) {
      expect(PRICING.kie[`wan/2-6-${tab}-to-video`]).toMatchObject({
        rates: { "5|1080p": 0.525, "10|1080p": 1.05 },
        source: { asOf: "2026-11-04" },
      });
    }
  });

  it("prices the Kling cells KIE repriced at this pull's figures", () => {
    expect(PRICING.kie["kling/v2-1-standard"]).toMatchObject({
      rates: { "5": 0.2525, "10": 0.505 },
      source: { asOf: "2026-11-05" },
    });
    expect(PRICING.kie["kling/v2-1-master-text-to-video"]).toMatchObject({
      rates: { "5": 1.26, "10": 2.52 },
      source: { asOf: "2026-11-05" },
    });
    expect(PRICING.kie["kling-3.0/video"]).toMatchObject({
      rates: { std: 0.0755, pro: 0.101, "4K": 0.3775 },
      source: { asOf: "2026-11-05" },
    });
  });

  it("keeps the first five MiniMax H3 images free, as the page and feed say", () => {
    // Never halved here: the frozen pull already printed the 4 credits per image
    // that the 2026-11-04 feed prints. ac-p3e0c6 read an older before-value as a
    // move, and no table figure changed.
    const row = live.rows.find(
      (candidate) =>
        candidate.official.modelDescription.trim() ===
        "MiniMax H3, image input, 768p, 2k"
    );
    expect(row?.official).toMatchObject({ creditPrice: "4", usdPrice: "0.02" });
    const entry = PRICING.kie["minimax-h3/reference-to-video"];
    if (entry?.kind !== "perUnit") throw new Error("expected a per-unit entry");
    const images = (count: number) => ({
      input: { reference_image_urls: Array(count).fill("https://x/a.png") },
    });
    expect(entry.extra?.(images(5))).toBe(0);
    expect(entry.extra?.(images(6))).toBe(0.02);
  });

  // KIE added Kimi K3.1 Pro as its own row after the 2026-11-05 pull. With its
  // separators gone it contains `kimi-k3`, so it read as a move on that key, and
  // the drift gate stopped the v0.27.0 release over a price that never changed.
  it("does not read a later version's row as a move on the key it contains", async () => {
    const chatRow = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      anchor: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "chat",
        provider: "Moonshot",
        creditPrice,
        creditUnit: "per million tokens",
        usdPrice,
        anchor,
      },
    });
    const k3 = "https://kie.ai/kimi-k3";
    const k31 = "https://kie.ai/kimi-k3-1-pro";
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const file = path.join(dir, "snapshot.json");
      await writeFile(
        file,
        JSON.stringify({
          ...JSON.parse(await readFile(FIXTURE, "utf8")),
          records: [
            chatRow("Kimi K3, Chat, Input", "480", "2.40", k3),
            chatRow("Kimi K3, Chat, Cached Input", "48", "0.24", k3),
            chatRow("Kimi K3, Chat, Output", "2400", "12.00", k3),
            chatRow("Kimi K3.1 Pro, Chat, Input", "160", "0.80", k31),
            chatRow("Kimi K3.1 Pro, Chat, Cached Input", "16", "0.08", k31),
            chatRow("Kimi K3.1 Pro, Chat, Output", "800", "4.00", k31),
          ],
        })
      );
      const result = report(
        await build({ snapshotPath: file, metadataPath: file, live: true })
      );
      expect(result.differ).toEqual([]);
      // Kimi K3's own three cells are still compared, so the gate still watches them.
      expect(result.same).toBe(3);
      expect(result.compared).toBe(3);
      expect(result.notCompared.map(({ description }) => description)).toEqual([
        "Kimi K3.1 Pro, Chat, Input",
        "Kimi K3.1 Pro, Chat, Cached Input",
        "Kimi K3.1 Pro, Chat, Output",
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // KIE added Seedance 2.5 Flash as its own rows in the 2026-11-19 feed. Every
  // description containing `bytedance/seedance-2-5` read as a Seedance 2.5 cell,
  // so the Flash rates read as moves on that key, and the drift gate stopped the
  // v0.28.1 release over prices that never changed. Flash now has its own key
  // (ac-zrziuf), so its rows are compared with that key's cells instead. The
  // 4K tier KIE added to Seedance 2.5 later that day has its own cells too
  // (ac-vggwxn): before them, the Seedance 2.5 branch read "4K" as 720p.
  it("compares a variant model's rows with its own key, not Seedance 2.5", async () => {
    const videoRow = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      anchor: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "video",
        provider: "ByteDance",
        creditPrice,
        creditUnit: "per second",
        usdPrice,
        falPrice: "",
        discountRate: 0,
        anchor,
        discountPrice: false,
      },
    });
    const s25 = "https://kie.ai/seedance-2-5";
    const flash = "https://kie.ai/seedance-2-5-flash";
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const file = path.join(dir, "snapshot.json");
      await writeFile(
        file,
        JSON.stringify({
          ...JSON.parse(await readFile(FIXTURE, "utf8")),
          records: [
            videoRow(
              "bytedance/seedance-2-5, 720p with video",
              "38",
              "0.190",
              s25
            ),
            videoRow(
              "bytedance/seedance-2-5, 720p no video",
              "63",
              "0.315",
              s25
            ),
            videoRow(
              "bytedance/seedance-2-5, 480p with video",
              "17",
              "0.085",
              s25
            ),
            videoRow(
              "bytedance/seedance-2-5, 480p no video",
              "28",
              "0.140",
              s25
            ),
            videoRow(
              "bytedance/seedance-2-5-flash, 720p with video",
              "25.5",
              "0.1275",
              flash
            ),
            videoRow(
              "bytedance/seedance-2-5-flash, 720p no video",
              "41",
              "0.205",
              flash
            ),
            videoRow(
              "bytedance/seedance-2-5-flash, 480p with video",
              "11.5",
              "0.0575",
              flash
            ),
            videoRow(
              "bytedance/seedance-2-5-flash, 480p no video",
              "18.5",
              "0.0925",
              flash
            ),
            videoRow(
              "bytedance/seedance-2-5, 4K with video",
              "155",
              "0.775",
              s25
            ),
            videoRow(
              "bytedance/seedance-2-5, 4K no video",
              "251",
              "1.255",
              s25
            ),
          ],
        })
      );
      const manifest = await build({
        snapshotPath: file,
        metadataPath: file,
        live: true,
      });
      const result = report(manifest);
      // Seedance 2.5's six cells, 4K included, and Flash's four are all
      // compared and agree.
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(10);
      expect(result.compared).toBe(10);
      expect(result.notCompared).toEqual([]);
      // A move on a 4K row is a move on the 4k cell, not on 720p.
      for (const [description, variant, tableUsd] of [
        ["bytedance/seedance-2-5, 4K with video", "4k|video", 0.775],
        ["bytedance/seedance-2-5, 4K no video", "4k|no-video", 1.255],
      ] as const) {
        expect(
          cellsOf(
            report(withPrice(manifest, description, "1.5", "300")),
            description
          )
        ).toEqual([
          expect.objectContaining({
            key: "bytedance/seedance-2-5",
            variant,
            tableUsd,
          }),
        ]);
      }
      // A move on a Flash row is a move on Flash's own cell.
      const flash480 = "bytedance/seedance-2-5-flash, 480p no video";
      expect(
        cellsOf(report(withPrice(manifest, flash480, "0.1", "20")), flash480)
      ).toEqual([
        expect.objectContaining({
          key: "bytedance/seedance-2-5-flash",
          variant: "480p|no-video",
          tableUsd: 0.0925,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("compares the Kling 4.0 4K rows and checks HDR add-on rows on both non-Flash models", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const evidence = JSON.parse(
        await readFile(
          "tests/fixtures/kie-pricing-evidence/kling-4-0-2026-11-21.json",
          "utf8"
        )
      ) as { feed: { rows: Array<Row["official"]> } };
      const rows = evidence.feed.rows.filter(
        (raw) => !/flash/i.test(String(raw.modelDescription ?? ""))
      );
      const file = path.join(dir, "kling40.json");
      await writeFile(
        file,
        JSON.stringify({
          records: rows.map((raw) => ({ raw })),
        })
      );
      const manifest = await build({
        snapshotPath: file,
        metadataPath: file,
        live: true,
      });
      const result = report(manifest);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      // 6 reference-to-video + 3 keyframe-to-video base rows + 2 HDR add-on rows
      // (each HDR add-on row checks both keyframe-to-video and reference-to-video).
      expect(result.compared).toBe(13);
      expect(result.same).toBe(13);

      const hdr1080 = "kling 4.0, HDR add-on, 1080P (output seconds only)";
      expect(
        cellsOf(report(withPrice(manifest, hdr1080, "0.05", "10")), hdr1080)
          .map(({ key, variant, tableUsd }) => ({ key, variant, tableUsd }))
          .sort((a, b) => a.key.localeCompare(b.key))
      ).toEqual([
        {
          key: "kling-4.0/keyframe-to-video",
          variant: "extra",
          tableUsd: 5 * 0.0425,
        },
        {
          key: "kling-4.0/reference-to-video",
          variant: "extra",
          tableUsd: 5 * 0.0425,
        },
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // The 2026-11-19 feed added a Cached Input row for Gemini 4 Argon. The table
  // does not apply it (mayor ruling, ac-on0k4o): KIE's response reports no
  // cached-token count. That one cell stays out of the comparison with its
  // reason, and the Argon Input and Output cells are still held to the table.
  describe("Gemini 4 Argon's unapplied cached-input rate", () => {
    const ARGON =
      "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-19.json";
    const CACHED = "Gemini 4 Argon, Chat, Cached Input";
    // The 2026-11-19 snapshot predates Gemini 4 Neon, so Neon's watched
    // cached-input disposition reports that no row of it matched.
    const NEON_NOTICE = {
      family: "gemini-4-neon-cached-input",
      notice: expect.stringContaining("ac-hdwswi"),
    };

    const argonReport = async (
      edit: (records: Array<{ raw: Row["official"] }>) => unknown[]
    ) => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const snapshot = JSON.parse(await readFile(ARGON, "utf8")) as {
          records: Array<{ raw: Row["official"] }>;
        };
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({ ...snapshot, records: edit(snapshot.records) })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    };

    it("is not compared, and Input and Output still agree", async () => {
      const result = report(
        await build({ snapshotPath: ARGON, metadataPath: ARGON, live: true })
      );
      expect(result.differ).toEqual([]);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.notCompared.map(({ description }) => description)).toEqual([
        CACHED,
      ]);
      expect(result.notCompared[0].reason).toContain("ac-o8ihgj");
      expect(result.notCompared[0].reason).toContain("ac-pillso");
      expect(result.notCompared[0].reason).toContain("no discount");
      expect(result.notices).toEqual([NEON_NOTICE]);
    });

    it("stays out of the comparison when KIE rewords the row", async () => {
      const result = await argonReport((records) =>
        records.map((record) =>
          record.raw.modelDescription === CACHED
            ? {
                ...record,
                raw: {
                  ...record.raw,
                  modelDescription: "Gemini 4 Argon, Chat, Cache Read",
                },
              }
            : record
        )
      );
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(2);
      expect(result.notCompared.map(({ description }) => description)).toEqual([
        "Gemini 4 Argon, Chat, Cache Read",
      ]);
      expect(result.notices).toEqual([NEON_NOTICE]);
    });

    it("reports a notice, not a difference, when the row is gone", async () => {
      const result = await argonReport((records) =>
        records.filter(({ raw }) => raw.modelDescription !== CACHED)
      );
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(2);
      expect(result.notices).toEqual([
        {
          family: "gemini-4-argon-cached-input",
          notice: expect.stringContaining("ac-o8ihgj"),
        },
        NEON_NOTICE,
      ]);
    });
  });

  // Gemini 4 Neon came to the feed (2026-12-13) with a Cached Input row. The
  // table does not apply it (ac-hdwswi): a paired cache-hit probe on the native
  // route reported no cached tokens and billed the full input rate. The rows
  // are the ones that pull printed, kept in the probe fixture.
  describe("Gemini 4 Neon's unapplied cached-input rate", () => {
    const CACHED = "Gemini 4 Neon, Chat, Cached Input";
    const rows = neonProbe.feed.rows;
    const record = (raw: (typeof rows)[number]) => ({
      occurrenceId: `sha256:${raw.modelDescription}#1`,
      rowHash: `sha256:${raw.modelDescription}`,
      semanticKey: `sha256:${raw.modelDescription}`,
      raw,
    });
    const neonReport = async (records: ReturnType<typeof record>[]) => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    };

    it("is not compared, and Input and Output agree with the table", async () => {
      expect(rows.map(({ modelDescription }) => modelDescription)).toEqual([
        "Gemini 4 Neon, Chat, Input",
        "Gemini 4 Neon, Chat, Output",
        CACHED,
      ]);
      const result = await neonReport(rows.map(record));
      expect(result.differ).toEqual([]);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.notCompared.map(({ description }) => description)).toEqual([
        CACHED,
      ]);
      expect(result.notCompared[0].reason).toContain("ac-hdwswi");
      expect(result.notCompared[0].reason).toContain("no discount");
      expect(result.notices.map(({ family }) => family)).toEqual([
        "gemini-4-argon-cached-input",
      ]);
    });

    it("reports a notice, not a difference, when the row is gone", async () => {
      const result = await neonReport(
        rows
          .filter(({ modelDescription }) => modelDescription !== CACHED)
          .map(record)
      );
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(2);
      expect(result.notices).toContainEqual({
        family: "gemini-4-neon-cached-input",
        notice: expect.stringContaining("ac-hdwswi"),
      });
    });

    it("flags a moved Input rate as a difference", async () => {
      const result = await neonReport(
        rows.map((raw) =>
          record(
            raw.modelDescription === "Gemini 4 Neon, Chat, Input"
              ? { ...raw, creditPrice: "300", usdPrice: "1.50" }
              : raw
          )
        )
      );
      expect(result.differ).toEqual([
        expect.objectContaining({
          key: "gemini-4-neon",
          variant: "input",
          tableUsd: 1.2,
        }),
      ]);
    });
  });

  // The 2026-12-17 feed added four 4K rows to HappyWan Video Prime. Now that
  // the schema and table cover 4K and 4K HDR (ac-09hrg1; replacing the
  // temporary happywan-prime-4k rule of ac-1x3yls), all thirteen HappyWan rows
  // are compared against their own cells and extras.
  describe("HappyWan Prime's 4K rows", () => {
    const FOUR_K = [
      "HappyWan Prime, video generation, 4K output video",
      "HappyWan Prime, video generation, 4K HDR output video",
      "HappyWan Prime, video generation, 4K input video",
      "HappyWan Prime, video generation, 4K HDR input video",
    ];
    const rows = happyWanPrime4k.feed.rows;
    const record = (raw: (typeof rows)[number]) => ({
      occurrenceId: `sha256:${raw.modelDescription}#1`,
      rowHash: `sha256:${raw.modelDescription}`,
      semanticKey: `sha256:${raw.modelDescription}`,
      raw,
    });
    const priceOf = (
      raw: (typeof rows)[number],
      moves: Record<string, [credits: string, usd: string]>
    ) => {
      const move = moves[raw.modelDescription];
      return move
        ? { ...raw, creditPrice: move[0], usdPrice: move[1] }
        : { ...raw };
    };
    const fourKReport = async (records: ReturnType<typeof record>[]) => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    };

    it("compares all four 4K rows and all nine older rows with zero drift", async () => {
      expect(rows).toHaveLength(13);
      expect(
        rows.filter(({ modelDescription }) => /\b4K\b/.test(modelDescription))
      ).toEqual(
        FOUR_K.map((modelDescription) =>
          expect.objectContaining({
            modelDescription,
            anchor: "https://kie.ai/happywan?model=happywan%2Fvideo-prime",
          })
        )
      );
      const result = await fourKReport(rows.map(record));
      expect(result.differ).toEqual([]);
      expect(result.compared).toBe(13);
      expect(result.same).toBe(13);
      expect(result.notCompared).toEqual([]);
      expect(result.notices.map(({ family }) => family)).not.toContain(
        "happywan-prime-4k"
      );
    });

    it("flags a moved rate on any 4K or older HappyWan row as a difference", async () => {
      const result = await fourKReport(
        rows.map((raw) =>
          record(
            priceOf(raw, {
              "HappyWan, video generation, 1080P": ["44", "0.22"],
              "HappyWan Prime, video generation, 480P output video": [
                "16",
                "0.08",
              ],
              "HappyWan Prime, video generation, 1080P output video": [
                "60",
                "0.30",
              ],
              "HappyWan Prime, video generation, 1080P input video": [
                "36",
                "0.18",
              ],
              "HappyWan Prime, video generation, 4K output video": [
                "110",
                "0.55",
              ],
              "HappyWan Prime, video generation, 4K HDR output video": [
                "124",
                "0.62",
              ],
              "HappyWan Prime, video generation, 4K input video": [
                "66",
                "0.33",
              ],
              "HappyWan Prime, video generation, 4K HDR input video": [
                "68",
                "0.34",
              ],
            })
          )
        )
      );
      expect(result.compared).toBe(13);
      expect(result.same).toBe(5);
      expect(result.notCompared).toEqual([]);
      expect(result.differ).toEqual([
        expect.objectContaining({
          key: "happywan/video",
          variant: "1080P",
          tableUsd: 0.2,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "480P",
          tableUsd: 0.068,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "1080P",
          tableUsd: 0.28,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "4K",
          tableUsd: 0.51,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "4K|hdr",
          tableUsd: 0.59,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "extra",
          tableUsd: expect.closeTo(5 * 0.168, 12),
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "extra",
          tableUsd: expect.closeTo(5 * 0.31, 12),
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "extra",
          tableUsd: expect.closeTo(5 * 0.31, 12),
        }),
      ]);
    });
  });

  // The 2026-11-07 feed added gpt-image-2-6 SVG rows whose text-model clause is
  // a chat pricing key. Those rates are not the chat rates (luna output stays
  // 0.336; the SVG output cell is 1.08). "SVG output" is the operation, so an
  // Input row is still the input cell when the row really is that chat model.
  it("does not price gpt-image-2-6 SVG rows as the chat model they name", async () => {
    const row = (
      modelDescription: string,
      interfaceType: string,
      creditPrice: string,
      usdPrice: string,
      anchor: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType,
        provider: "OpenAI",
        creditPrice,
        creditUnit: "per million tokens",
        usdPrice,
        anchor,
      },
    });
    const luna = "https://kie.ai/gpt-5-6?model=gpt-5-6-luna";
    const sunburst =
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fsunburst-text-to-image";
    const flare =
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fflare-text-to-image";
    const svg = (
      product: "sunburst" | "flare",
      model: string,
      role: "Input" | "Output",
      credits: string,
      usd: string
    ) =>
      row(
        `gpt-image-2-6-${product}, SVG output, ${model} ${role}`,
        "image",
        credits,
        usd,
        product === "sunburst" ? sunburst : flare
      );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const file = path.join(dir, "snapshot.json");
      await writeFile(
        file,
        JSON.stringify({
          ...JSON.parse(await readFile(FIXTURE, "utf8")),
          records: [
            row("gpt-5.6-luna, chat, Input", "chat", "20", "0.10", luna),
            row("gpt-5.6-luna, chat, Output", "chat", "120", "0.60", luna),
            row("gpt-5.6-luna, chat, Cached Input", "chat", "2", "0.01", luna),
            row(
              "gpt-5.6-luna, chat, Cache Writes",
              "chat",
              "25",
              "0.125",
              luna
            ),
            // The operation says output. The role is the last clause.
            row(
              "gpt-5-2, SVG output, Input",
              "chat",
              "87.5",
              "0.4375",
              "https://kie.ai/gpt-5-2"
            ),
            svg("sunburst", "gpt-5.6-luna", "Input", "36", "0.18"),
            svg("sunburst", "gpt-5.6-luna", "Output", "216", "1.08"),
            svg("sunburst", "gpt-6-sol", "Input", "360", "1.8"),
            svg("sunburst", "gpt-6-sol", "Output", "1800", "9"),
            svg("sunburst", "gpt-5.6-terra", "Input", "360", "1.8"),
            svg("sunburst", "gpt-5.6-terra", "Output", "2160", "10.8"),
            svg("flare", "gpt-5.6-luna", "Input", "36", "0.18"),
            svg("flare", "gpt-5.6-luna", "Output", "216", "1.08"),
            svg("flare", "gpt-6-sol", "Input", "360", "1.8"),
            svg("flare", "gpt-6-sol", "Output", "1800", "9"),
            svg("flare", "gpt-5.6-terra", "Input", "360", "1.8"),
            svg("flare", "gpt-5.6-terra", "Output", "2160", "10.8"),
          ],
        })
      );
      const result = report(
        await build({ snapshotPath: file, metadataPath: file, live: true })
      );
      expect(result.differ).toEqual([]);
      // Luna's four chat cells, plus the labeled gpt-5-2 input cell.
      expect(result.same).toBe(5);
      expect(result.compared).toBe(5);
      expect(PRICING.kie["gpt-5-6-luna"]).toMatchObject({
        rate: { input: 0.1, output: 0.6 },
      });
      expect(PRICING.kie["gpt-6-sol"]).toMatchObject({
        rate: { input: 0.6, output: 3 },
      });
      expect(PRICING.kie["gpt-5-6-terra"]).toMatchObject({
        rate: { input: 0.56, output: 3.36 },
      });
      const parked = result.notCompared.map(({ description }) => description);
      expect(parked).toHaveLength(12);
      expect(
        parked.every((description) => /SVG output/.test(description))
      ).toBe(true);
      expect(
        result.notCompared.every(({ reason }) =>
          reason.includes("bill on top of the image tokens")
        )
      ).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // GPT Image 2.6 bills text and image tokens at different rates. The row's
  // last clause names the modality, so an Image row reads the entry's image
  // rate and a Text row its text rate (2026-11-12 feed, ac-ag1t5r).
  it("compares gpt-image-2-6 text and image token rows with the matching modality rate", async () => {
    const anchor =
      "https://kie.ai/gpt-image-2-6?model=gpt-image-2-6%2Fsunburst-text-to-image";
    const row = (role: string, creditPrice: string, usdPrice: string) => {
      const modelDescription = `gpt-image-2-6-sunburst, text-to-image / image-to-image, ${role}`;
      return {
        occurrenceId: `sha256:${modelDescription}#1`,
        rowHash: `sha256:${modelDescription}`,
        semanticKey: `sha256:${modelDescription}`,
        raw: {
          modelDescription,
          interfaceType: "image",
          provider: "OpenAI",
          creditPrice,
          creditUnit: "per million tokens",
          usdPrice,
          anchor,
        },
      };
    };
    const records = [
      row("Text Input", "900", "4.5"),
      row("Cached Text Input", "225", "1.125"),
      row("Image Input", "1440", "7.2"),
      row("Cached Image Input", "360", "1.8"),
      row("Image Output", "5400", "27"),
    ];
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: typeof records) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write(records);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(5);
      expect(result.compared).toBe(5);

      const moved = await write([
        ...records.slice(0, 2),
        row("Image Input", "1600", "8"),
        ...records.slice(3),
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "gpt-image-2-6/sunburst-text-to-image",
          variant: "image input",
          tableUsd: 7.2,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // Seedream 5.5 image-to-image bills each output image by size and every
  // input image on top. The input-image row is the extra for one image, not a
  // size cell (2026-11-12 feed, ac-7z7wn9).
  it("compares the seedream 5.5 input-image row with the per-image extra", async () => {
    const anchor =
      "https://kie.ai/seedream-5-5?model=seedream%2F5-5-image-to-image";
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "image",
        provider: "ByteDance",
        creditPrice,
        creditUnit: "per image",
        usdPrice,
        anchor,
      },
    });
    const sizes = [
      row("seedream 5.5, Image to image, 1K", "3.6", "0.018"),
      row("seedream 5.5, Image to image, 1.5K", "3.6", "0.018"),
      row("seedream 5.5, Image to image, 2K", "6.3", "0.0315"),
      row("seedream 5.5, Image to image, 3K", "14.2", "0.071"),
    ];
    const inputRow = (creditPrice: string, usdPrice: string) =>
      row(
        "seedream 5.5, input image, Image to image / layer decomposition",
        creditPrice,
        usdPrice
      );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([...sizes, inputRow("1.44", "0.0072")]);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(5);
      expect(result.compared).toBe(5);

      const moved = await write([...sizes, inputRow("2", "0.01")]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "seedream/5-5-image-to-image",
          variant: "extra",
          tableUsd: 0.0072,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // MiniMax H3 Image edit bills each output image by tier and every
  // reference image on top. The reference-image row is the extra for one
  // image, not a tier cell (2026-11-12 feed, ac-urxhp1).
  it("compares the minimax-h3 image-edit reference-image row with the per-image extra", async () => {
    const anchor =
      "https://kie.ai/minimax-h3-image?model=minimax-h3%2Fimage-edit";
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "image",
        provider: "Hailuo",
        creditPrice,
        creditUnit: "per image",
        usdPrice,
        anchor,
      },
    });
    const tiers = [
      row("MiniMax H3 Image, image edit, 1K / 2K (≤4.5 MP)", "1.8", "0.009"),
      row("MiniMax H3 Image, image edit, 4K (≤20 MP)", "5.5", "0.0275"),
    ];
    const referenceRow = (creditPrice: string, usdPrice: string) =>
      row(
        "MiniMax H3 Image, image edit, reference image (each)",
        creditPrice,
        usdPrice
      );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([...tiers, referenceRow("0.5", "0.0025")]);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(3);
      expect(result.compared).toBe(3);

      const moved = await write([...tiers, referenceRow("1", "0.005")]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "minimax-h3/image-edit",
          variant: "extra",
          tableUsd: 0.0025,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // Kling 4.0 Image bills each output image by resolution, plus 0.5 credits
  // for each reference image or element. The reference row is the extra for
  // one reference, not a resolution cell, and the long-image rows of the same
  // page belong to another model (2026-11-19 feed, ac-i4vebc).
  // LTX 2.5 rows read "LTX 2.5 Fast, text to video, 1440p", and 1440p is
  // outside the generic resolution vocabulary, so the ltx-2-5-resolution
  // selector rule reads it. The anchor's model query maps each row to its key:
  // all thirteen rows of the five models compare (2026-11-20 feed, ac-ujmlmh,
  // ac-ey3b9p, ac-ium3f4, ac-dwmekr, ac-kevvtj).
  it("compares every LTX 2.5 row, 1440p included", async () => {
    const anchor = (model: string) =>
      `https://kie.ai/ltx-2-5?model=${encodeURIComponent(model)}`;
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      model = "ltx/2-5-fast-text-to-video"
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "video",
        provider: "Lightricks",
        creditPrice,
        creditUnit: "per second",
        usdPrice,
        anchor: anchor(model),
      },
    });
    const i2v = "ltx/2-5-fast-image-to-video";
    const a2v = "ltx/2-5-fast-audio-to-video";
    const tiers = [
      row("LTX 2.5 Fast, text to video, 720p", "10.8", "0.054"),
      row("LTX 2.5 Fast, text to video, 1080p", "15.6", "0.078"),
      row("LTX 2.5 Fast, text to video, 1440p", "22.8", "0.114"),
      row("LTX 2.5 Fast, image to video, 720p", "10.8", "0.054", i2v),
      row("LTX 2.5 Fast, image to video, 1080p", "15.6", "0.078", i2v),
      row("LTX 2.5 Fast, image to video, 1440p", "22.8", "0.114", i2v),
      row("LTX 2.5 Fast, audio to video, 720p", "10.8", "0.054", a2v),
      row("LTX 2.5 Fast, audio to video, 1080p", "15.6", "0.078", a2v),
      row("LTX 2.5 Fast, audio to video, 1440p", "22.8", "0.114", a2v),
    ];
    const proT2v = "ltx/2-5-pro-text-to-video";
    const proT2vRows = [
      row("LTX 2.5 Pro, text to video, 720p", "14.4", "0.072", proT2v),
      row("LTX 2.5 Pro, text to video, 1080p", "20.4", "0.102", proT2v),
    ];
    const proI2v = "ltx/2-5-pro-image-to-video";
    const proI2vRows = [
      row("LTX 2.5 Pro, image to video, 720p", "14.4", "0.072", proI2v),
      row("LTX 2.5 Pro, image to video, 1080p", "20.4", "0.102", proI2v),
    ];
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([...tiers, ...proT2vRows, ...proI2vRows]);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(13);
      expect(result.compared).toBe(13);
      expect(result.notCompared).toEqual([]);

      const moved = await write([
        ...tiers.slice(0, 2),
        row("LTX 2.5 Fast, text to video, 1440p", "24", "0.12"),
        ...tiers.slice(3, 5),
        row("LTX 2.5 Fast, image to video, 1440p", "24", "0.12", i2v),
        ...tiers.slice(6, 8),
        row("LTX 2.5 Fast, audio to video, 1440p", "24", "0.12", a2v),
        row("LTX 2.5 Pro, text to video, 720p", "15", "0.075", proT2v),
        row("LTX 2.5 Pro, image to video, 1080p", "21", "0.105", proI2v),
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "ltx/2-5-fast-text-to-video",
          variant: "1440p",
          tableUsd: 0.114,
        }),
        expect.objectContaining({
          key: i2v,
          variant: "1440p",
          tableUsd: 0.114,
        }),
        expect.objectContaining({
          key: a2v,
          variant: "1440p",
          tableUsd: 0.114,
        }),
        expect.objectContaining({
          key: proT2v,
          variant: "720p",
          tableUsd: 0.072,
        }),
        expect.objectContaining({
          key: proI2v,
          variant: "1080p",
          tableUsd: 0.102,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // HappyWan rows name the resolution in uppercase ("480P"), and the anchor's
  // model query maps each row to its key. Prime prints its output video and
  // its input reference video apart: the output rows are the resolution
  // cells, and the input rows are the extra, which the representative case
  // prices for one 5 s clip, so the feed-unit rule scales the per-second row
  // by five (2026-12-08 feed, ac-6l0ej0).
  it("compares the HappyWan rows, Prime's input-video extra included", async () => {
    const row = (
      {
        modelDescription,
        creditPrice,
        usdPrice,
        anchor,
      }: (typeof happyWan.feed.rows)[number],
      overrides: { creditPrice?: string; usdPrice?: string } = {}
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "video",
        provider: "Wan",
        creditPrice: overrides.creditPrice ?? creditPrice,
        creditUnit: "per second",
        usdPrice: overrides.usdPrice ?? usdPrice,
        anchor,
      },
    });
    const rows = happyWan.feed.rows;
    expect(rows.map(({ modelDescription }) => modelDescription)).toEqual([
      "HappyWan, video generation, 480P",
      "HappyWan, video generation, 720P",
      "HappyWan, video generation, 1080P",
      "HappyWan Prime, video generation, 480P output video",
      "HappyWan Prime, video generation, 720P output video",
      "HappyWan Prime, video generation, 1080P output video",
      "HappyWan Prime, video generation, 480P input video",
      "HappyWan Prime, video generation, 720P input video",
      "HappyWan Prime, video generation, 1080P input video",
    ]);
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (records: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write(rows.map((feedRow) => row(feedRow)));
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(9);
      expect(result.compared).toBe(9);
      expect(result.notCompared).toEqual([]);

      const moved = await write([
        row(rows[0]),
        row(rows[1], { creditPrice: "22", usdPrice: "0.11" }),
        row(rows[2]),
        row(rows[3]),
        row(rows[4]),
        row(rows[5], { creditPrice: "60", usdPrice: "0.30" }),
        row(rows[6], { creditPrice: "9", usdPrice: "0.045" }),
        row(rows[7]),
        row(rows[8]),
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "happywan/video",
          variant: "720P",
          tableUsd: 0.1,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "1080P",
          tableUsd: 0.28,
        }),
        expect.objectContaining({
          key: "happywan/video-prime",
          variant: "extra",
          tableUsd: expect.closeTo(5 * 0.0408, 12),
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("compares the kling-4-0/image tier rows and its per-reference extra", async () => {
    const anchor = "https://kie.ai/kling-image-4-0?model=kling-4-0%2Fimage";
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      rowAnchor = anchor
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "image",
        provider: "Kling",
        creditPrice,
        creditUnit: "per image",
        usdPrice,
        anchor: rowAnchor,
      },
    });
    const tiers = [
      row("kling image 4.0, image, 2K", "11.3", "0.0565"),
      row("kling image 4.0, image, 4K", "17", "0.085"),
      row("kling image 4.0, image, 8K", "28.3", "0.1415"),
    ];
    const referenceRow = (creditPrice: string, usdPrice: string) =>
      row(
        "kling image 4.0, image, reference image or element (each)",
        creditPrice,
        usdPrice
      );
    const longImage = row(
      "kling image 4.0, long-image, Webpage 1K",
      "99",
      "0.495",
      "https://kie.ai/kling-image-4-0?model=kling-4-0%2Flong-image"
    );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([
        ...tiers,
        referenceRow("0.5", "0.0025"),
        longImage,
      ]);
      expect(result.differ).toEqual([]);
      // The long-image row compares with kling-4-0/long-image (ac-zakqnf),
      // never with a kling-4-0/image cell.
      expect(result.same).toBe(5);
      expect(result.compared).toBe(5);
      expect(result.notCompared).toEqual([]);

      const moved = await write([
        row("kling image 4.0, image, 2K", "12", "0.06"),
        ...tiers.slice(1),
        referenceRow("1", "0.005"),
        row(
          "kling image 4.0, long-image, Webpage 1K",
          "100",
          "0.5",
          "https://kie.ai/kling-image-4-0?model=kling-4-0%2Flong-image"
        ),
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "kling-4-0/image",
          variant: "2k",
          tableUsd: 0.0565,
        }),
        expect.objectContaining({
          key: "kling-4-0/image",
          variant: "extra",
          tableUsd: 0.0025,
        }),
        expect.objectContaining({
          key: "kling-4-0/long-image",
          variant: "webpage|1k",
          tableUsd: 0.495,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // Gemini Omni Flash 1.2 Extend bills the added seconds at its source's
  // resolution. Its rows share the 1.2 rates, so before the extend key existed
  // they read as 1.2 cells; now each is compared with the extend key's own
  // cell, via the resolution the row names (2026-11-19 feed, ac-20k2yx).
  it("compares the gemini-omni-flash-1-2-extend rows with the extend key", async () => {
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      anchor: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "video",
        provider: "Google",
        creditPrice,
        creditUnit: "per second",
        usdPrice,
        anchor,
      },
    });
    const extend =
      "https://kie.ai/gemini-omni-1-2-flash?model=google%2Fgemini-omni-flash-1-2-extend";
    const extendRow = (res: string, credits: string, usd: string) =>
      row(
        `google/gemini-omni-flash-1-2-extend, video, ${res}`,
        credits,
        usd,
        extend
      );
    const base = row(
      "google/gemini-omni-flash-1-2, video, 360p",
      "4",
      "0.02",
      "https://kie.ai/gemini-omni-1-2-flash"
    );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([
        extendRow("360p", "4", "0.02"),
        extendRow("720p", "9", "0.045"),
        base,
      ]);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(3);
      expect(result.notCompared).toEqual([]);

      const moved = await write([
        extendRow("360p", "5", "0.025"),
        extendRow("720p", "10", "0.05"),
        base,
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "google/gemini-omni-flash-1-2-extend",
          variant: "360p",
          tableUsd: 0.02,
        }),
        expect.objectContaining({
          key: "google/gemini-omni-flash-1-2-extend",
          variant: "720p",
          tableUsd: 0.045,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // KIE moved gemini-omni-video and google/gemini-omni-flash-1-1 to per-second
  // billing by resolution on 2026-12-09, and launched Nano Banana 3, whose rows
  // contain the legacy key nano-banana (ac-8xslvw). The dated pull holds both.
  describe("the 2026-12-09 Gemini Omni reprice and Nano Banana 3 launch", () => {
    interface FeedRow {
      modelDescription: string;
      creditPrice: string;
      usdPrice: string;
      interfaceType?: string;
      provider?: string;
      creditUnit?: string;
      falPrice?: string;
      discountRate?: number;
      anchor?: string;
      discountPrice?: boolean;
    }
    const rowsOf = async (file: string): Promise<FeedRow[]> =>
      (
        JSON.parse(await readFile(file, "utf8")) as {
          feed: { rows: FeedRow[] };
        }
      ).feed.rows;
    const reportFor = async (rows: FeedRow[]) => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows.map((raw) => ({
              occurrenceId: `sha256:${raw.modelDescription}#1`,
              rowHash: `sha256:${raw.modelDescription}`,
              semanticKey: `sha256:${raw.modelDescription}`,
              raw,
            })),
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    };

    it("compares every per-second Gemini Omni row with its resolution cell", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/gemini-omni-per-second-2026-12-09.json"
      );
      expect(rows).toHaveLength(7);
      const result = await reportFor(rows);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      expect(result.same).toBe(7);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "gemini-omni-video, video, 720p"
            ? { ...row, creditPrice: "10", usdPrice: "0.05" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "gemini-omni-video",
          variant: "720p",
          tableUsd: 0.045,
        }),
      ]);
    });

    // ac-xxcb9k wraps nano-banana-3 and ac-7cjr7s wraps
    // nano-banana-3-layer-decomposition, so all eight rows compare with
    // their own model's resolution cells. The layer rows contain the key
    // nano-banana-3, and the longest-key pick must still land them on the
    // layer key: a moved layer cell is reported there, not on nano-banana-3.
    it("compares Nano Banana 3 and its layer decomposition rows with their own cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/nano-banana-3-2026-12-09.json"
      );
      expect(rows).toHaveLength(8);
      const result = await reportFor(rows);
      expect(result.compared).toBe(8);
      expect(result.same).toBe(8);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "nano-banana-3, 8K"
            ? { ...row, creditPrice: "20", usdPrice: "0.100" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "nano-banana-3",
          variant: "8K",
          tableUsd: 0.09,
        }),
      ]);

      const movedLayer = await reportFor(
        rows.map((row) =>
          row.modelDescription ===
          "nano-banana-3-layer-decomposition, layer-decomposition, 2K"
            ? { ...row, creditPrice: "7", usdPrice: "0.035" }
            : row
        )
      );
      expect(movedLayer.differ).toEqual([
        expect.objectContaining({
          key: "nano-banana-3-layer-decomposition",
          variant: "2K",
          tableUsd: 0.03,
        }),
      ]);
    });

    // ac-b0zm89 wraps nano-banana-3-upscale. Its three rows contain the key
    // nano-banana-3 too, so before the wrap they compared with that model's
    // 2K/4K/8K cells and agreed only because both charge 6/9/18 credits. The
    // longest-key pick must now land them on the upscale key: a moved upscale
    // cell is reported there, not on nano-banana-3.
    it("compares Nano Banana 3 Upscale rows with their own cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/nano-banana-3-upscale-2026-12-11.json"
      );
      expect(rows).toHaveLength(3);
      const result = await reportFor(rows);
      expect(result.compared).toBe(3);
      expect(result.same).toBe(3);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "nano-banana-3-upscale, image-upscale, 4K"
            ? { ...row, creditPrice: "10", usdPrice: "0.050" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "nano-banana-3-upscale",
          variant: "4K",
          tableUsd: 0.045,
        }),
      ]);
    });

    // ac-bgp4a9 wraps nano-banana-3-segment; its four feed rows contain the
    // nano-banana-3 key as a prefix, so longest-key selection must land them
    // on nano-banana-3-segment and report any moved cell there.
    it("compares Nano Banana 3 segment rows with nano-banana-3-segment cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/nano-banana-3-segment-2026-12-11.json"
      );
      expect(rows).toHaveLength(4);
      const result = await reportFor(rows);
      expect(result.compared).toBe(4);
      expect(result.same).toBe(4);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const movedSegment = await reportFor(
        rows.map((row) =>
          row.modelDescription === "nano-banana-3-segment, segment, 4K"
            ? { ...row, creditPrice: "10", usdPrice: "0.050" }
            : row
        )
      );
      expect(movedSegment.differ).toEqual([
        expect.objectContaining({
          key: "nano-banana-3-segment",
          variant: "4K",
          tableUsd: 0.045,
        }),
      ]);
    });

    // ac-qxzbd7 wraps pixverse-v7/text-to-video. Its rows name the quality
    // as "480p" ... "2K" while the request enum spells the top tier "2k", and
    // the generic parser would file 480p-1080p under resolution; the
    // pixverse-v7-quality selector rule reads each row into its own quality
    // cell, so a moved cell is reported at that quality, not at the 1080p
    // default.
    it("compares PixVerse V7 text-to-video rows with their own quality cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/pixverse-v7-2026-12-15.json"
      );
      expect(rows).toHaveLength(4);
      const result = await reportFor(rows);
      expect(result.compared).toBe(4);
      expect(result.same).toBe(4);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "pixverse-v7, Text to Video, 2K"
            ? { ...row, creditPrice: "60", usdPrice: "0.300" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "pixverse-v7/text-to-video",
          variant: "2k",
          tableUsd: 0.267,
        }),
      ]);
    });

    // ac-5hi8r0 wraps pixverse-v7/image-to-video. Its rows carry the same
    // cells as text-to-video under their own anchor, and the
    // pixverse-v7-quality selector rule reads each into its own quality cell.
    it("compares PixVerse V7 image-to-video rows with their own quality cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/pixverse-v7-image-to-video-2026-12-16.json"
      );
      expect(rows).toHaveLength(4);
      const result = await reportFor(rows);
      expect(result.compared).toBe(4);
      expect(result.same).toBe(4);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "pixverse-v7, Image to Video, 480p"
            ? { ...row, creditPrice: "8", usdPrice: "0.040" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "pixverse-v7/image-to-video",
          variant: "480p",
          tableUsd: 0.036,
        }),
      ]);
    });

    // ac-q4ait4 wraps pixverse-v7/reference-to-video. Its rows price one
    // billed second at the same cells under their own anchor; the
    // representative payload carries no reference video, so each row compares
    // with its quality cell through the same pixverse-v7-quality rule.
    it("compares PixVerse V7 reference-to-video rows with their own quality cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/pixverse-v7-reference-to-video-2026-12-16.json"
      );
      expect(rows).toHaveLength(4);
      const result = await reportFor(rows);
      expect(result.compared).toBe(4);
      expect(result.same).toBe(4);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "pixverse-v7, Reference to Video, 2K"
            ? { ...row, creditPrice: "60", usdPrice: "0.300" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "pixverse-v7/reference-to-video",
          variant: "2k",
          tableUsd: 0.267,
        }),
      ]);
    });

    // ac-lfrhsj wraps kling-4.5-preview/text-to-video. Its rows write the
    // resolution as "480P" and "1080P", and the generic resolution parser
    // reads each into its own cell.
    it("compares Kling 4.5 Preview text-to-video rows with their own cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-text-to-video-2026-12-27.json"
      );
      expect(rows).toHaveLength(2);
      const result = await reportFor(rows);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "kling 4.5 preview, text-to-video, 480P"
            ? { ...row, creditPrice: "13.2", usdPrice: "0.066" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "kling-4.5-preview/text-to-video",
          variant: "480p",
          tableUsd: 0.059,
        }),
      ]);
    });

    // ac-a6gs26 wraps kling-4.5-preview/image-to-video. Its rows write the
    // resolution as "480P" and "1080P", and the generic resolution parser
    // reads each into its own cell.
    it("compares Kling 4.5 Preview image-to-video rows with their own cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-image-to-video-2026-12-27.json"
      );
      expect(rows).toHaveLength(2);
      const result = await reportFor(rows);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription === "kling 4.5 preview, image-to-video, 480P"
            ? { ...row, creditPrice: "13.2", usdPrice: "0.066" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "kling-4.5-preview/image-to-video",
          variant: "480p",
          tableUsd: 0.059,
        }),
      ]);
    });

    // ac-fl3ig6 wraps kling-4.5-preview/reference-to-video. Its rows write
    // the resolution as "480P" and "1080P", and the generic resolution parser
    // reads each into its own cell.
    it("compares Kling 4.5 Preview reference-to-video rows with their own cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/kling-4-5-preview-reference-to-video-2026-12-27.json"
      );
      expect(rows).toHaveLength(2);
      const result = await reportFor(rows);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription ===
          "kling 4.5 preview, reference-to-video, 1080P"
            ? { ...row, creditPrice: "49.2", usdPrice: "0.246" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "kling-4.5-preview/reference-to-video",
          variant: "1080p",
          tableUsd: 0.221,
        }),
      ]);
    });

    it("compares the combined 1K / 2K Muse Image 2.0 row once per output", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/muse-image-2-0-2026-12-28.json"
      );
      expect(rows).toHaveLength(1);
      expect(await reportFor(rows)).toMatchObject({
        compared: 1,
        same: 1,
        differ: [],
        notCompared: [],
      });
      const moved = await reportFor(
        rows.map((row) => ({ ...row, creditPrice: "2", usdPrice: "0.01" }))
      );
      expect(moved.differ).toMatchObject([
        { key: "muse/image-2-0", variant: "", tableUsd: 0.005 },
      ]);
    });

    // ac-zhzaxp wraps muse/video-2-0. Its one feed row, "Muse Video 2.0,
    // video generation, 720p", prices a generated second at 720p, the
    // model's only resolution, and compares with the 720p cell through the
    // generic resolution parser.
    it("compares the Muse Video 2.0 row with its 720p cell", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/muse-video-2-0-2026-12-19.json"
      );
      expect(rows).toHaveLength(1);
      const result = await reportFor(rows);
      expect(result.compared).toBe(1);
      expect(result.same).toBe(1);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) => ({ ...row, creditPrice: "8", usdPrice: "0.04" }))
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "muse/video-2-0",
          variant: "720p",
          tableUsd: 0.03,
        }),
      ]);
    });

    // ac-q90ngj wraps magi-2/image-to-video and ac-7jzhjm
    // magi-2/reference-to-video. Each has one feed row, "MAGI-2, <task>,
    // 1080p", which prices an output second at the model's only resolution;
    // their text-to-video sibling has no key.
    it.each(["image-to-video", "reference-to-video"])(
      "compares the MAGI-2 %s row with its 1080p cell",
      async (task) => {
        const rows = await rowsOf(
          `tests/fixtures/kie-pricing-evidence/magi-2-${task}-2026-12-27.json`
        );
        expect(rows).toHaveLength(1);
        const result = await reportFor(rows);
        expect(result.compared).toBe(1);
        expect(result.same).toBe(1);
        expect(result.differ).toEqual([]);
        expect(result.notCompared).toEqual([]);

        const moved = await reportFor(
          rows.map((row) => ({ ...row, creditPrice: "20", usdPrice: "0.10" }))
        );
        expect(moved.differ).toEqual([
          expect.objectContaining({
            key: `magi-2/${task}`,
            variant: "1080p",
            tableUsd: 0.088,
          }),
        ]);
      }
    );

    // ac-pilgjw wraps bytedance/seedance-2-6. A row that spells out a longer
    // model id with no key of its own is another model: before the matcher
    // knew that, the 2.6 Flash rows read as moves on the 2.6 cells.
    it("compares the Seedance 2.6 and 2.6 Flash rows, but not an unwrapped variant's", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/seedance-2-6-2026-12-23.json"
      );
      const variant = {
        ...rows[0],
        modelDescription: "bytedance/seedance-2-6-unwrapped, 720p no video",
        creditPrice: "27.5",
        usdPrice: "0.1375",
        anchor: "https://kie.ai/seedance-2-6-unwrapped",
      };
      // 2.6 Flash has its own key (ac-jeqzyh), repriced in ac-qkpmgo under the
      // 20% limited-time promo (2026-12-25), so its current rows meet its cells
      // alongside the ten Seedance V1 Pro / V1 Pro Fast repriced rows.
      const seedanceRepriced = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/seedance-rates-2026-12-25.json"
      );
      const flash = seedanceRepriced.filter((row) =>
        row.modelDescription.startsWith("bytedance/seedance-2-6-flash,")
      );
      const result = await reportFor([...rows, ...flash, variant]);
      expect(result.compared).toBe(10);
      expect(result.same).toBe(10);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toHaveLength(1);

      const allFourteen = await reportFor(seedanceRepriced);
      expect(allFourteen.compared).toBe(14);
      expect(allFourteen.same).toBe(14);
      expect(allFourteen.differ).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription.endsWith("4K no video")
            ? { ...row, creditPrice: "300", usdPrice: "1.5" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "bytedance/seedance-2-6",
          variant: "4k|no-video",
          tableUsd: 1.335,
        }),
      ]);
    });

    // ac-3cztvh wraps longcat/avatar-1-6. Its two feed rows ("LongCat Avatar
    // 1.6, avatar video, 480p" and "720p") price a generated second at 6 and
    // 12 credits ($0.03 and $0.06) and compare through the generic resolution
    // parser.
    it("compares both LongCat Avatar 1.6 rows with its 480p and 720p cells", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/longcat-avatar-1-6-2026-12-20.json"
      );
      expect(rows).toHaveLength(2);
      const result = await reportFor(rows);
      expect(result.compared).toBe(2);
      expect(result.same).toBe(2);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);

      const moved = await reportFor(
        rows.map((row) =>
          row.modelDescription.includes("480p")
            ? { ...row, creditPrice: "8", usdPrice: "0.04" }
            : row
        )
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "longcat/avatar-1-6",
          variant: "480p",
          tableUsd: 0.03,
        }),
      ]);
    });

    // ac-af0cra wraps nvidia/nemotron-3-5-transcribe. Its single feed row
    // ("nemotron-3-5-transcribe, speech-to-text, all features") omits the
    // nvidia/ prefix, anchors without a model query, and prints 0.3 credits
    // ($0.0015) per minute, which converts to $0.000025 per decoded second on
    // key nvidia/nemotron-3-5-transcribe.
    it("maps Nemotron 3.5 Transcribe per-minute feed row to nvidia/nemotron-3-5-transcribe", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/nvidia-nemotron-3-5-transcribe-2026-12-28.json"
      );
      expect(rows).toHaveLength(1);
      const result = await reportFor(rows);
      expect(result.compared).toBe(1);
      expect(result.same).toBe(1);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      expect(result.uncoveredKeys).not.toContain(
        "nvidia/nemotron-3-5-transcribe"
      );

      const moved = await reportFor(
        rows.map((row) => ({
          ...row,
          creditPrice: "0.6",
          usdPrice: "0.003",
        }))
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "nvidia/nemotron-3-5-transcribe",
          variant: "",
          tableUsd: 0.000025,
          feedUsd: [0.00005, 0.00005],
        }),
      ]);
    });

    // ac-9npd7z wraps bytedance/seed-audio-1-5-text-to-audio. Its single feed
    // row ("Seed Audio 1.5, text to audio, output audio") anchors with
    // ?model=bytedance%2Fseed-audio-1-5-text-to-audio and bills 0.45 credits
    // ($0.00225) per output second. Sibling Seed Audio 1.5 rows (such as video
    // dubbing) must stay unmapped rather than collapsing onto this key.
    it("maps Seed Audio 1.5 Text to Audio feed row to bytedance/seed-audio-1-5-text-to-audio", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/bytedance-seed-audio-1-5-text-to-audio-2026-12-28.json"
      );
      expect(rows).toHaveLength(1);
      const result = await reportFor(rows);
      expect(result.compared).toBe(1);
      expect(result.same).toBe(1);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      expect(result.uncoveredKeys).not.toContain(
        "bytedance/seed-audio-1-5-text-to-audio"
      );

      // Even without the anchor query param, the description selects the exact
      // text-to-audio key and never grabs the video dubbing sibling.
      const withoutQuery = await reportFor([
        {
          ...rows[0]!,
          anchor: "https://kie.ai/seed-audio-1-5",
        },
        {
          modelDescription: "Seed Audio 1.5, video dubbing, output audio",
          interfaceType: "music",
          provider: "ByteDance",
          creditPrice: "1.8",
          creditUnit: "per second",
          usdPrice: "0.009",
          falPrice: "0.01",
          discountRate: 10,
          anchor:
            "https://kie.ai/seed-audio-1-5?model=bytedance%2Fseed-audio-1-5-video-dubbing",
          discountPrice: false,
        },
      ]);
      expect(withoutQuery.compared).toBe(1);
      expect(withoutQuery.same).toBe(1);
      expect(withoutQuery.notCompared).toHaveLength(1);
      expect(withoutQuery.notCompared[0]?.description).toBe(
        "Seed Audio 1.5, video dubbing, output audio"
      );

      const moved = await reportFor(
        rows.map((row) => ({
          ...row,
          creditPrice: "1",
          usdPrice: "0.005",
        }))
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "bytedance/seed-audio-1-5-text-to-audio",
          variant: "",
          tableUsd: 0.00225,
          feedUsd: [0.005, 0.005],
        }),
      ]);
    });

    // ac-3dxy1s wraps ai-music-api/speech (Suno Speech). Its single feed row
    // ("Suno, Generate Speech") bills 12 credits ($0.06) per request — the same
    // base price as both music keys (ai-music-api/generate and suno/generate).
    // Verify it maps specifically to ai-music-api/speech (not suno/generate or
    // ai-music-api/generate), both with and without the ?model= anchor query.
    it("maps Suno Generate Speech to ai-music-api/speech separately from both music keys", async () => {
      const rows = await rowsOf(
        "tests/fixtures/kie-pricing-evidence/suno-speech-2026-12-28.json"
      );
      expect(rows).toHaveLength(1);
      const result = await reportFor(rows);
      expect(result.compared).toBe(1);
      expect(result.same).toBe(1);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      expect(result.uncoveredKeys).not.toContain("ai-music-api/speech");
      // Speech must not accidentally cover either music key.
      expect(result.uncoveredKeys).toContain("ai-music-api/generate");
      expect(result.uncoveredKeys).toContain("suno/generate");

      // Without the anchor query param, "Suno, Generate Speech" must STILL
      // resolve to ai-music-api/speech instead of substring-matching legacy
      // suno/generate, while Generate Music resolves to ai-music-api/generate.
      const withoutQueryAndMusic = await reportFor([
        {
          ...rows[0]!,
          anchor: "https://kie.ai/suno-api",
        },
        {
          modelDescription: "Suno, Generate Music",
          interfaceType: "music",
          provider: "Suno",
          creditPrice: "12.0",
          creditUnit: "per request",
          usdPrice: "0.06",
          falPrice: "",
          discountRate: 0,
          anchor: "https://kie.ai/suno-api?model=ai-music-api%2Fgenerate",
          discountPrice: false,
        },
      ]);
      expect(withoutQueryAndMusic.compared).toBe(2);
      expect(withoutQueryAndMusic.same).toBe(2);
      expect(withoutQueryAndMusic.differ).toEqual([]);
      expect(withoutQueryAndMusic.uncoveredKeys).not.toContain(
        "ai-music-api/speech"
      );
      expect(withoutQueryAndMusic.uncoveredKeys).not.toContain(
        "ai-music-api/generate"
      );
      expect(withoutQueryAndMusic.uncoveredKeys).toContain("suno/generate");

      // Moving the speech row's price must flag ai-music-api/speech (not
      // suno/generate or ai-music-api/generate), proving the exact key agrees
      // even though all three share the $0.06 base price.
      const moved = await reportFor(
        rows.map((row) => ({
          ...row,
          anchor: "https://kie.ai/suno-api",
          creditPrice: "20.0",
          usdPrice: "0.10",
        }))
      );
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "ai-music-api/speech",
          variant: "",
          tableUsd: 0.06,
          feedUsd: [0.1, 0.1],
        }),
      ]);
    });
  });

  // Kie Image Upscale bills one tier by output pixels, which the request
  // cannot carry. Each row's representative case is the docs table's 1024 x
  // 1024 input at the factor that reaches its tier, so every row compares
  // with its own cell rather than the default factor's (2026-11-12 feed,
  // ac-s2rue4).
  it("compares each kie/image-upscale tier row with its own tier cell", async () => {
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "image",
        provider: "Kie",
        creditPrice,
        creditUnit: "per image",
        usdPrice,
        anchor: "https://kie.ai/image-upscaler",
      },
    });
    const twoK = row(
      "Kie Image Upscale, image-upscale, 2K (≤4.19 MP)",
      "1.5",
      "0.0075"
    );
    const fourK = row(
      "Kie Image Upscale, image-upscale, 4K (≤16.78 MP)",
      "4",
      "0.02"
    );
    const eightK = (creditPrice: string, usdPrice: string) =>
      row(
        "Kie Image Upscale, image-upscale, 8K (≤67.11 MP)",
        creditPrice,
        usdPrice
      );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([twoK, fourK, eightK("12", "0.06")]);
      expect(result.differ).toEqual([]);
      expect(result.same).toBe(3);
      expect(result.compared).toBe(3);

      const moved = await write([twoK, fourK, eightK("13", "0.065")]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "kie/image-upscale",
          variant: "8K",
          tableUsd: 0.06,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  // Grok Imagine upscale bills one flat fee per source-to-target pair. The
  // request carries the target (input.resolution) and the source travels as
  // costHints.inputResolution, so each row now compares with its own cell;
  // before ac-xnzcl4 all three were NOT COMPARED (2026-11-19 feed).
  it("compares each grok-imagine/upscale row with its source and target cell", async () => {
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "video",
        provider: "Grok",
        creditPrice,
        creditUnit: "per upscale",
        usdPrice,
        anchor: "https://kie.ai/grok-imagine?model=grok-imagine%2Fupscale",
      },
    });
    const to1080From720 = row(
      "grok-imagine, upscale, 720P → 1080P",
      "20",
      "0.10"
    );
    const to1080From480 = (creditPrice: string, usdPrice: string) =>
      row("grok-imagine, upscale, 480P → 1080P", creditPrice, usdPrice);
    const to720From480 = row(
      "grok-imagine, upscale, 480p→720p",
      "10.0",
      "0.05"
    );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
    try {
      const write = async (rows: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(FIXTURE, "utf8")),
            records: rows,
          })
        );
        return report(
          await build({ snapshotPath: file, metadataPath: file, live: true })
        );
      };
      const result = await write([
        to1080From720,
        to1080From480("30", "0.15"),
        to720From480,
      ]);
      expect(result.differ).toEqual([]);
      expect(result.notCompared).toEqual([]);
      expect(result.same).toBe(3);
      expect(result.compared).toBe(3);

      const moved = await write([
        to1080From720,
        to1080From480("32", "0.16"),
        to720From480,
      ]);
      expect(moved.differ).toEqual([
        expect.objectContaining({
          key: "grok-imagine/upscale",
          variant: "480p|1080p",
          tableUsd: 0.15,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  describe("the command", () => {
    const run = (args: string[]) =>
      promisify(execFile)(
        process.execPath,
        ["--import", "tsx", "scripts/kie-feed-drift.mjs", ...args],
        { timeout: 25_000 }
      ).then(
        ({ stdout }) => ({ code: 0, stdout }),
        (error: { code: number; stdout: string; stderr: string }) => ({
          code: error.code,
          stdout: error.stdout + error.stderr,
        })
      );

    it("exits 0 when every cell agrees", async () => {
      const { code, stdout } = await run([
        "--snapshot",
        FIXTURE,
        "--metadata",
        FIXTURE,
      ]);
      expect(stdout).toContain("142 agree, 0 differ");
      expect(code).toBe(0);
    }, 30_000);

    it("exits 1 and names the cell when one differs", async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const snapshot = JSON.parse(await readFile(FIXTURE, "utf8")) as {
          records: Array<{ raw: Row["official"] }>;
        };
        const row = snapshot.records.find(
          ({ raw }) =>
            raw.modelDescription.trim() === "Vidu Q4, image-to-video, 540p"
        );
        if (!row) throw new Error("fixture lost its Vidu Q4 row");
        row.raw.usdPrice = "0.05";
        row.raw.creditPrice = "10";
        const file = path.join(dir, "snapshot.json");
        await writeFile(file, JSON.stringify(snapshot));
        const { code, stdout } = await run([
          "--snapshot",
          file,
          "--metadata",
          file,
        ]);
        expect(stdout).toContain(
          "DIFFER Vidu Q4, image-to-video, 540p | vidu-q4/image-to-video 540p | table 0.036 | feed 0.05"
        );
        expect(code).toBe(1);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }, 30_000);

    it("prints a notice and exits 0 when a watched row is gone", async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "kie-feed-drift-test-"));
      try {
        const argon =
          "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-19.json";
        const snapshot = JSON.parse(await readFile(argon, "utf8")) as {
          records: Array<{ raw: Row["official"] }>;
        };
        snapshot.records = snapshot.records.filter(
          ({ raw }) =>
            raw.modelDescription !== "Gemini 4 Argon, Chat, Cached Input"
        );
        const file = path.join(dir, "snapshot.json");
        await writeFile(file, JSON.stringify(snapshot));
        const { code, stdout } = await run([
          "--snapshot",
          file,
          "--metadata",
          file,
        ]);
        expect(stdout).toContain("2 agree, 0 differ");
        expect(stdout).toContain(
          "NOTICE gemini-4-argon-cached-input matched no row of this pull"
        );
        expect(code).toBe(0);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }, 30_000);

    it("exits 2 when it cannot run", async () => {
      const { code, stdout } = await run(["--snapshot", FIXTURE]);
      expect(stdout).toContain("--snapshot and --metadata go together");
      expect(code).toBe(2);
    }, 30_000);
  });
});

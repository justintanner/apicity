/**
 * `apicity frontier` follows the discovery output rule: a table at a
 * terminal, the success envelope when piped or `--json`, and the data alone
 * for `--quiet`.
 */
import { describe, expect, it } from "vitest";
import type { CliWriter } from "../../packages/cli/src/envelope";
import { runMain } from "../../packages/cli/src/main";

interface Capture {
  writer: CliWriter;
  out: string[];
  err: string[];
}

function capture(): Capture {
  const out: string[] = [];
  const err: string[] = [];
  return {
    writer: { out: (text) => out.push(text), err: (text) => err.push(text) },
    out,
    err,
  };
}

const QUIET_ENV = { KIE_API_KEY: "present" };

describe("apicity frontier", () => {
  it("prints all thirteen types as a table at a terminal", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier"], writer, { stdoutIsTTY: true, env: QUIET_ENV })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    const lines = table.split("\n");
    expect(lines[0]).toMatch(
      /^type\s+name\s+leaderboard\s+captured\s+models\s+metric$/
    );
    expect(lines.slice(1).map((line) => line.split(/\s+/)[0])).toEqual([
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
      "stt",
      "stt-streaming",
      "tts",
      "tts-clone",
      "s2s",
      "music-vocal",
      "music-instrumental",
    ]);
    expect(table).toContain("image-to-video");
    expect(table).toContain("7/10");
    expect(table).toContain("8/10");
    expect(table).toContain("10/10");
    expect(table).toMatch(/derived\s+2026-12-10\s+10\/10\s+elo$/m);
    // The image and video boards all have data.
    for (const line of lines.slice(1, 7)) {
      expect(line).not.toContain("0/0");
      expect(line).toMatch(/\selo$/);
    }
    // The audio and music boards are empty slots until their snapshots land.
    expect(table).toMatch(
      /^stt\s+speech-to-text\s+AA-WER v2\.2\s+-\s+0\/0\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^stt-streaming\s+speech-to-text-streaming\s+AA-WER Streaming\s+-\s+0\/0\s+wer \(%\)$/m
    );
    expect(table).toMatch(
      /^tts\s+text-to-speech\s+AA-Speech-Arena Provider Voice\s+-\s+0\/0\s+elo$/m
    );
    expect(table).toMatch(
      /^s2s\s+speech-to-speech\s+AA-Speech-to-Speech Index v2\s+-\s+0\/0\s+index$/m
    );
    expect(table).toMatch(
      /^music-instrumental\s+music-generation-instrumental\s+AA-Music-Instrumental v1\.1\s+-\s+0\/0\s+elo$/m
    );
    expect(table).not.toContain("present");
  });

  it("carries each type's metric in the type list's JSON", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "--json"], writer, { stdoutIsTTY: true, env: {} })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      data: Array<{
        type: string;
        models: string;
        metric: { key: string; label: string; higherIsBetter: boolean };
      }>;
    };
    expect(envelope.data).toHaveLength(13);
    expect(envelope.data.find((row) => row.type === "i2v")).toMatchObject({
      metric: { key: "elo", label: "Elo", higherIsBetter: true },
    });
    expect(envelope.data.find((row) => row.type === "stt")).toMatchObject({
      models: "0/0",
      metric: {
        key: "wer",
        label: "WER (%)",
        unit: "%",
        higherIsBetter: false,
      },
    });
    expect(envelope.data.find((row) => row.type === "s2s")).toMatchObject({
      metric: { key: "index", label: "Index", higherIsBetter: true },
    });
  });

  it("prints an empty board's metric column and says it has no data", async () => {
    const table = capture();
    await expect(
      runMain(["frontier", "asr"], table.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const text = table.out.join("\n");
    expect(text.split("\n")[0]).toMatch(
      /^rank\s+model\s+wer \(%\)\s+provider\s+dotPath\s+modelId\s+price\s+configured$/
    );
    expect(text).toContain("no data yet");

    const json = capture();
    await expect(
      runMain(["frontier", "speech-to-speech", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(
      (JSON.parse(json.out.join("\n")) as { data: unknown[] }).data
    ).toEqual([]);
  });

  it("keeps elo and adds score and metric to Elo board rows", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "i2v", "--json"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      data: Array<{ score: number; elo?: number; metric: string }>;
    };
    expect(envelope.data.length).toBeGreaterThan(0);
    for (const row of envelope.data) {
      expect(row.metric).toBe("elo");
      expect(Number.isInteger(row.elo)).toBe(true);
      expect(row.score).toBe(row.elo);
    }

    const table = capture();
    await expect(
      runMain(["frontier", "i2v"], table.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const text = table.out.join("\n");
    expect(text.split("\n")[0]).toMatch(/^rank\s+model\s+elo\s+provider/);
    expect(text).toMatch(/^1\s+MAGI-2\s+1162\s/m);
  });

  it("prints t2v rows and names the unmapped video models", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier", "t2v"], writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    expect(table).toContain("alibaba.wan3p0.textToVideo");
    expect(table).toContain("api.v3.alibaba.wan3p0Prime.textToVideo");
    expect(table).toContain("wan/3-0-video-prime");
    expect(table).toContain("MiniMax-H3");
    // SkyReels V4 left the t2v board on 2026-11-19; Hyperflow H3 entered.
    expect(table).not.toContain("api.v3.skyworkAi.skyreelsV4.textToVideo");
    expect(table).toContain("MiniMax-H3-Turbo (hyperflow)");
    expect(table).toContain("api.v3.sandAi.magi2.textToVideo");
    // HeyGen Video 1 left the t2v board on 2026-12-09 and came back on
    // 2026-12-10, when MiniMax H3 Max left it.
    expect(table).toContain("heygen.heygenVideo.textToVideo");
    expect(table).toContain("api.v3.heygen.video1p0.textToVideo");
    expect(table).not.toContain("minimax.h3Max.textToVideo");
    expect(table).toContain(
      "not yet in apicity: Agnes Video 3.0 Preview, Utopai X"
    );
    expect(table).not.toContain("Pika H3 Flex");
  });

  it("prints the derived r2v rows with no gaps", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "r2v", "--json"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      ok: boolean;
      data: Array<{ rank: number; model: string; provider: string }>;
    };
    expect(envelope.ok).toBe(true);
    expect([...new Set(envelope.data.map((row) => row.model))]).toHaveLength(
      10
    );
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Wan 3.0",
      provider: "fal",
    });
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 1,
        model: "Wan 3.0",
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.wan3p0Prime.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.07,
          max: 0.28,
        }),
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 3,
        model: "MAGI-2",
        provider: "wavespeed",
        dotPath: "api.v3.sandAi.magi2.referenceToVideo",
        price: expect.objectContaining({
          unit: "seconds",
          min: 0.08,
          max: 0.08,
        }),
      })
    );
    // HeyGen Video 1 is back at #7 with its t2v Elo (1148) since it
    // returned to that board on 2026-12-10; MiniMax H3 Max left both.
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 7,
        model: "HeyGen Video 1",
        provider: "fal",
        dotPath: "heygen.heygenVideo.referenceToVideo",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 7,
        model: "HeyGen Video 1",
        provider: "wavespeed",
        dotPath: "api.v3.heygen.video1p0.referenceToVideo",
      })
    );
    expect(envelope.data.some((row) => row.model === "MiniMax H3 Max")).toBe(
      false
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 10,
        model: "Dreamina Seedance 2.5 Flash (720p)",
        provider: "fal",
        dotPath: "bytedance.seedance2p5.flash.referenceToVideo",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 9,
        model: "Kling 4.0",
        provider: "fal",
        dotPath: "kling.v4.referenceToVideo",
      })
    );
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 9,
        model: "Kling 4.0",
        provider: "kie",
        modelId: "kling-4.0/flash-reference-to-video",
      })
    );
    expect(envelope.data.some((row) => row.model === "SkyReels V4")).toBe(
      false
    );
    // Dreamina Seedance 2.0 reaches r2v from the i2v board alone.
    expect(
      envelope.data.some(
        (row) => row.model === "Dreamina Seedance 2.0" && row.provider === "kie"
      )
    ).toBe(true);

    const table = capture();
    await expect(
      runMain(["frontier", "reference-to-video"], table.writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    expect(table.out.join("\n")).not.toContain("not yet in apicity");
  });

  it("rejects an unknown type and names every code", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier", "audio"], writer, { stdoutIsTTY: false, env: {} })
    ).resolves.toBe(2);
    expect(out).toEqual([]);
    const envelope = JSON.parse(err.join("\n")) as {
      ok: boolean;
      code: string;
      hint: string;
    };
    expect(envelope.ok).toBe(false);
    expect(envelope.code).toBe("not_found");
    expect(envelope.hint).toBe(
      "types: t2i, i2i, t2v, i2v, v2v, r2v, stt, stt-streaming, tts, tts-clone, s2s, music-vocal, music-instrumental"
    );
  });

  it("rejects a provider filter that leaves no rows", async () => {
    const { writer, err } = capture();
    await expect(
      runMain(["frontier", "i2v", "--provider", "openai"], writer, {
        stdoutIsTTY: false,
        env: {},
      })
    ).resolves.toBe(2);
    const envelope = JSON.parse(err.join("\n")) as { hint: string };
    expect(envelope.hint).toBe("run: apicity frontier i2v");
  });
});

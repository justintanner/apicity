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
  it("prints the six types as a table at a terminal", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier"], writer, { stdoutIsTTY: true, env: QUIET_ENV })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    expect(table.split("\n")[0]).toContain("type");
    expect(table).toContain("leaderboard");
    expect(table).toContain("i2v");
    expect(table).toContain("image-to-video");
    expect(table).toContain("7/10");
    expect(table).toContain("8/10");
    expect(table).toContain("10/10");
    expect(table).toContain("derived");
    expect(table).toContain("2026-12-10");
    expect(table).toMatch(/derived\s+2026-12-10\s+10\/10/);
    expect(table).not.toContain("0/0");
    expect(table).not.toContain("present");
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

  it("rejects an unknown type and names the six codes", async () => {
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
    expect(envelope.hint).toContain("t2i, i2i, t2v, i2v, v2v, r2v");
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

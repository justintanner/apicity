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
    expect(table).toContain("2026-12-09");
    expect(table).toMatch(/derived\s+2026-12-09\s+10\/10/);
    expect(table).not.toContain("0/0");
    expect(table).not.toContain("present");
  });

  it("prints the type list as an envelope when stdout is not a terminal", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier"], writer, { stdoutIsTTY: false, env: {} })
    ).resolves.toBe(0);
    const envelope = JSON.parse(out.join("\n")) as {
      ok: boolean;
      data: Array<{ type: string; models: string; leaderboard: string }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data).toHaveLength(6);
    expect(envelope.data.map((row) => row.type)).toEqual([
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
    ]);
    const i2v = envelope.data.find((row) => row.type === "i2v");
    expect(i2v).toMatchObject({ models: "7/10", captured: "2026-12-09" });
    const t2i = envelope.data.find((row) => row.type === "t2i");
    expect(t2i).toMatchObject({ models: "10/10", captured: "2026-12-09" });
    const i2i = envelope.data.find((row) => row.type === "i2i");
    expect(i2i).toMatchObject({ models: "10/10", captured: "2026-12-09" });
    const t2v = envelope.data.find((row) => row.type === "t2v");
    expect(t2v).toMatchObject({ models: "8/10", captured: "2026-12-09" });
    const v2v = envelope.data.find((row) => row.type === "v2v");
    expect(v2v).toMatchObject({ models: "10/10", captured: "2026-12-09" });
    const derived = envelope.data.find((row) => row.type === "r2v");
    expect(derived).toMatchObject({
      leaderboard: "derived",
      models: "10/10",
      captured: "2026-12-09",
    });
  });

  it("prints i2v rows for --json and the data alone for --quiet", async () => {
    const json = capture();
    await expect(
      runMain(["frontier", "i2v", "--json"], json.writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    const envelope = JSON.parse(json.out.join("\n")) as {
      ok: boolean;
      data: Array<{
        model: string;
        provider: string;
        dotPath: string;
        modelId: string;
        price: { unit: string; min?: number; max?: number } | null;
        configured: boolean;
      }>;
    };
    expect(envelope.ok).toBe(true);
    expect(envelope.data.length).toBeGreaterThan(10);
    expect(envelope.data[0]).toMatchObject({
      rank: 1,
      model: "Dreamina Seedance 2.5",
      provider: "fal",
      dotPath: "bytedance.seedance2p5.imageToVideo",
      modelId: "-",
      price: { unit: "tokens", min: 0.0094 / 1000, max: 0.0234116 / 1000 },
      configured: false,
    });
    expect(envelope.data.find((row) => row.model === "MAGI-2")).toMatchObject({
      rank: 2,
      model: "MAGI-2",
      provider: "wavespeed",
      dotPath: "api.v3.sandAi.magi2.imageToVideo",
      price: { unit: "seconds", min: 0.08, max: 0.08 },
    });
    expect(
      envelope.data.find(
        (row) => row.model === "MiniMax H3 (768p)" && row.provider === "fal"
      )
    ).toMatchObject({
      rank: 7,
      dotPath: "minimax.h3.imageToVideo",
      modelId: "-",
      price: { unit: "seconds", min: 0.05, max: 0.16 },
      configured: false,
    });
    expect(
      envelope.data.find(
        (row) => row.model === "HeyGen Video 1" && row.provider === "fal"
      )
    ).toMatchObject({
      rank: 10,
      provider: "fal",
      dotPath: "heygen.heygenVideo.imageToVideo",
      price: { unit: "seconds", min: 0.02, max: 0.075 },
    });
    expect(
      envelope.data.find(
        (row) => row.model === "HeyGen Video 1" && row.provider === "wavespeed"
      )
    ).toMatchObject({
      rank: 10,
      provider: "wavespeed",
      dotPath: "api.v3.heygen.video1p0.imageToVideo",
      price: { unit: "seconds", min: 0.025, max: 0.12 },
    });
    const kie = envelope.data.find((row) => row.provider === "kie");
    expect(kie?.configured).toBe(true);
    expect(kie?.modelId).not.toBe("-");
    // Seedance 2.5's 4K tier (ac-vggwxn) tops the range.
    expect(kie?.price).toMatchObject({
      unit: "seconds",
      min: 0.085,
      max: 1.255,
    });

    const quiet = capture();
    await expect(
      runMain(["frontier", "image-to-video", "--quiet"], quiet.writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    const data = JSON.parse(quiet.out.join("\n")) as { model: string }[];
    expect(Array.isArray(data)).toBe(true);
    expect(data.map((row) => row.model)).toEqual(
      envelope.data.map((row) => row.model)
    );
    expect(quiet.out.join("\n")).not.toContain('"ok"');
  });

  it("prints an i2v table with configured yes or no", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "i2v", "--provider", "kie"], writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    const table = out.join("\n");
    expect(table.split("\n")[0]).toContain("modelId");
    expect(table.split("\n")[0]).toContain("price");
    expect(table).toContain("configured");
    expect(table).toContain("api.v1.jobs.createTask");
    expect(table).toContain("minimax-h3/image-to-video");
    expect(table).toContain("0.04-0.065 USD/s");
    expect(table).toContain("yes");
    expect(table).not.toContain("fal");
    expect(table).not.toContain("machgen");
    expect(table).toContain("bytedance/seedance-2-5-flash");
    expect(table).toContain("kling-4.0/keyframe-to-video");
    expect(table).toContain("kling-4.0/flash-keyframe-to-video");
    expect(table).toContain(
      "not yet in apicity: Utopai X, Boreal-H3, HiDream-O1-Video-1.1"
    );
    expect(table).not.toContain("SkyReels V4");
    expect(table).not.toContain("present");
  });

  it("prints endpoints for all ten t2i models", async () => {
    const { writer, out, err } = capture();
    await expect(
      runMain(["frontier", "t2i"], writer, {
        stdoutIsTTY: true,
        env: QUIET_ENV,
      })
    ).resolves.toBe(0);
    expect(err).toEqual([]);
    const table = out.join("\n");
    expect(table).toContain("GPT Image 2.5 Sunburst (max)");
    expect(table).toContain("openai.gptImage2p5.sunburst.textToImage");
    expect(table).toContain("gpt-image-2-5-sunburst-text-to-image");
    // Nano Banana 3 entered at #4 on 2026-12-09; Nano Banana 2.1 left.
    expect(table).toContain("nanoBanana3.textToImage");
    expect(table).toContain("api.v3.google.nanoBanana3.textToImage");
    expect(table).toContain("v2.google.v1beta.interactions");
    expect(table).toContain("gemini-nano-banana-3");
    expect(table).not.toContain("Nano Banana 2.1");
    expect(table).toContain("v1.images");
    expect(table).toContain("openai.gptImage2");
    expect(table).not.toContain("grok-imagine-image-2.0");
    expect(table).toContain("GPT-Image-2.5-Sunburst");
    expect(table).toContain("MAI-Image-2.7");
    expect(table).toContain("microsoft.maiImage2p7.textToImage");
    expect(table).toContain("api.v3.microsoft.maiImage2p7.textToImage");
    expect(table).toContain("kling.v4.textToImage");
    expect(table).toContain("blackforestlabs.flux3p1.textToImage");
    expect(table).toContain("blackforestlabs.flux3p1.fast.textToImage");
    expect(table).not.toContain("not yet in apicity:");
  });

  it("prints i2i fal rows and names the unmapped image models", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "i2i", "--provider", "fal"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const table = out.join("\n");
    expect(table).toContain("openai.gptImage2p5.sunburst.edit");
    expect(table).toContain("openai.gptImage2p5.flare.edit");
    expect(table).not.toContain("nanoBanana2p1.edit");
    expect(table).not.toContain("kie");
    expect(table).not.toContain("Krea 3 (Ultra)");
    expect(table).toContain("microsoft.maiImage2p7.edit");
    expect(table).toContain("microsoft.maiImage2p7.flash.edit");
    expect(table).toContain("kling.v4.imageToImage");
    // Nano Banana 3 entered at #5 on 2026-12-09; Seedream 5.5 left.
    expect(table).toContain("nanoBanana3.edit");
    expect(table).not.toContain("bytedance.seedream.v5p5.edit");
    expect(table).toContain("blackforestlabs.flux3p1.editImage");
    expect(table).toContain("blackforestlabs.flux3p1.fast.editImage");
    expect(table).not.toContain("not yet in apicity");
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
    // HeyGen Video 1 left the t2v board on 2026-12-09.
    expect(table).not.toContain("heygen.heygenVideo.textToVideo");
    expect(table).toContain(
      "not yet in apicity: Agnes Video 3.0 Preview, Utopai X"
    );
    expect(table).not.toContain("Pika H3 Flex");
  });

  it("prints v2v rows through the video-editing alias", async () => {
    const { writer, out } = capture();
    await expect(
      runMain(["frontier", "video-editing"], writer, {
        stdoutIsTTY: true,
        env: {},
      })
    ).resolves.toBe(0);
    const table = out.join("\n");
    expect(table).toContain("geminiOmniFlash.v1p1.edit");
    expect(table).toContain("geminiOmniFlash.v1p2.edit");
    expect(table).toContain("omni-flash-1.2");
    expect(table).toContain("gemini-omni-1.2-flash");
    expect(table).toContain("gemini-omni-1.1-flash-preview");
    expect(table).toContain("api.v3.google.geminiOmni1p2Flash.videoEdit");
    expect(table).toContain("wan.v2p7.editVideo");
    expect(table).toContain("wan2.7-videoedit");
    expect(table).toContain("happyhorse/video-edit");
    expect(table).toContain("alibaba.happyHorse.videoEdit");
    expect(table).toContain("api.v3.alibaba.wan3p0.videoEdit");
    expect(table).toContain("api.v3.alibaba.wan3p0Prime.videoEdit");
    expect(table).toContain("api.v3.wavespeedAi.minimaxH3.videoEdit");
    expect(table).toContain("api.v3.bytedance.seedance2p0.videoEdit");
    expect(table).toContain("MiniMax-H3-Turbo (hyperflow)");
    expect(table).toContain("MiniMax-H3-Turbo (pika_h3_flex)");
    expect(table).toContain("own 1080p service");
    expect(table).not.toContain("not yet in apicity");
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
        rank: 4,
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
    // HeyGen Video 1 fell to 1125 (its i2v Elo) when it left t2v on
    // 2026-12-09, below Dreamina Seedance 2.5 Flash (720p)'s 1130.
    expect(envelope.data).toContainEqual(
      expect.objectContaining({
        rank: 10,
        model: "Dreamina Seedance 2.5 Flash (720p)",
        provider: "fal",
        dotPath: "bytedance.seedance2p5.flash.referenceToVideo",
      })
    );
    expect(envelope.data.some((row) => row.model === "HeyGen Video 1")).toBe(
      false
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

  it("filters the image and video types to MachGen's generate rows", async () => {
    const env = { MACHGEN_API_KEY: "present" };
    const counts: Record<string, number> = {};
    for (const type of ["t2i", "i2i", "t2v", "i2v", "v2v", "r2v"]) {
      const { writer, out } = capture();
      await expect(
        runMain(["frontier", type, "--provider", "machgen", "--json"], writer, {
          stdoutIsTTY: true,
          env,
        })
      ).resolves.toBe(0);
      const envelope = JSON.parse(out.join("\n")) as {
        data: Array<{
          dotPath: string;
          modelId: string;
          adapter?: string;
          note?: string;
          configured: boolean;
        }>;
      };
      expect(
        envelope.data.every(
          (row) => row.dotPath === "api.v0.generate" && row.configured
        )
      ).toBe(true);
      if (type === "t2v" || type === "r2v") {
        expect(
          envelope.data.some(
            (row) =>
              row.adapter === "hyperflow" &&
              row.modelId === "MiniMax-H3-Turbo" &&
              row.note?.includes("open weights")
          )
        ).toBe(true);
      }
      if (type === "t2i") {
        expect(
          envelope.data.some(
            (row) =>
              row.modelId === "MAI-Image-2.7" && row.adapter === undefined
          )
        ).toBe(true);
      }
      if (type === "i2i") {
        // Seedream 5.5 left the i2i board on 2026-12-09.
        expect(
          envelope.data.some((row) => row.modelId === "Seedream-5.5")
        ).toBe(false);
        expect(
          envelope.data.some(
            (row) =>
              row.modelId === "MAI-Image-2.7" && row.adapter === undefined
          )
        ).toBe(true);
        expect(
          envelope.data.some(
            (row) =>
              row.modelId === "MAI-Image-2.7-Flash" && row.adapter === undefined
          )
        ).toBe(true);
      }
      if (type === "v2v") {
        expect(
          envelope.data.some(
            (row) =>
              row.adapter === "pika_h3_flex" && row.note?.includes("1080p")
          )
        ).toBe(true);
      }
      counts[type] = envelope.data.length;
    }
    expect(counts).toEqual({ t2i: 6, i2i: 6, t2v: 5, i2v: 4, v2v: 4, r2v: 7 });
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

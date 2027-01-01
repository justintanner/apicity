import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  computeEstimate,
  isMachGenQuotePriced,
  resolveMachGenUpscaleEstimate,
  PRICING,
  MODEL_SLUGS,
  MODEL_DISPLAY,
} from "@apicity/cost";
import {
  MACHGEN_SHARPEN_SOURCE,
  machgenPayload,
  machgenRecastPayload,
} from "../machgen-helpers";
import type { CostHints } from "@apicity/cost";

interface EvidenceRow {
  apiModel: string;
  section: string | null;
  height: number | null;
  seconds: [number, number] | null;
  usdPerSecond: number;
  example?: string;
  audio?: boolean;
  prices?: string[];
  unpriced?: string;
}
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-pricing-2026-10-25.json",
    "utf8"
  )
) as { rows: EvidenceRow[] };
interface PricebookRow {
  model: string;
  height: number | null;
  has_input_video: boolean | null;
  unit_price_micros: number;
  discounted_unit_price_micros: number | null;
  discount_ends_at: string | null;
  discount_percent?: number | null;
  generation_credit_percent?: number;
  uses_adapter?: boolean | null;
  task_type?: string | null;
}
// Dated reads of MiniMax-H3-MultiMax, the API's MiniMax-H3-Turbo.
const turboPricebook = (asOf: string) =>
  JSON.parse(
    readFileSync(
      `tests/fixtures/machgen-evidence/machgen-turbo-pricebook-${asOf}.json`,
      "utf8"
    )
  ) as { readAt: string; prices: PricebookRow[] };
const turboRow = (
  prices: PricebookRow[],
  height: number | null,
  video: boolean
) =>
  prices.find(
    (r) =>
      r.model === "MiniMax-H3-MultiMax" &&
      r.height === height &&
      r.has_input_video === video
  )!;
// Models priced from the public pricebook after the 2026-10-25 snapshot.
const pricebookAsOf: Record<string, string> = {
  "GPT-Image-2.6-Sunburst": "2026-11-18",
  "GPT-Image-2.6-Flare": "2026-11-18",
  "Seedance-2.5": "2026-11-25",
  "Seedance-2.0": "2026-10-29",
  "MiniMax-H3": "2026-12-17",
  "MiniMax-H3-Turbo": "2027-01-01",
  "Gemini-Omni-1.2-Flash": "2026-11-30",
  "Seedance-2.5-Flash": "2026-11-25",
  "Kling-v4": "2026-12-17",
  "Seedance-2.6": "2026-12-23",
  "Kling-v4.5-preview": "2026-12-28",
  "Muse-Image-2.0": "2026-12-23",
  "Eleven-v4": "2026-12-18",
  "Fish-S3-Pro": "2026-12-18",
  "Fish-Drama-3": "2026-12-18",
};

const estimate = (
  overrides: Record<string, unknown> = {},
  costHints?: CostHints
) =>
  computeEstimate({
    provider: "machgen",
    payload: { ...machgenPayload(0, "T2V"), ...overrides },
    costHints,
  });

describe("MachGen pricing", () => {
  it("prices Gemini Omni Flash 1.2 reference images, reference video, edits and extends", () => {
    const video = "https://example.com/clip.mp4";
    const image = "https://example.com/cat.jpg";
    const quote = (payload: Record<string, unknown>, costHints?: CostHints) =>
      computeEstimate({
        provider: "machgen",
        payload: {
          model: "Gemini-Omni-1.2-Flash",
          prompt: "A red paper boat drifts across a calm pond.",
          ...payload,
        },
        costHints,
      });
    const micros = (payload: Record<string, unknown>, costHints?: CostHints) =>
      Math.round(quote(payload, costHints).usd * 1e6);
    const r2vPayload = (
      height: number,
      seconds: number,
      extra: Record<string, unknown>
    ) => ({
      task_type: "R2V",
      video_config: { height, duration_secs: seconds },
      reference_video_operation: "reference",
      ...extra,
    });
    const r2v = (
      height: number,
      seconds: number,
      extra: Record<string, unknown>,
      costHints?: CostHints
    ) =>
      quote(
        {
          task_type: "R2V",
          video_config: {
            height,
            duration_secs: seconds,
            aspect_ratio: "16:9",
          },
          ...extra,
        },
        costHints
      );
    // 5 s at 720p is 347520. One reference image is +1680 at every height,
    // independent of duration. Two images are linear. The charsheet receipt
    // is this 349200 figure.
    expect(
      micros({
        task_type: "T2V",
        video_config: { height: 720, duration_secs: 5 },
      })
    ).toBe(347520);
    expect(
      micros({
        task_type: "I2V",
        src_image_urls: [image],
        video_config: { height: 720, duration_secs: 5 },
      })
    ).toBe(349200);
    expect(
      micros({
        task_type: "I2V",
        src_image_urls: [image, image],
        video_config: { height: 720, duration_secs: 5 },
      })
    ).toBe(350880);
    expect(micros(r2vPayload(720, 3, { src_image_urls: [image] }))).toBe(
      210192
    );
    expect(micros(r2vPayload(360, 5, { src_image_urls: [image] }))).toBe(
      117540
    );
    // Reference video is 8688 micros/s at every height, not one eighth of
    // that height's rate, and it stacks on the image. Twelve seconds is not
    // capped at ten: a reference clip is at most 3 s, and several add up.
    expect(
      micros(r2vPayload(720, 5, { src_video_urls: [video] }), {
        inputDurationSeconds: 3,
      })
    ).toBe(373584);
    expect(
      micros(r2vPayload(360, 5, { src_video_urls: [video] }), {
        inputDurationSeconds: 3,
      })
    ).toBe(141924);
    expect(
      micros(r2vPayload(720, 5, { src_video_urls: [video, video] }), {
        inputDurationSeconds: 6,
      })
    ).toBe(399648);
    expect(
      micros(
        r2vPayload(720, 5, {
          src_video_urls: [video],
          src_image_urls: [image],
        }),
        { inputDurationSeconds: 3 }
      )
    ).toBe(375264);
    expect(
      micros(r2vPayload(720, 5, { src_video_urls: [video] }), {
        inputDurationSeconds: 12,
      })
    ).toBe(451776);
    const missingVideo = r2v(720, 5, {
      src_video_urls: [video],
      reference_video_operation: "reference",
    });
    expect(missingVideo.usd).toBe(0);
    expect(missingVideo.warnings.join(" ")).toContain("$0.008688");
    expect(missingVideo.warnings.join(" ")).toContain("inputDurationSeconds");
    expect(missingVideo.warnings.join(" ")).not.toContain("input plus output");
    // An edit ignores duration_secs and bills the source length at the
    // requested height, plus 8688/s on that same length. No ten-second cap.
    expect(
      micros(
        r2vPayload(720, 5, {
          src_video_urls: [video],
          reference_video_operation: "edit",
        }),
        { inputDurationSeconds: 4 }
      )
    ).toBe(312768);
    expect(
      micros(
        r2vPayload(360, 5, {
          src_video_urls: [video],
          reference_video_operation: "edit",
        }),
        { durationSeconds: 4 }
      )
    ).toBe(127440);
    // A declared 13.346667 s. The free quote of the 640x360 sample was
    // 521802 promo micros (1043604 list): MachGen measured the file, and
    // 13.346667 rounds one micro lower. The pin is the full length, not
    // the ten-second extend cap (that would be 781920).
    expect(
      micros(
        r2vPayload(720, 5, {
          src_video_urls: [video],
          reference_video_operation: "edit",
        }),
        { inputDurationSeconds: 13.346667 }
      )
    ).toBe(1043603);
    const missingEdit = r2v(720, 5, {
      src_video_urls: [video],
      reference_video_operation: "edit",
    });
    expect(missingEdit.usd).toBe(0);
    expect(missingEdit.warnings.join(" ")).toContain("durationSeconds");
    expect(missingEdit.warnings.join(" ")).not.toContain(
      "MachGen renders an edit at its source's length"
    );
    // Two reference videos and only inputDurationSeconds still fail closed:
    // the rendered length is not the request's duration_secs.
    expect(
      r2v(
        720,
        5,
        { src_video_urls: [video, video], reference_video_operation: "edit" },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBe(0);
    // Extend: request height is ignored. 4 s of a 720p source plus 5 new
    // seconds is 382272 even when video_config.height is 360. Input past
    // ten seconds bills ten. 848x480 snaps up to 720; 640x360 stays 360;
    // 720x960 uses the short side (720, not the vertical 960); 1000 snaps
    // up to 1080. Pixels beat a conflicting inputResolution.
    const extend = (
      height: number,
      hints: CostHints,
      extra: Record<string, unknown> = {}
    ) =>
      r2v(
        height,
        5,
        {
          src_video_urls: [video],
          reference_video_operation: "extend",
          ...extra,
        },
        hints
      );
    expect(
      micros(
        {
          task_type: "R2V",
          src_video_urls: [video],
          reference_video_operation: "extend",
          video_config: { height: 360, duration_secs: 5 },
        },
        { inputDurationSeconds: 4, inputResolution: "720p" }
      )
    ).toBe(382272);
    expect(
      Math.round(
        extend(2160, { inputDurationSeconds: 4, inputResolution: "720" }).usd *
          1e6
      )
    ).toBe(382272);
    expect(
      Math.round(
        extend(720, {
          inputDurationSeconds: 13.346667,
          inputResolution: "360p",
        }).usd * 1e6
      )
    ).toBe(202740);
    expect(
      Math.round(
        extend(720, { inputDurationSeconds: 8.041667, inputResolution: "720p" })
          .usd * 1e6
      )
    ).toBe(417386);
    expect(
      Math.round(
        extend(360, {
          inputDurationSeconds: 4,
          inputWidth: 848,
          inputHeight: 480,
        }).usd * 1e6
      )
    ).toBe(382272);
    expect(
      Math.round(
        extend(2160, {
          inputDurationSeconds: 4,
          inputWidth: 640,
          inputHeight: 360,
          inputResolution: "2160p",
        }).usd * 1e6
      )
    ).toBe(150612);
    expect(
      Math.round(
        extend(360, {
          inputDurationSeconds: 4,
          inputWidth: 720,
          inputHeight: 960,
        }).usd * 1e6
      )
    ).toBe(382272);
    expect(
      Math.round(
        extend(360, {
          inputDurationSeconds: 4,
          inputWidth: 1000,
          inputHeight: 1000,
        }).usd * 1e6
      )
    ).toBe(556032);
    expect(
      Math.round(
        extend(
          720,
          { inputDurationSeconds: 4, inputResolution: "720p" },
          { src_image_urls: [image] }
        ).usd * 1e6
      )
    ).toBe(383952);
    const noTier = extend(720, { inputDurationSeconds: 4 });
    expect(noTier.usd).toBe(0);
    expect(noTier.warnings.join(" ")).toContain("inputResolution");
    expect(noTier.warnings.join(" ")).not.toContain(
      "missing required selector"
    );
    const tooTall = extend(720, {
      inputDurationSeconds: 4,
      inputWidth: 3000,
      inputHeight: 4000,
      inputResolution: "720p",
    });
    expect(tooTall.usd).toBe(0);
    expect(tooTall.warnings.join(" ")).toContain("short side");
    const noSource = quote(
      {
        task_type: "R2V",
        reference_video_operation: "extend",
        video_config: { height: 720, duration_secs: 5 },
      },
      { inputDurationSeconds: 4, inputResolution: "720p" }
    );
    expect(noSource.usd).toBe(0);
    expect(noSource.warnings.join(" ")).toContain("src_video_urls");
    // audio does not change the rate, and an upscale stays output-only.
    expect(
      micros({
        task_type: "T2V",
        video_config: { height: 720, duration_secs: 5, audio: true },
      })
    ).toBe(347520);
    const upscale = quote(
      {
        task_type: "UPSCALE",
        src_task_ids: ["source"],
        src_image_urls: [image],
        video_config: { height: 1080, duration_secs: 3 },
      },
      { inputDurationSeconds: 3 }
    );
    expect(upscale.usd).toBeCloseTo(0.104256, 8);
    expect(upscale.warnings).toEqual([]);
    expect(upscale.breakdown).not.toHaveProperty("extraUsd");
  });

  it("prices MiniMax-H3-Turbo at its list rate once its second promotion ended", () => {
    const now = turboPricebook("2027-01-01");
    for (const height of [480, 768]) {
      for (const video of [false, true]) {
        const label = `${height}p video=${video}`;
        const row = turboRow(now.prices, height, video);
        for (const asOf of ["2026-11-01", "2026-11-19"]) {
          const promo = turboRow(turboPricebook(asOf).prices, height, video);
          expect(promo.unit_price_micros, label).toBe(row.unit_price_micros);
          expect(promo.discounted_unit_price_micros, label).toBe(15000);
          expect(Date.parse(now.readAt), label).toBeGreaterThan(
            Date.parse(promo.discount_ends_at!)
          );
        }
        expect(row, label).toMatchObject({
          unit_price_micros: 20000,
          discount_percent: 0,
          discounted_unit_price_micros: null,
          discount_ends_at: null,
          generation_credit_percent: 0,
          uses_adapter: null,
        });
        // 4 s out, plus the 4 s read from a reference video.
        const result = estimate(
          {
            model: "MiniMax-H3-Turbo",
            task_type: video ? "R2V" : "T2V",
            video_config: { height, duration_secs: 4 },
            ...(video && { src_video_urls: ["https://example.com/clip.mp4"] }),
          },
          video ? { inputDurationSeconds: 4 } : undefined
        );
        expect(result.warnings, label).toEqual([]);
        expect(Math.round(result.usd * 1e6), label).toBe(
          (video ? 8 : 4) * row.unit_price_micros
        );
        expect(result.rateAsOf, label).toBe("2027-01-01");
      }
    }
  });
  it("prices exactly the models the evidence prices", () => {
    const priced = new Set(
      evidence.rows.filter((r) => r.prices).map((r) => r.apiModel)
    );
    // Image pricebook rows are independently verified in machgen-image.test.ts.
    for (const model of [
      "GPT-Image-2",
      "GPT-Image-2.5-Sunburst",
      "GPT-Image-2.5-Flare",
      "GPT-Image-2.6-Sunburst",
      "GPT-Image-2.6-Flare",
      "Nano-Banana-2",
      "Nano-Banana-2.1",
      // Docs page re-read 2026-11-20, not the 2026-10-30 image pricebook.
      "Seedream-5.5",
      // /pricing and /pricing.txt read 2026-12-07 (token-billed).
      "MAI-Image-2.7",
      "MAI-Image-2.7-Flash",
    ])
      priced.add(model);
    // Priced from the 2026-11-30 pricebook (the Gemini Omni tests).
    priced.add("Gemini-Omni-1.2-Flash");
    // Priced from the 2026-11-25 pricebook (the Seedance 2.5 Flash test).
    priced.add("Seedance-2.5-Flash");
    // Priced from the 2026-12-17 pricebook (the Kling 4.0 test).
    priced.add("Kling-v4");
    // Priced from the 2026-12-23 pricebook (machgen-seedance-2-6.test.ts).
    priced.add("Seedance-2.6");
    // Priced from the 2026-12-28 pricebook (machgen-kling-v4-5-preview.test.ts).
    priced.add("Kling-v4.5-preview");
    // Priced from the 2026-12-23 pricebook (machgen-muse-image-2.test.ts).
    priced.add("Muse-Image-2.0");
    // Priced from the 2026-12-18 pricebook (the Eleven v4 test).
    priced.add("Eleven-v4");
    // Priced from the 2026-12-18 pricebook (the Fish Audio S3 Pro test).
    priced.add("Fish-S3-Pro");
    // Priced from the 2026-12-18 pricebook (the Fish Audio Drama 3 test).
    priced.add("Fish-Drama-3");
    expect(Object.keys(PRICING.machgen).sort()).toEqual([...priced].sort());
    for (const row of evidence.rows.filter((r) => r.unpriced))
      expect(row.unpriced!.length, row.apiModel).toBeGreaterThan(0);
  });
  it("prices Eleven v4 speech per character at its 2026-12-18 pricebook row", () => {
    const fixture = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-eleven-v4-2026-12-18.json",
        "utf8"
      )
    ) as { pricebook: { unit: string; unit_price_micros: number } };
    expect(fixture.pricebook).toMatchObject({
      unit: "PER_CHARACTER",
      unit_price_micros: 80,
    });
    const row = PRICING.machgen["Eleven-v4"];
    expect(row).toMatchObject({ kind: "perUnit", unit: "characters" });
    const speech = (payload: Record<string, unknown>) =>
      computeEstimate({
        provider: "machgen",
        payload: { model: "Eleven-v4", ...payload },
      });
    const micros = (payload: Record<string, unknown>) =>
      Math.round(speech(payload).usd * 1e6);
    const voice = { voice_id: "JBFqnCBsd6RMkjVDRZzb" };
    // The recorded "Hello." billed 480 micros (machgen/eleven-v4-t2s).
    expect(
      micros({ task_type: "T2S", prompt: "Hello.", audio_config: voice })
    ).toBe(480);
    // Characters are code points, as MachGen's 400s count them.
    expect(micros({ task_type: "T2S", prompt: "héllo 👋" })).toBe(7 * 80);
    // T2D bills the text of every turn; its prompt is unused.
    expect(
      micros({
        task_type: "T2D",
        prompt: "ignored",
        audio_config: {
          turns: [
            { voice_id: "a", text: "Hi there." },
            { voice_id: "b", text: "Hello!" },
          ],
        },
      })
    ).toBe(15 * 80);
    expect(speech({ task_type: "T2S", prompt: "" })).toMatchObject({
      usd: 0,
      warnings: [
        "MachGen bills speech per character; set the T2S prompt or the text of every audio_config.turns entry.",
      ],
    });
    expect(
      speech({ task_type: "T2D", prompt: "", audio_config: {} }).warnings
    ).toHaveLength(1);
    expect(speech({ task_type: "T2V", prompt: "Hello." })).toMatchObject({
      usd: 0,
      warnings: ["@apicity/cost prices MachGen Eleven-v4 for T2S, T2D only."],
    });
  });
  it("prices Fish Audio S3 Pro speech per UTF-8 byte at its 2026-12-18 pricebook row", () => {
    const fixture = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-fish-s3-pro-2026-12-18.json",
        "utf8"
      )
    ) as { pricebook: { unit: string; unit_price_micros: number } };
    expect(fixture.pricebook).toMatchObject({
      unit: "PER_UTF8_BYTE",
      unit_price_micros: 15,
    });
    const row = PRICING.machgen["Fish-S3-Pro"];
    expect(row).toMatchObject({ kind: "perUnit", unit: "bytes" });
    const speech = (payload: Record<string, unknown>) =>
      computeEstimate({
        provider: "machgen",
        payload: { model: "Fish-S3-Pro", ...payload },
      });
    const micros = (payload: Record<string, unknown>) =>
      Math.round(speech(payload).usd * 1e6);
    const voice = { voice_id: "933563129e564b19a115bedd57b7406a" };
    // The recorded "Hello." (6 UTF-8 bytes) bills 90 micros (machgen/fish-s3-pro-t2s).
    expect(
      micros({ task_type: "T2S", prompt: "Hello.", audio_config: voice })
    ).toBe(90);
    // Multibyte characters bill by UTF-8 byte length (7 code points -> 11 bytes).
    expect(micros({ task_type: "T2S", prompt: "héllo 👋" })).toBe(11 * 15);
    // T2D bills UTF-8 bytes of `<|speaker:N|>text` lines joined by `\n`; prompt is unused.
    // "<|speaker:0|>Hi\n<|speaker:1|>Yo\n<|speaker:0|>Ok" = 15 + 1 + 15 + 1 + 15 = 47 bytes.
    expect(
      micros({
        task_type: "T2D",
        prompt: "ignored",
        audio_config: {
          turns: [
            { voice_id: "a", text: "Hi" },
            { voice_id: "b", text: "Yo" },
            { voice_id: "a", text: "Ok" },
          ],
        },
      })
    ).toBe(47 * 15);
    expect(speech({ task_type: "T2S", prompt: "" })).toMatchObject({
      usd: 0,
      warnings: [
        "MachGen bills Fish Audio speech per UTF-8 byte; set the T2S prompt or the voice_id and text of every audio_config.turns entry.",
      ],
    });
    expect(
      speech({ task_type: "T2D", prompt: "", audio_config: {} }).warnings
    ).toHaveLength(1);
    expect(
      speech({
        task_type: "T2D",
        prompt: "",
        audio_config: { turns: [{ voice_id: "a", text: "" }] },
      }).warnings
    ).toHaveLength(1);
    expect(speech({ task_type: "T2V", prompt: "Hello." })).toMatchObject({
      usd: 0,
      warnings: ["@apicity/cost prices MachGen Fish-S3-Pro for T2S, T2D only."],
    });
  });
  it("prices Fish Audio Drama 3 speech per UTF-8 byte at its 2026-12-18 pricebook row", () => {
    const fixture = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-fish-drama-3-2026-12-18.json",
        "utf8"
      )
    ) as {
      pricebook: {
        unit: string;
        unit_price_micros: number;
        task_type: string | null;
        discount_percent: number;
        generation_credit_percent: number;
      };
    };
    // One row for every task type, the 2026-12-15 promotion over.
    expect(fixture.pricebook).toMatchObject({
      unit: "PER_UTF8_BYTE",
      unit_price_micros: 50,
      task_type: null,
      discount_percent: 0,
      generation_credit_percent: 0,
    });
    const row = PRICING.machgen["Fish-Drama-3"];
    expect(row).toMatchObject({ kind: "perUnit", unit: "bytes" });
    const speech = (payload: Record<string, unknown>) =>
      computeEstimate({
        provider: "machgen",
        payload: { model: "Fish-Drama-3", ...payload },
      });
    const micros = (payload: Record<string, unknown>) =>
      Math.round(speech(payload).usd * 1e6);
    const voice = { voice_id: "933563129e564b19a115bedd57b7406a" };
    // The recorded "Hello." (6 UTF-8 bytes) bills 300 micros (machgen/fish-drama-3-t2s).
    expect(
      micros({ task_type: "T2S", prompt: "Hello.", audio_config: voice })
    ).toBe(300);
    // Multibyte characters bill by UTF-8 byte length (7 code points -> 11 bytes).
    expect(micros({ task_type: "T2S", prompt: "héllo 👋" })).toBe(11 * 50);
    // "<|speaker:0|>Hi\n<|speaker:1|>Yo" = 15 + 1 + 15 = 31 bytes.
    expect(
      micros({
        task_type: "T2D",
        prompt: "",
        audio_config: {
          turns: [
            { voice_id: "a", text: "Hi" },
            { voice_id: "b", text: "Yo" },
          ],
        },
      })
    ).toBe(31 * 50);
    expect(speech({ task_type: "T2S", prompt: "" })).toMatchObject({
      usd: 0,
      warnings: [
        "MachGen bills Fish Audio speech per UTF-8 byte; set the T2S prompt or the voice_id and text of every audio_config.turns entry.",
      ],
    });
    expect(speech({ task_type: "T2V", prompt: "Hello." })).toMatchObject({
      usd: 0,
      warnings: [
        "@apicity/cost prices MachGen Fish-Drama-3 for T2S, T2D only.",
      ],
    });
  });
  it("prices Kling 4.0 I2V and R2V at its 2026-12-17 pricebook rows", () => {
    const fixture = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-kling-v4-r2v-2026-12-17.json",
        "utf8"
      )
    ) as { pricebook: (PricebookRow & { unit: string; audio: null })[] };
    const image = "https://example.com/cat.jpg";
    const videoUrl = "https://example.com/clip.mp4";
    const kling = (
      task_type: "I2V" | "R2V" | "T2V",
      video: Record<string, unknown>,
      extra: Record<string, unknown> = {},
      costHints?: CostHints
    ) =>
      computeEstimate({
        provider: "machgen",
        payload: {
          model: "Kling-v4",
          task_type,
          prompt: "The cat slowly blinks.",
          src_image_urls: [image],
          video_config: video,
          ...extra,
        },
        costHints,
      });
    const rows = fixture.pricebook;
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      // Gross per second, no promotion, before a 15% Generation Credit;
      // no audio or task-type axis.
      expect(row).toMatchObject({
        model: "Kling-v4",
        task_type: null,
        audio: null,
        unit: "PER_SECOND",
        duration_start: null,
        duration_end: null,
        discount_percent: 0,
        discounted_unit_price_micros: null,
        generation_credit_percent: 15,
      });
    }
    const plain = rows.filter((r) => r.has_input_video === null);
    const withVideo = rows.filter((r) => r.has_input_video === true);
    expect(plain.map((r) => r.height).sort((a, b) => a! - b!)).toEqual([
      720, 1080, 2160,
    ]);
    expect(withVideo.map((r) => r.height).sort((a, b) => a! - b!)).toEqual([
      720, 1080, 2160,
    ]);
    // Without input video: both I2V and image-only R2V bill the same rows.
    for (const task of ["I2V", "R2V"] as const) {
      for (const row of plain) {
        for (const seconds of [3, 30]) {
          const estimate = kling(task, {
            height: row.height,
            duration_secs: seconds,
          });
          expect(estimate.warnings, `${task} ${row.height}p`).toEqual([]);
          expect(Math.round(estimate.usd * 1e6), `${task} ${row.height}p`).toBe(
            row.unit_price_micros * seconds
          );
        }
      }
    }
    // With reference video: lower rate on max(ceil(input) + output, 2 * output)
    // seconds (inputVideoMinBilledOutputMultiple: 2 in the web app contract).
    for (const row of withVideo) {
      // input 3 + output 3 = 6 == 2 * 3 -> 6 billed seconds.
      const equal = kling(
        "R2V",
        { height: row.height, duration_secs: 3 },
        { src_video_urls: [videoUrl] },
        { inputDurationSeconds: 3 }
      );
      expect(equal.warnings, `${row.height}p 3+3`).toEqual([]);
      expect(Math.round(equal.usd * 1e6), `${row.height}p 3+3`).toBe(
        row.unit_price_micros * 6
      );
      // input 3 + output 10 = 13 < 2 * 10 = 20 -> 20 billed seconds (2x floor).
      const floored = kling(
        "R2V",
        { height: row.height, duration_secs: 10 },
        { src_video_urls: [videoUrl] },
        { inputDurationSeconds: 3 }
      );
      expect(floored.warnings, `${row.height}p floor`).toEqual([]);
      expect(Math.round(floored.usd * 1e6), `${row.height}p floor`).toBe(
        row.unit_price_micros * 20
      );
      // Fractional input rounds up: ceil(4.2) + 3 = 8 > 2 * 3 = 6.
      const ceiled = kling(
        "R2V",
        { height: row.height, duration_secs: 3 },
        { src_video_urls: [videoUrl] },
        { inputDurationSeconds: 4.2 }
      );
      expect(ceiled.warnings, `${row.height}p ceil`).toEqual([]);
      expect(Math.round(ceiled.usd * 1e6), `${row.height}p ceil`).toBe(
        row.unit_price_micros * 8
      );
    }
    // Edit mode on Kling-v4 bills the requested duration_secs (not source length).
    const edit = kling(
      "R2V",
      { height: 1080, duration_secs: 5 },
      { src_video_urls: [videoUrl], reference_video_operation: "edit" },
      { inputDurationSeconds: 3 }
    );
    expect(edit.warnings).toEqual([]);
    expect(Math.round(edit.usd * 1e6)).toBe(141000 * 10);
    // Edit mode with Smart length (-1) needs both durationSeconds and inputDurationSeconds.
    const editSmart = kling(
      "R2V",
      { height: 720, duration_secs: -1 },
      { src_video_urls: [videoUrl], reference_video_operation: "edit" },
      { durationSeconds: 4, inputDurationSeconds: 4 }
    );
    expect(editSmart.warnings).toEqual([]);
    expect(Math.round(editSmart.usd * 1e6)).toBe(94000 * 8);
    // An end frame, HDR, a watermark, audio, aspect_ratio, image_roles,
    // audio_source or voice_references does not change the rate.
    const base = Math.round(
      kling("I2V", { height: 720, duration_secs: 3 }).usd * 1e6
    );
    expect(base).toBe(471000);
    for (const [task, video, extra] of [
      ["I2V", { dynamic_range: "hdr" }, {}],
      ["I2V", { watermark: true }, {}],
      ["I2V", { audio: false }, {}],
      ["I2V", {}, { src_image_urls: [image, image] }],
      ["I2V", {}, { src_image_urls: [image], keyframe_indices: [-1] }],
      ["R2V", { aspect_ratio: "16:9" }, {}],
      ["R2V", { dynamic_range: "hdr" }, {}],
      ["R2V", { watermark: true }, {}],
      ["R2V", { audio_source: "native" }, {}],
      ["R2V", { image_roles: ["reference_image"] }, {}],
      ["R2V", { voice_references: { narrator: "12345" } }, {}],
    ] as const)
      expect(
        Math.round(
          kling(task, { height: 720, duration_secs: 3, ...video }, extra).usd *
            1e6
        )
      ).toBe(base);
    // Smart length bills the generated seconds.
    expect(kling("I2V", { height: 720, duration_secs: -1 }).warnings).toEqual([
      "MachGen bills the generated length for duration_secs -1; pass costHints.durationSeconds.",
    ]);
    expect(
      Math.round(
        kling(
          "I2V",
          { height: 1080, duration_secs: -1 },
          {},
          { durationSeconds: 10 }
        ).usd * 1e6
      )
    ).toBe(2350000);
    // R2V reference video requires costHints.inputDurationSeconds.
    expect(
      kling(
        "R2V",
        { height: 720, duration_secs: 3 },
        { src_video_urls: [videoUrl] }
      ).warnings
    ).toEqual([
      "MachGen bills Kling-v4 reference videos at max(ceil(input) + output, 2 * output) seconds; pass costHints.inputDurationSeconds.",
    ]);
    // Non-empty element_ids fails closed: video characters change the rate and billed seconds.
    const withElements = kling("R2V", {
      height: 720,
      duration_secs: 3,
      element_ids: [123],
      element_handles: ["actor"],
    });
    expect(withElements.usd).toBe(0);
    expect(withElements.warnings).toEqual([
      "MachGen Kling-v4 video_config.element_ids can include video characters whose type and duration change the rate and billed seconds; an exact estimate is unavailable.",
    ]);
    // T2V is not priced yet.
    expect(kling("T2V", { height: 720, duration_secs: 3 }).warnings).toEqual([
      "@apicity/cost prices MachGen Kling-v4 for I2V, R2V only.",
    ]);
  });
  it("applies H3 graduated pricing, frame snapping and its I2V frame rates", () => {
    expect(
      estimate({ video_config: { height: 768, duration_secs: 30 } }).usd
    ).toBeCloseTo(0.9);
    expect(
      estimate({ video_config: { height: 480, duration_secs: 30 } }).usd
    ).toBeCloseTo(0.7875);
    expect(
      estimate({ video_config: { height: 480, num_frames: 22 } }).usd
    ).toBeCloseTo(0.035);
    expect(
      estimate({ task_type: "I2V", src_image_urls: ["a", "b"] }).usd
    ).toBeCloseTo(0.035);
    expect(
      estimate({ task_type: "R2V", src_image_urls: ["a"] }).usd
    ).toBeCloseTo(0.05);
    expect(
      estimate({
        task_type: "I2V",
        src_image_urls: ["a"],
        keyframe_indices: [-1],
      }).usd
    ).toBeCloseTo(0.035);
    expect(
      estimate({
        adapter: "example-adapter",
        video_config: { height: 768, duration_secs: 30 },
      }).usd
    ).toBeCloseTo(1.125);
    expect(
      estimate(
        { task_type: "R2V", src_video_urls: ["v"] },
        { inputDurationSeconds: 20 }
      ).usd
    ).toBeCloseTo(1.05);
  });
  it("prices every MiniMax-H3 T2V, I2V and R2V row of the 2026-12-10 pricebook", () => {
    const pricebook = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-h3-pricebook-2026-12-10.json",
        "utf8"
      )
    ) as {
      prices: Array<
        PricebookRow & {
          height: number;
          duration_start: number;
          duration_end: number;
        }
      >;
    };
    // Three modes, with and without an adapter, three heights, two windows.
    expect(pricebook.prices).toHaveLength(36);
    for (const row of pricebook.prices) {
      expect(row.discount_percent).toBe(0);
      expect(row.discounted_unit_price_micros).toBeNull();
      expect(row.generation_credit_percent).toBe(0);
    }
    // The micro-USD rate the pricebook bills for second `second`.
    const rate = (
      task: "T2V" | "I2V" | "R2V",
      adapter: boolean,
      height: number,
      second: number
    ) => {
      const rows = pricebook.prices.filter(
        (r) =>
          r.task_type === (task === "R2V" ? null : task) &&
          (task === "R2V" ? r.has_input_video === false : true) &&
          r.uses_adapter === (adapter ? true : null) &&
          r.height === height &&
          r.duration_start <= second &&
          second <= r.duration_end
      );
      expect(rows, `${task} ${adapter} ${height}p s${second}`).toHaveLength(1);
      return rows[0]!.unit_price_micros;
    };
    const h3 = (
      task: "T2V" | "I2V" | "R2V",
      adapter: boolean,
      height: number,
      seconds: number
    ) =>
      estimate({
        task_type: task,
        ...(task === "T2V" ? {} : { src_image_urls: ["https://x.test/a.jpg"] }),
        ...(adapter ? { adapter: "example-adapter" } : {}),
        video_config: { height, duration_secs: seconds },
      });
    for (const task of ["T2V", "I2V", "R2V"] as const)
      for (const adapter of [false, true])
        for (const height of [480, 768, 1440])
          for (let seconds = 1; seconds <= 30; seconds++) {
            let micros = 0;
            for (let second = 1; second <= seconds; second++)
              micros += rate(task, adapter, height, second);
            const result = h3(task, adapter, height, seconds);
            const label = `${task} adapter=${adapter} ${height}p ${seconds}s`;
            expect(result.usd, label).toBeCloseTo(micros / 1e6, 8);
            expect(result.warnings, label).toEqual([]);
          }
    // 1440p keeps its 1-15 s rate through 30 s; it was unpriced past 15 s.
    expect(h3("T2V", false, 1440, 30).usd).toBeCloseTo(3);
    expect(h3("I2V", true, 1440, 30).usd).toBeCloseTo(3.75);
    expect(h3("R2V", false, 1440, 16).usd).toBeCloseTo(1.92);
    expect(h3("R2V", true, 1440, 30).usd).toBeCloseTo(4.5);
  });
  it("prices MiniMax-H3 RECAST at its 2026-12-17 pricebook row on the output seconds", () => {
    const { pricebook } = JSON.parse(
      readFileSync(
        "tests/fixtures/machgen-evidence/machgen-recast-2026-12-17.json",
        "utf8"
      )
    ) as {
      pricebook: PricebookRow & {
        unit: string;
        duration_start: number | null;
        duration_end: number | null;
      };
    };
    // One 768p row: per second, no duration band, no promotion, no credit.
    expect(pricebook).toMatchObject({
      model: "MiniMax-H3",
      task_type: "RECAST",
      height: 768,
      unit: "PER_SECOND",
      unit_price_micros: 150000,
      duration_start: null,
      duration_end: null,
      has_input_video: null,
      uses_adapter: null,
      discount_percent: 0,
      discounted_unit_price_micros: null,
      generation_credit_percent: 0,
    });
    const recast = (seconds: number, extra: Record<string, unknown> = {}) =>
      computeEstimate({
        provider: "machgen",
        payload: {
          ...machgenRecastPayload(MACHGEN_SHARPEN_SOURCE, seconds),
          ...extra,
        },
      });
    // Flat through 30 s, with no 15 s step, and src_task_ids does not hide
    // the billed seconds: duration_secs is the source's length.
    for (let seconds = 1; seconds <= 30; seconds++) {
      const result = recast(seconds);
      expect(Math.round(result.usd * 1e6), `${seconds}s`).toBe(
        seconds * pricebook.unit_price_micros
      );
      expect(result.warnings, `${seconds}s`).toEqual([]);
    }
    // A 2.4 s source is sent as duration_secs 3 and billed as 3 s.
    expect(recast(2.4).usd).toBeCloseTo(0.45);
    expect(
      recast(1, { src_task_ids: undefined, src_video_urls: ["@input/a.mp4"] })
        .usd
    ).toBeCloseTo(0.15);
    // No length, no estimate.
    const missing = recast(1, { video_config: { height: 768, fps: 24 } });
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toEqual([
      "MachGen bills a recast by its source's length; set video_config.duration_secs to it, rounded up.",
    ]);
  });
  it("fails closed for unpriced and unknowable charges", () => {
    for (const overrides of [
      { video_config: { height: 1080, duration_secs: 1 } },
      { video_config: { height: 1440, duration_secs: 31 } },
      { video_config: { height: 480, duration_secs: 31 } },
      { video_config: { height: 480, duration_secs: 1, sharpen: true } },
      { src_task_ids: ["opaque"] },
      { model: "Unknown-Model" },
      { model: "Grok-Imagine-Video-1.5", task_type: "T2V" },
      { model: "Kling-o3", video_config: { height: 720, duration_secs: 5 } },
      { model: "LTX-2.3-Pro", video_config: { height: 540, duration_secs: 6 } },
      {
        model: "MiniMax-H3-Turbo",
        video_config: { height: 1080, duration_secs: 4 },
      },
      // 540p is in the grids (machgen-h3-heights-2026-11-18.json) but has
      // no pricebook row.
      { video_config: { height: 540, duration_secs: 4 } },
      {
        model: "MiniMax-H3-Turbo",
        video_config: { height: 540, duration_secs: 4 },
      },
      {
        model: "Vidu-Q3-Turbo",
        video_config: { height: 540, duration_secs: 17 },
      },
      {
        model: "Seedance-2.0-Fast",
        task_type: "R2V",
        src_video_urls: ["v"],
      },
    ]) {
      expect(estimate(overrides).usd).toBe(0);
      expect(estimate(overrides).warnings.length).toBeGreaterThan(0);
    }
    expect(
      estimate({ model: "Vidu-Q4-Preview", task_type: "T2V" }).warnings
    ).toEqual([
      "@apicity/cost prices MachGen Vidu-Q4-Preview for I2V, R2V only.",
    ]);
    expect(
      estimate({ video_config: { height: 540, duration_secs: 4 } }).warnings
    ).toEqual([
      "machgen 'MiniMax-H3': no rate for variant 't2v-i2v|540' (selectors: mode, adapter, height)",
    ]);
    expect(
      estimate({
        video_config: { height: 480, duration_secs: 1, sharpen: true },
      }).warnings
    ).toEqual([
      "MachGen publishes SHARPEN task rates (0.015 USD/s at 480p, 0.066 USD/s at 768p, none at 1440p) but not what video_config.sharpen adds to a generation; price a separate SHARPEN task instead.",
    ]);
  });
  it("requires duration hints for Smart length and input-video charges", () => {
    const smart = { video_config: { height: 480, duration_secs: -1 } };
    expect(estimate(smart).warnings.join()).toContain(
      "costHints.durationSeconds"
    );
    expect(estimate(smart, { durationSeconds: 10 }).usd).toBeCloseTo(0.35);
    const video = {
      model: "Seedance-2.5",
      task_type: "R2V",
      src_video_urls: ["v"],
      video_config: { height: 480, duration_secs: 4 },
    };
    expect(estimate(video).warnings.join()).toContain(
      "input plus output seconds"
    );
    expect(estimate(video, { inputDurationSeconds: 3 }).usd).toBeCloseTo(
      0.430416,
      6
    );
    expect(estimate(video, { inputDurationSeconds: -1 }).usd).toBe(0);
    expect(
      estimate({
        model: "Seedance-2.5",
        draft_source_task_id: "draft",
        video_config: { height: 480, duration_secs: 4 },
      }).usd
    ).toBeCloseTo(2.27448, 6);
  });
  it("prices the upscales the table cannot with MachGen's quote", async () => {
    const upscale = (model: string, height = 1080) => ({
      model,
      task_type: "UPSCALE",
      prompt: "",
      src_task_ids: ["source"],
      video_config: { height, duration_secs: 4 },
    });
    const topaz = upscale("Topaz-Video-Precision");
    for (const model of [
      "Topaz-Video-Precision",
      "Topaz-Video-Precision-Animation",
      "Topaz-Video-Generative",
      "Topaz-Video-Generative-Fast",
      "Vidu-Upscale-Pro",
    ])
      expect(isMachGenQuotePriced(upscale(model)), model).toBe(true);
    expect(isMachGenQuotePriced(upscale("MiniMax-H3", 1440))).toBe(false);
    expect(isMachGenQuotePriced(machgenPayload(0, "T2V"))).toBe(false);

    const asked: unknown[] = [];
    const quoted = await resolveMachGenUpscaleEstimate(topaz, async (req) => {
      asked.push(req);
      return { cost_micros: 149000 };
    });
    expect(asked).toEqual([topaz]);
    expect(quoted).toEqual({
      usd: 0.149,
      currency: "USD",
      source: "per-unit-table",
      breakdown: {},
      rateAsOf: null,
      warnings: [],
    });

    // Requests the table prices never reach the quote.
    const never = async (): Promise<{ cost_micros: number }> => {
      throw new Error("quote called");
    };
    const h3 = upscale("MiniMax-H3", 1440);
    expect(
      await resolveMachGenUpscaleEstimate(h3, never, {
        hints: { inputDurationSeconds: 5 },
      })
    ).toEqual(
      computeEstimate({
        provider: "machgen",
        payload: h3,
        costHints: { inputDurationSeconds: 5 },
      })
    );
    expect(
      (await resolveMachGenUpscaleEstimate(machgenPayload(0, "T2V"), never)).usd
    ).toBeCloseTo(0.035);

    // A failed or unusable answer degrades to the local estimate.
    const local = computeEstimate({ provider: "machgen", payload: topaz });
    expect(local.usd).toBe(0);
    const failed = await resolveMachGenUpscaleEstimate(topaz, async () => {
      throw new Error(
        "MachGen API error 400: UPSCALE target resolution must exceed the source video"
      );
    });
    expect(failed).toEqual({
      ...local,
      warnings: [
        ...local.warnings,
        "MachGen upscale quote failed for 'Topaz-Video-Precision': MachGen API error 400: UPSCALE target resolution must exceed the source video",
      ],
    });
    for (const answer of [{}, { cost_micros: -1 }, { cost_micros: "149000" }]) {
      const result = await resolveMachGenUpscaleEstimate(
        topaz,
        async () => answer as { cost_micros: number }
      );
      expect(result.usd, JSON.stringify(answer)).toBe(0);
      expect(result.warnings.at(-1)).toBe(
        "MachGen upscale quote for 'Topaz-Video-Precision' returned no usable cost_micros"
      );
    }
  });
  it("pins provenance, shared slugs and displays", () => {
    for (const [model, row] of Object.entries(PRICING.machgen)) {
      expect(row.source, model).toEqual(
        model === "Seedream-5.5"
          ? {
              url: "https://www.machgen.ai/docs/rest_api/models/seedream-5-5",
              asOf: "2026-11-20",
            }
          : model === "MAI-Image-2.7" || model === "MAI-Image-2.7-Flash"
            ? {
                url: "https://www.machgen.ai/pricing",
                asOf: "2026-12-07",
              }
            : !pricebookAsOf[model] &&
                row.kind === "perUnit" &&
                row.unit === "images"
              ? {
                  url: "https://api.machgen.ai/api/v0/billing/pricebook/public",
                  asOf: "2026-10-30",
                }
              : pricebookAsOf[model]
                ? {
                    url: "https://api.machgen.ai/api/v0/billing/pricebook/public",
                    asOf: pricebookAsOf[model],
                  }
                : {
                    url: "https://www.machgen.ai/pricing",
                    asOf: "2026-10-25",
                  }
      );
    }
    expect(MODEL_SLUGS.machgen).toEqual({
      "GPT-Image-2": "gi2",
      "GPT-Image-2.5-Sunburst": "gi2p5sb",
      "GPT-Image-2.5-Flare": "gi2p5fl",
      "GPT-Image-2.6-Sunburst": "gi2p6sb",
      "GPT-Image-2.6-Flare": "gi2p6fl",
      "Nano-Banana-2": "nb2",
      "Nano-Banana-2.1": "nb21",
      "Seedream-5.5": "sd5p5",
      "MAI-Image-2.7": "mai2p7",
      "MAI-Image-2.7-Flash": "mai2p7f",
      "Muse-Image-2.0": "musei2",
      "MiniMax-H3": "mmh3",
      "Seedance-2.5": "sd2p5",
      "Seedance-2.0": "sd2",
      "Alibaba-Wan-3.0": "wan3p0",
      "HappyHorse-1.1": "hh1p1",
      "Grok-Imagine-Video-1.5": "grokimgv1p5",
      "Wan2.2-A14B": "wan2p2",
      "LTX-2.3-Pro": "ltx2p3p",
      "Vidu-Q3-Turbo": "viduq3t",
      "Vidu-Q3-Pro": "viduq3p",
      "MiniMax-H3-Turbo": "mmh3t",
      "Seedance-2.0-Fast": "sd2f",
      "Seedance-2.0-Mini": "sd2m",
      "Kling-v3": "kling3",
      "Vidu-Q4-Preview": "viduq4",
      "Vidu-Q3-Pro-Fast": "viduq3pf",
      "Pixverse-V6": "pixv6",
      "Pixverse-C1": "pixc1",
      "HappyHorse-1.0": "hh",
      "Kling-o3": "klingo3",
      "Vidu-Q3": "viduq3",
      "Veo-3.1": "veo3p1",
      "Veo-3.1-Fast": "veo3p1f",
      "Grok-Imagine-Video": "grokimgv",
      "Gemini-Omni-1.2-Flash": "geminiomni1p2f",
      "Seedance-2.5-Flash": "sd2p5flash",
      "Kling-v4": "kling4",
      "Seedance-2.6": "sd2p6",
      "Kling-v4.5-preview": "kling4p5",
      "Eleven-v4": "elv4",
      "Fish-S3-Pro": "fishs3p",
      "Fish-Drama-3": "fishd3",
    });
    // A model another provider also sells shares its slug; the rest are new.
    const elsewhere = new Set(
      Object.entries(MODEL_SLUGS)
        .filter(([provider]) => provider !== "machgen")
        .flatMap(([, slugs]) => Object.values(slugs))
    );
    const own = [
      "ltx2p3p",
      "viduq3t",
      "viduq3p",
      "mmh3t",
      "viduq3pf",
      "pixc1",
      "viduq3",
      "fishs3p",
      "fishd3",
    ];
    for (const slug of Object.values(MODEL_SLUGS.machgen))
      expect(elsewhere.has(slug), slug).toBe(!own.includes(slug));
    expect(Object.keys(MODEL_DISPLAY.machgen)).toEqual(
      Object.keys(MODEL_SLUGS.machgen)
    );
  });
});

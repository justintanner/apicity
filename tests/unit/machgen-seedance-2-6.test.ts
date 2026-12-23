import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeEstimate, type CostHints } from "@apicity/cost";
import {
  MACHGEN_VIDEO_GRIDS,
  MACHGEN_VIDEO_MODEL_TASK_TYPES,
  MachGenGenerateRequestSchema,
} from "@apicity/machgen/zod";

const MODEL = "Seedance-2.6";
// This account's model list, the public pricebook and MachGen's free 400s,
// all read 2026-12-23 (ac-ph7zcr).
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-seedance-2-6-2026-12-23.json",
    "utf8"
  )
) as {
  probes: Array<{
    label: string;
    request: Record<string, unknown>;
    status: number;
    response: string;
  }>;
  modelList: {
    surfaces: string[];
    r2vReferences: { images: number; videos: number; audios: number };
    operations: Record<string, unknown>;
    lastFrame: boolean;
  };
  pricebook: Array<{
    height: number;
    has_input_video: boolean;
    task_type: string | null;
    unit: string;
    unit_price_micros: number;
    discount_percent: number;
    generation_credit_percent: number;
  }>;
};

const errors = (request: Record<string, unknown>) => {
  const result = MachGenGenerateRequestSchema.safeParse(request);
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};
const urls = (n: number, ext: string) =>
  Array.from({ length: n }, (_, i) => `https://example.com/${i}.${ext}`);
const r2v = (overrides: Record<string, unknown>) =>
  errors({
    model: MODEL,
    task_type: "R2V",
    prompt: "The cat slowly blinks.",
    video_config: { height: 720, duration_secs: 4, aspect_ratio: "adaptive" },
    ...overrides,
  });

describe("MachGen Seedance 2.6 contract", () => {
  it("takes the model list's generate surfaces and limits", () => {
    expect(evidence.modelList.surfaces).toEqual(["F2F", "I2V", "R2V", "T2V"]);
    expect(MACHGEN_VIDEO_MODEL_TASK_TYPES[MODEL]).toEqual([
      "T2V",
      "I2V",
      "R2V",
    ]);
    const grid = MACHGEN_VIDEO_GRIDS[MODEL]!;
    expect(grid.R2V?.references).toEqual(evidence.modelList.r2vReferences);
    expect([...grid.R2V!.operations!].sort()).toEqual(
      Object.keys(evidence.modelList.operations).sort()
    );
    expect(grid.I2V?.endFrame).toBe(evidence.modelList.lastFrame);
  });

  it("refuses each grid request MachGen refused, for the same field", () => {
    const grid = evidence.probes.filter((p) =>
      /-(height|ratio|duration)/.test(p.label)
    );
    expect(grid).toHaveLength(9);
    for (const { label, request, status, response } of grid) {
      expect(status, label).toBe(400);
      // "Seedance-2.6 does not support T2V height=999", before the values.
      const rule = response.split(";")[0]!;
      const field = /(height|aspect_ratio|duration_secs)=/.exec(rule)![1];
      const ours = errors(request).filter((issue) =>
        issue.startsWith(`video_config.${field}: `)
      );
      expect(ours, label).toHaveLength(1);
      // 2:1 is no MachGen ratio at all, so the shared enum refuses it first.
      if (!rule.includes("'2:1'")) expect(ours[0], label).toContain(rule);
    }
    const images = evidence.probes.find((p) => p.label === "i2v-images-3")!;
    expect(errors(images.request)).toContain(
      `src_image_urls: ${images.response}`
    );
  });

  it("accepts every reference count up to the model's own caps", () => {
    const all = {
      src_image_urls: urls(30, "jpg"),
      src_video_urls: urls(10, "mp4"),
      src_audio_urls: urls(10, "mp3"),
    };
    expect(r2v(all)).toEqual([]);
    expect(r2v({ src_image_urls: urls(31, "jpg") })).toEqual([
      "src_image_urls: Seedance-2.6 R2V accepts at most 30 reference images; got 31",
    ]);
    expect(r2v({ src_video_urls: urls(11, "mp4") })).toEqual([
      "src_video_urls: Seedance-2.6 R2V accepts at most 10 reference videos; got 11",
    ]);
    expect(r2v({ src_audio_urls: urls(11, "mp3") })).toEqual([
      "src_audio_urls: Seedance-2.6 R2V accepts at most 10 reference audio clips; got 11",
    ]);
  });

  it("keeps the 3-clip audio cap on every other model and task", () => {
    const audio = (model: string, task_type: string, n: number) =>
      r2v({
        model,
        task_type,
        src_image_urls: urls(1, "jpg"),
        src_audio_urls: urls(n, "mp3"),
      }).filter((issue) => issue.startsWith("src_audio_urls"));
    for (const [model, task] of [
      ["Seedance-2.5", "R2V"],
      ["Vidu-Q9-Max", "R2V"],
      ["Seedance-2.6", "T2V"],
      ["Seedance-2.6", "I2V"],
      ["GPT-Image-2", "I2I"],
    ] as const) {
      expect(audio(model, task, 3), `${model} ${task}`).toEqual([]);
      expect(audio(model, task, 4), `${model} ${task}`).toEqual([
        `src_audio_urls: ${task} accepts at most 3 reference audio clips; got 4`,
      ]);
    }
    // A grid with its own audio cap reports that one alone.
    expect(audio("Seedance-2.0", "R2V", 4)).toEqual([
      "src_audio_urls: Seedance-2.0 R2V accepts at most 3 reference audio clips; got 4",
    ]);
  });

  it("takes edit and extend on a reference video", () => {
    for (const reference_video_operation of ["reference", "edit", "extend"])
      expect(
        r2v({ src_video_urls: urls(1, "mp4"), reference_video_operation })
      ).toEqual([]);
  });
});

describe("MachGen Seedance 2.6 pricing", () => {
  const estimate = (payload: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({
      provider: "machgen",
      payload: { model: MODEL, prompt: "The cat slowly blinks.", ...payload },
      costHints,
    });
  const clip = { task_type: "R2V", src_video_urls: urls(1, "mp4") };

  it("matches every public pricebook row", () => {
    expect(evidence.pricebook).toHaveLength(6);
    for (const row of evidence.pricebook) {
      expect(row).toMatchObject({
        task_type: null,
        unit: "PER_SECOND",
        discount_percent: 0,
        generation_credit_percent: 15,
      });
      const { height, has_input_video, unit_price_micros } = row;
      const video_config = { height, duration_secs: has_input_video ? 4 : 10 };
      // A reference video's 6 s bill on top of the 4 s output.
      const results = has_input_video
        ? [estimate({ ...clip, video_config }, { inputDurationSeconds: 6 })]
        : ["T2V", "I2V", "R2V"].map((task_type) =>
            estimate({ task_type, video_config })
          );
      for (const result of results) {
        expect(result.warnings).toEqual([]);
        expect(result.rateAsOf).toBe("2026-12-23");
        expect(Math.round(result.usd * 1e6), JSON.stringify(row)).toBe(
          10 * unit_price_micros
        );
      }
    }
  });

  it("bills an edit for the source's length in and out", () => {
    const edit = {
      ...clip,
      reference_video_operation: "edit",
      video_config: { height: 720, duration_secs: 4 },
    };
    expect(estimate(edit, { inputDurationSeconds: 6 }).usd).toBeCloseTo(
      12 * 0.1512,
      10
    );
    expect(estimate(edit).usd).toBe(0);
  });

  it("fails closed on 480p, a Smart length and an unknown clip length", () => {
    const usd = (payload: Record<string, unknown>) => {
      const result = estimate(payload);
      expect(result.warnings.length).toBeGreaterThan(0);
      return result.usd;
    };
    const config = { height: 720, duration_secs: 4 };
    expect(
      usd({ task_type: "T2V", video_config: { ...config, height: 480 } })
    ).toBe(0);
    expect(
      usd({ task_type: "T2V", video_config: { ...config, duration_secs: -1 } })
    ).toBe(0);
    expect(usd({ ...clip, video_config: config })).toBe(0);
  });
});

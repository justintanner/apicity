import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  Kling45PreviewTextToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { textClipPrompt } from "../../street-scene-helpers";

const model = "kling-4.5-preview/text-to-video";
const schema = Kling45PreviewTextToVideoRequestSchema;
const prompt = textClipPrompt("floodStreet");
const parse = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input });

describe("Kling 4.5 Preview text-to-video", () => {
  it("uses the model guard and leaves duration and resolution up to KIE", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
    expect(
      CreateTaskRequestSchema.parse({ model, input: { prompt } }).input
    ).toEqual({ prompt, aspect_ratio: "auto", draft: false });
    expect(parse({}).success).toBe(false);
    expect(parse({ prompt: "" }).success).toBe(false);
    expect(parse({ prompt, draft: true }).data?.input).toEqual({
      prompt,
      aspect_ratio: "auto",
      draft: true,
    });
    expect(parse({ prompt, draft: true, resolution: "480p" }).success).toBe(
      true
    );
    expect(
      parse({ prompt, draft: true, resolution: "1080p" }).error?.issues
    ).toMatchObject([{ path: ["input", "resolution"] }]);
  });

  it("applies the shared weighted prompt limit to text-only requests", () => {
    const english = prompt
      .repeat(Math.ceil(52000 / prompt.length))
      .slice(0, 52000);
    const thai = "ตัวเงินตัวทอง".repeat(2000).slice(0, 20000);
    for (const limit of [
      english,
      thai,
      english.slice(0, 26000) + thai.slice(0, 10000),
    ]) {
      expect(parse({ prompt: limit }).success).toBe(true);
      expect(parse({ prompt: limit + "." }).success).toBe(false);
    }
  });

  it.each([3, 45])("takes %d seconds at 1080p", (duration) => {
    expect(parse({ prompt, duration, resolution: "1080p" }).success).toBe(true);
  });

  it.each([
    { duration: 2 },
    { duration: 46 },
    { duration: 3.5 },
    { duration: "3" },
    { draft: "true" },
    { resolution: "720p" },
    { aspect_ratio: "2:3" },
    { sound: false },
    { image_urls: ["https://example.com/street.jpg"] },
    { first_frame_url: "https://example.com/street.jpg" },
  ])("rejects unsupported input %j", (extra) => {
    expect(parse({ prompt, ...extra }).success).toBe(false);
  });

  it("describes the same five inputs and seven aspect ratios it accepts", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("video");
    expect(Object.keys(fields)).toEqual(Object.keys(schema.shape.input.shape));
    expect(fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 52000,
    });
    const ratios = ["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];
    expect(fields.aspect_ratio.default).toBe("auto");
    expect(fields.aspect_ratio.enum).toHaveLength(ratios.length);
    for (const aspect_ratio of ratios) {
      expect(fields.aspect_ratio.enum).toContain(aspect_ratio);
      expect(parse({ prompt, aspect_ratio }).success).toBe(true);
    }
    expect(fields.duration).toMatchObject({
      type: "integer",
      minimum: 3,
      maximum: 45,
    });
    expect(fields.resolution.enum).toEqual(["480p", "1080p"]);
    expect(fields.resolution.default).toBeUndefined();
    expect(fields.duration.default).toBeUndefined();
    expect(fields.draft.default).toBe(false);
  });
});

describe("Kling 4.5 Preview text-to-video pricing", () => {
  function estimate(input: Record<string, unknown>, durationSeconds?: number) {
    return computeEstimate({
      provider: "kie",
      payload: { model, input: { prompt, ...input } },
      costHints: { durationSeconds },
    });
  }

  it("uses the dated text-to-video price card", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/kling-4-5?model=kling-4.5-preview%2Ftext-to-video",
      asOf: "2026-12-27",
    });
  });

  it.each([
    [{ resolution: "480p" }, 0.059],
    [{ draft: true }, 0.059],
    [{ resolution: "1080p" }, 0.221],
    [{}, 0.221],
  ])("prices output seconds for %j", (input, rate) => {
    const result = estimate({ ...input, duration: 3 }, 30);
    expect(result.usd).toBeCloseTo(3 * rate, 12);
    expect(result.breakdown).toMatchObject({ units: 3, unit: "seconds" });
    expect(result.warnings).toEqual([]);
  });

  it("estimates 30 seconds when the prompt states no length", () => {
    const result = estimate({});
    expect(result.usd).toBeCloseTo(6.63, 12);
    expect(result.breakdown).toMatchObject({ units: 30 });
    expect(result.warnings).toEqual([
      expect.stringMatching(/30 s.*costHints\.durationSeconds/),
    ]);
    expect(estimate({ draft: true }).usd).toBeCloseTo(30 * 0.059, 12);
  });

  it("takes a prompt's stated length from the caller when duration is omitted", () => {
    const input = { prompt: `A 5-second video. ${prompt}` };
    const result = estimate(input, 5);
    expect(result.usd).toBeCloseTo(5 * 0.221, 12);
    expect(result.warnings).toEqual([]);
  });

  it("never substitutes a hint or the fallback for malformed input", () => {
    for (const input of [
      { duration: null },
      { resolution: "720p", duration: 3 },
    ]) {
      const result = estimate(input, 5);
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});

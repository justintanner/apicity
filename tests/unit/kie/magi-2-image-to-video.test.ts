import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  KieMediaModelSchema,
  Magi2ImageToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

// Contract: https://docs.kie.ai/market/magi-2/image-to-video (read
// 2026-12-27; the free GET /api/v1/models/magi-2/image-to-video/schema
// matches).
const model = "magi-2/image-to-video" as const;
const schema = Magi2ImageToVideoRequestSchema;
const base = {
  first_frame_url: "https://example.com/first.jpg",
  prompt: "He waves.",
};

const accepts = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input }).success;
const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("MAGI-2 image-to-video schema", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  // One version and no alias grammar: an unlisted id is a typo until KIE
  // documents it.
  it.each([
    "magi-2/image-to-video-bogus",
    "magi-3/image-to-video",
    "magi-2",
    "magi2/image-to-video",
    "sand-ai/magi-2/image-to-video",
    "MAGI-2/image-to-video",
  ])("does not list %s", (id) => {
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
    expect(KieMediaModelSchema.safeParse(id).success).toBe(false);
  });

  it("requires a first frame and a prompt", () => {
    expect(accepts(base)).toBe(true);
    expect(accepts({ first_frame_url: base.first_frame_url })).toBe(false);
    expect(accepts({ prompt: base.prompt })).toBe(false);
  });

  it("fills in KIE's documented defaults and leaves the rest out", () => {
    expect(CreateTaskRequestSchema.parse({ model, input: base }).input).toEqual(
      { ...base, duration: 5, resolution: "1080p", generate_audio: true }
    );
  });

  it("accepts every documented field together", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://example.com/callback",
        input: {
          ...base,
          last_frame_url: "https://example.com/last.webp",
          duration: 30,
          resolution: "1080p",
          generate_audio: false,
          seed: 0,
        },
      }).success
    ).toBe(true);
  });

  it.each([
    ["prompt", "a", true],
    ["prompt", "a".repeat(15000), true],
    ["prompt", "", false],
    ["prompt", "a".repeat(15001), false],
    ["duration", 4, true],
    ["duration", 30, true],
    ["duration", 3, false],
    ["duration", 31, false],
    ["duration", 4.5, false],
    ["duration", -1, false],
    ["duration", "4", false],
    ["resolution", "720p", false],
    ["resolution", "1080P", false],
    ["generate_audio", "true", false],
    ["seed", 2147483647, true],
    ["seed", 2147483648, false],
    ["seed", -1, false],
    ["seed", 1.5, false],
    ["first_frame_url", "first.jpg", false],
    ["first_frame_url", "data:image/png;base64,AAAA", false],
    ["last_frame_url", "last.jpg", false],
  ])("checks %s (case %#)", (field, value, ok) => {
    expect(accepts({ ...base, [field]: value })).toBe(ok);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("video");
    expect(Object.keys(fields)).toEqual(Object.keys(schema.shape.input.shape));
    expect(Object.keys(fields).filter((name) => fields[name].required)).toEqual(
      ["first_frame_url", "prompt"]
    );
    expect(fields.prompt).toMatchObject({ minLength: 1, maxLength: 15000 });
    expect(fields.duration).toMatchObject({
      minimum: 4,
      maximum: 30,
      default: 5,
    });
    expect(fields.resolution).toMatchObject({
      enum: ["1080p"],
      default: "1080p",
    });
    expect(fields.generate_audio).toMatchObject({ default: true });
    expect(fields.seed).toMatchObject({ minimum: 0, maximum: 2147483647 });
  });
});

describe("MAGI-2 image-to-video pricing", () => {
  it("cites the feed anchor", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/magi-2?model=magi-2%2Fimage-to-video",
      asOf: "2026-12-27",
    });
  });

  it.each([
    ["the recorded 4 s clip", { duration: 4 }, 0.352],
    ["the default 5 s when duration is omitted", {}, 0.44],
    ["the longest clip", { duration: 30, resolution: "1080p" }, 2.64],
  ])("prices %s", (_name, input, usd) => {
    const result = estimate({ ...base, ...input });
    expect(result.usd).toBeCloseTo(usd, 12);
    expect(result.warnings).toEqual([]);
  });

  it("charges the same without sound and with a last frame", () => {
    const usd = estimate({ ...base, duration: 4 }).usd;
    for (const extra of [
      { generate_audio: false },
      { last_frame_url: "https://example.com/last.jpg" },
    ])
      expect(estimate({ ...base, duration: 4, ...extra }).usd).toBe(usd);
  });

  it("fails closed on a null duration or an unpriced resolution", () => {
    for (const input of [{ duration: null }, { resolution: "4k" }]) {
      const result = estimate({ ...base, ...input });
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});

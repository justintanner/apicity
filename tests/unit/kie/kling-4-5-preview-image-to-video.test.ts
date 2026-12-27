import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  Kling45PreviewImageToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

// Contract: https://docs.kie.ai/market/kling/v4-5-preview-image-to-video
// (read 2026-12-27; the free
// GET /api/v1/models/kling-4.5-preview/image-to-video/schema matches).
const model = "kling-4.5-preview/image-to-video" as const;
const schema = Kling45PreviewImageToVideoRequestSchema;
const first_frame_url = "https://example.com/first.jpg";
const last_frame_url = "https://example.com/last.jpg";
const CREDIT = 0.005;

const accepts = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input }).success;
const issues = (input: Record<string, unknown>) =>
  (schema.safeParse({ model, input }).error?.issues ?? []).map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
  computeEstimate({
    provider: "kie",
    payload: { model, input },
    ...(durationSeconds === undefined
      ? {}
      : { costHints: { durationSeconds } }),
  });

describe("Kling 4.5 Preview image-to-video schema", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires only the first frame", () => {
    expect(accepts({ first_frame_url })).toBe(true);
    expect(accepts({})).toBe(false);
    expect(accepts({ prompt: "He waves." })).toBe(false);
  });

  it("takes a last frame only together with a first frame", () => {
    expect(accepts({ first_frame_url, last_frame_url })).toBe(true);
    expect(accepts({ last_frame_url })).toBe(false);
  });

  // A resolution default here would turn a plain draft into the refused 1080p
  // draft and would hide KIE's draft-dependent default.
  it("leaves KIE's resolution and duration defaults to KIE", () => {
    expect(
      CreateTaskRequestSchema.parse({ model, input: { first_frame_url } }).input
    ).toEqual({ first_frame_url, draft: false });
  });

  it("accepts the documented example request", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt: "This is a 10-second video.",
          first_frame_url,
          resolution: "1080p",
          duration: 10,
        },
      }).success
    ).toBe(true);
  });

  it("refuses a 1080p draft and takes a draft at 480p or with no resolution", () => {
    expect(accepts({ first_frame_url, draft: true })).toBe(true);
    expect(accepts({ first_frame_url, draft: true, resolution: "480p" })).toBe(
      true
    );
    expect(
      accepts({ first_frame_url, draft: false, resolution: "1080p" })
    ).toBe(true);
    expect(
      issues({ first_frame_url, draft: true, resolution: "1080p" })
    ).toEqual([
      {
        path: "input.resolution",
        message: expect.stringMatching(/draft true makes a 480p draft/),
      },
    ]);
  });

  it.each(["480P", "720p", "4k"])("rejects resolution %s", (resolution) => {
    expect(accepts({ first_frame_url, resolution })).toBe(false);
  });

  it.each([3, 45])("accepts a %d s duration", (duration) => {
    expect(accepts({ first_frame_url, duration })).toBe(true);
  });

  it.each([2, 46, 5.5, -1, "10", null])("rejects duration %j", (duration) => {
    expect(accepts({ first_frame_url, duration })).toBe(false);
  });

  it.each(["first.jpg", "data:image/png;base64,AAAA", ""])(
    "rejects the frame %j, which is not a public URL",
    (url) => {
      expect(accepts({ first_frame_url: url })).toBe(false);
      expect(accepts({ first_frame_url, last_frame_url: url })).toBe(false);
    }
  );

  it("refuses fields the model does not have", () => {
    for (const field of [
      { aspect_ratio: "16:9" },
      { sound: true },
      { image_urls: [first_frame_url] },
    ])
      expect(accepts({ first_frame_url, ...field })).toBe(false);
  });

  // English / 52,000 + other / 20,000 must not exceed 1.
  it.each([
    ["52,000 English characters", "a".repeat(52000), true],
    ["52,001 English characters", "a".repeat(52001), false],
    ["20,000 Thai characters", "ก".repeat(20000), true],
    ["20,001 Thai characters", "ก".repeat(20001), false],
    ["half of each", "a".repeat(26000) + "ก".repeat(10000), true],
    ["half of each and one more", "a".repeat(26000) + "ก".repeat(10001), false],
    ["20,000 emoji, counted once each", "🦎".repeat(20000), true],
    ["an empty prompt", "", true],
  ])("bounds the prompt: %s", (_name, prompt, ok) => {
    expect(accepts({ first_frame_url, prompt })).toBe(ok);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("video");
    expect(Object.keys(fields)).toEqual(Object.keys(schema.shape.input.shape));
    expect(fields.first_frame_url.required).toBe(true);
    for (const name of ["prompt", "last_frame_url", "resolution", "duration"])
      expect(fields[name].required).toBeUndefined();
    expect(fields.resolution).toMatchObject({ enum: ["480p", "1080p"] });
    expect(fields.resolution.default).toBeUndefined();
    expect(fields.duration).toMatchObject({ minimum: 3, maximum: 45 });
    expect(fields.duration.default).toBeUndefined();
    expect(fields.draft).toMatchObject({ type: "boolean", default: false });
  });
});

describe("Kling 4.5 Preview image-to-video pricing", () => {
  it("cites the feed anchor", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/kling-4-5?model=kling-4.5-preview%2Fimage-to-video",
      asOf: "2026-12-27",
    });
  });

  it("prices the recorded 3 s 480p clip at 35.4 credits", () => {
    const result = estimate({
      prompt: "He waves.",
      first_frame_url,
      resolution: "480p",
      duration: 3,
    });
    expect(result.usd).toBeCloseTo(35.4 * CREDIT, 12);
    expect(result.breakdown).toMatchObject({ units: 3, unit: "seconds" });
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["1080p", { resolution: "1080p" }, 44.2],
    ["1080p when resolution is omitted", {}, 44.2],
    ["480p for a draft with no resolution", { draft: true }, 11.8],
    ["480p for a 480p draft", { draft: true, resolution: "480p" }, 11.8],
  ])("prices a second at %s", (_name, input, credits) => {
    const result = estimate({ first_frame_url, duration: 10, ...input });
    expect(result.usd).toBeCloseTo(10 * credits * CREDIT, 12);
    expect(result.warnings).toEqual([]);
  });

  it("adds nothing for a last frame", () => {
    const input = { first_frame_url, resolution: "480p", duration: 5 };
    expect(estimate({ ...input, last_frame_url }).usd).toBe(
      estimate(input).usd
    );
  });

  // 30 x 44.2 = 1,326 credits: what the fields' own defaults cost.
  it.each([undefined, "", "  \n"])(
    "prices an omitted duration at 30 s when the prompt is %j",
    (prompt) => {
      const result = estimate({ first_frame_url, prompt });
      expect(result.usd).toBeCloseTo(6.63, 12);
      expect(result.warnings).toEqual([]);
    }
  );

  it("does not guess the length a prompt may state", () => {
    const input = { first_frame_url, prompt: "A 5-second video of a wai." };
    const unknown = estimate(input);
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings).toEqual([
      expect.stringMatching(
        /duration is omitted.*or 30 s when it states none.*costHints\.durationSeconds/
      ),
    ]);
    const hinted = estimate(input, 5);
    expect(hinted.usd).toBeCloseTo(5 * 44.2 * CREDIT, 12);
    expect(hinted.warnings).toEqual([]);
  });

  it("prices the sent duration over a hint", () => {
    expect(
      estimate({ first_frame_url, resolution: "480p", duration: 3 }, 20).usd
    ).toBeCloseTo(35.4 * CREDIT, 12);
  });

  it("fails closed on a null duration or an unpriced resolution", () => {
    for (const input of [
      { first_frame_url, resolution: "480p", duration: null },
      { first_frame_url, resolution: "720p", duration: 3 },
    ]) {
      const result = estimate(input);
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});

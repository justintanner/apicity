import { describe, it, expect, vi } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  KieMediaModelSchema,
  Omnihuman20RequestSchema,
  Omnihuman20TaskResultJsonSchema,
  type Omnihuman20Request,
} from "../../packages/provider/kie/src/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { TEST_PAYGATE_SECRET, mintKieCreateTaskOtp } from "../harness";

const MODEL = "omnihuman-2-0";
const IMAGE = "https://example.com/portrait.png";
const AUDIO = "https://example.com/speech.wav";

// The docs' own example payload (2026-10-25), callBackUrl aside.
const INPUT = {
  image_urls: [
    "https://static.aiquickdraw.com/tools/example/1792734497529_2RcDODp8.png",
  ],
  audio_url:
    "https://static.aiquickdraw.com/tools/example/1792734490067_FvBSDOOl.wav",
  prompt:
    "A museum guide explains how starlight lets us look into the universe’s past in a friendly, engaging manner.",
  enable_watermark: true,
};

const parse = (input: Record<string, unknown>) =>
  Omnihuman20RequestSchema.safeParse({ model: MODEL, input });
const without = (input: Record<string, unknown>, field: string) =>
  Object.fromEntries(Object.entries(input).filter(([key]) => key !== field));

function mockProvider(fetch: typeof globalThis.fetch) {
  return createKie({
    apiKey: "test-key",
    baseURL: "https://api.kie.ai",
    fetch,
    paygate: { secret: TEST_PAYGATE_SECRET },
  });
}

describe("OmniHuman 2.0 createTask model", () => {
  it("is a listed, guarded model accepted by the createTask union", () => {
    expect(KieMediaModelSchema.safeParse(MODEL).success).toBe(true);
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(Omnihuman20RequestSchema);
    expect(
      CreateTaskRequestSchema.safeParse({ model: MODEL, input: INPUT }).success
    ).toBe(true);
  });

  it("requires the image and the audio, and defaults the watermark on", () => {
    for (const field of ["image_urls", "audio_url"]) {
      expect(parse(without(INPUT, field)).success, field).toBe(false);
    }

    const parsed = parse({ image_urls: [IMAGE], audio_url: AUDIO });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.input.enable_watermark).toBe(true);
    expect(parsed.data?.input.prompt).toBeUndefined();
    expect(
      parse({ ...INPUT, enable_watermark: false }).data?.input.enable_watermark
    ).toBe(false);
  });

  it.each([
    ["no image", { image_urls: [] }],
    ["two images", { image_urls: [IMAGE, IMAGE] }],
    ["a bare image file name", { image_urls: ["portrait.png"] }],
    ["an image string instead of an array", { image_urls: IMAGE }],
    ["a bare audio file name", { audio_url: "speech.wav" }],
    ["a prompt over 300 characters", { prompt: "x".repeat(301) }],
    ["a string watermark switch", { enable_watermark: "false" }],
  ])("rejects %s", (_label, patch) => {
    expect(parse({ ...INPUT, ...patch }).success).toBe(false);
  });

  it("accepts a 300-character prompt", () => {
    expect(parse({ ...INPUT, prompt: "x".repeat(300) }).success).toBe(true);
  });

  it("rejects a callBackUrl that is not a URL", () => {
    expect(
      Omnihuman20RequestSchema.safeParse({
        model: MODEL,
        input: INPUT,
        callBackUrl: "callback",
      }).success
    ).toBe(false);
  });

  it("rejects a 1.5-shaped request before any fetch", async () => {
    const mockFetch = vi.fn();
    // 1.5 sends one image as image_url; 2.0 takes a one-element image_urls.
    // Invalid by construction, so the cast is what lets the guard see it.
    const request = {
      model: MODEL,
      input: { image_url: IMAGE, audio_url: AUDIO },
    } as unknown as Omnihuman20Request;

    await expect(
      mockProvider(mockFetch).post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({
      name: "KieError",
      status: 400,
      message: expect.stringContaining("input.image_urls"),
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("validates the task result JSON", () => {
    const clip =
      "https://static.aiquickdraw.com/tools/example/1792734516894_OplehJyL.mp4";
    expect(
      Omnihuman20TaskResultJsonSchema.parse({ resultUrls: [clip] })
    ).toEqual({ resultUrls: [clip] });
    expect(Omnihuman20TaskResultJsonSchema.safeParse({}).success).toBe(false);
    expect(
      Omnihuman20TaskResultJsonSchema.safeParse({ resultUrls: [] }).success
    ).toBe(false);
  });
});

describe("OmniHuman 2.0 pricing", () => {
  const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
    computeEstimate({
      provider: "kie",
      payload: { model: MODEL, input },
      ...(durationSeconds === undefined
        ? {}
        : { costHints: { durationSeconds } }),
    });

  it("does not price the watermark switch", () => {
    expect(estimate({ ...INPUT, enable_watermark: false }, 6).usd).toBe(
      estimate(INPUT, 6).usd
    );
  });
});

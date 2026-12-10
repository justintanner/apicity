import { describe, expect, it } from "vitest";
import { Seedance25FlashRequestSchema } from "../../packages/provider/kie/src/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// Seedance 2.5 Flash, from https://docs.kie.ai/market/bytedance/seedance-2-5-flash
// as read on 2026-11-19 (ac-zrziuf).
const model = "bytedance/seedance-2-5-flash";
const IMAGE = "https://example.com/a.png";
const VIDEO = "https://example.com/a.mp4";
const AUDIO = "https://example.com/a.mp3";

const parse = (input: Record<string, unknown>) =>
  Seedance25FlashRequestSchema.safeParse({ model, input });

const messages = (input: Record<string, unknown>) => {
  const result = parse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("Seedance 2.5 Flash request schema", () => {
  it("is the createTask guard for the model", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(Seedance25FlashRequestSchema);
  });

  it.each(["1080p", "4k"])("rejects %s, which Flash does not offer", (r) => {
    expect(parse({ prompt: "x", resolution: r }).success).toBe(false);
  });

  it.each([-1, 4, 30])("accepts duration %d", (duration) => {
    expect(parse({ prompt: "x", duration }).success).toBe(true);
  });

  it.each([0, 3, 31, 4.5, "5"])("rejects duration %j", (duration) => {
    expect(parse({ prompt: "x", duration }).success).toBe(false);
  });

  it("has no draft mode", () => {
    expect(Seedance25FlashRequestSchema.shape.input.shape).not.toHaveProperty(
      "draft"
    );
  });

  it("requires a prompt for text-to-video only", () => {
    expect(messages({})).toEqual([
      "Seedance 2.5 Flash text-to-video requires prompt",
    ]);
    expect(parse({ first_frame_url: IMAGE }).success).toBe(true);
    expect(parse({ reference_image_urls: [IMAGE] }).success).toBe(true);
    // Audio-only references: a prompt plus reference audio.
    expect(parse({ prompt: "x", reference_audio_urls: [AUDIO] }).success).toBe(
      true
    );
  });

  it("keeps the frame and reference scenarios apart", () => {
    expect(
      messages({ first_frame_url: IMAGE, reference_video_urls: [VIDEO] })
    ).toEqual([
      "reference_video_urls cannot be combined with first_frame_url or last_frame_url",
    ]);
    expect(messages({ prompt: "x", last_frame_url: IMAGE })).toEqual([
      "last_frame_url requires first_frame_url",
    ]);
    expect(messages({ first_frame_url: IMAGE, aspect_ratio: "16:9" })).toEqual([
      "Seedance 2.5 Flash first-frame and first-last-frame tasks only support adaptive aspect ratio",
    ]);
  });

  it("describes the same fields it parses", () => {
    const descriptor = modelInputSchemas[model];
    expect(descriptor?.type).toBe("video");
    expect(Object.keys(descriptor!.fields).sort()).toEqual(
      Object.keys(Seedance25FlashRequestSchema.shape.input.shape).sort()
    );
    expect(descriptor!.fields.resolution.enum).toEqual(["480p", "720p"]);
    expect(descriptor!.fields.duration).not.toHaveProperty("default");
  });
});

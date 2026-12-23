import { describe, expect, it } from "vitest";
import { Seedance26FlashRequestSchema } from "../../packages/provider/kie/src/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// Seedance 2.6 Flash, from https://docs.kie.ai/market/bytedance/seedance-2-6-flash as read
// on 2026-12-23 (ac-jeqzyh).
const model = "bytedance/seedance-2-6-flash";
const IMAGE = "https://example.com/a.png";
const VIDEO = "https://example.com/a.mp4";
const AUDIO = "https://example.com/a.mp3";

const parse = (input: Record<string, unknown>) =>
  Seedance26FlashRequestSchema.safeParse({ model, input });

const messages = (input: Record<string, unknown>) => {
  const result = parse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("Seedance 2.6 Flash request schema", () => {
  it("is the createTask guard for the model", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(Seedance26FlashRequestSchema);
  });

  it("applies the documented defaults, with audio off", () => {
    const result = parse({ prompt: "x" });
    expect(result.data?.input).toEqual({
      prompt: "x",
      return_last_frame: false,
      generate_audio: false,
      resolution: "720p",
      aspect_ratio: "adaptive",
      duration: 5,
      output_format: "mp4",
      nsfw_checker: false,
    });
  });

  it("takes 720p and 1080p, not 480p or 4k", () => {
    for (const resolution of ["720p", "1080p"]) {
      expect(parse({ prompt: "x", resolution }).success).toBe(true);
    }
    for (const resolution of ["480p", "4k"]) {
      expect(parse({ prompt: "x", resolution }).success).toBe(false);
    }
  });

  it.each([-1, 4, 30])("accepts duration %d", (duration) => {
    expect(parse({ prompt: "x", duration }).success).toBe(true);
  });

  it.each([0, 3, 31, 4.5, "5"])("rejects duration %j", (duration) => {
    expect(parse({ prompt: "x", duration }).success).toBe(false);
  });

  it.each([
    ["reference_image_urls", IMAGE, 10],
    ["reference_video_urls", VIDEO, 5],
    ["reference_audio_urls", AUDIO, 5],
  ])("caps %s", (field, url, max) => {
    const urls = (n: number) => ({ prompt: "x", [field]: Array(n).fill(url) });
    expect(parse(urls(max)).success).toBe(true);
    expect(parse(urls(max + 1)).success).toBe(false);
  });

  it("caps the prompt at 20480 characters", () => {
    expect(parse({ prompt: "x".repeat(20480) }).success).toBe(true);
    expect(parse({ prompt: "x".repeat(20481) }).success).toBe(false);
  });

  it("requires a prompt for text-to-video only", () => {
    expect(messages({})).toEqual([
      "Seedance 2.6 Flash text-to-video requires prompt",
    ]);
    expect(parse({ first_frame_url: IMAGE }).success).toBe(true);
    expect(parse({ reference_image_urls: [IMAGE] }).success).toBe(true);
  });

  it("keeps the frame and reference scenarios apart", () => {
    expect(
      parse({ first_frame_url: IMAGE, last_frame_url: IMAGE }).success
    ).toBe(true);
    expect(messages({ prompt: "x", last_frame_url: IMAGE })).toEqual([
      "last_frame_url requires first_frame_url",
    ]);
    for (const [field, url] of [
      ["reference_image_urls", IMAGE],
      ["reference_video_urls", VIDEO],
      ["reference_audio_urls", AUDIO],
    ]) {
      expect(messages({ first_frame_url: IMAGE, [field]: [url] })).toEqual([
        `${field} cannot be combined with first_frame_url or last_frame_url`,
      ]);
    }
  });

  // Seedance 2.5's guard refuses this; the 2.6 page states no such rule.
  it("does not tie a frame request to the adaptive aspect ratio", () => {
    expect(
      parse({ first_frame_url: IMAGE, aspect_ratio: "16:9" }).success
    ).toBe(true);
  });

  it("holds the omni_reference_task_type rules", () => {
    const type = "omni_reference_task_type";
    for (const input of [{ prompt: "x" }, { first_frame_url: IMAGE }]) {
      expect(messages({ ...input, [type]: "auto" })).toEqual([
        "omni_reference_task_type requires reference_image_urls, reference_video_urls or reference_audio_urls",
      ]);
    }
    expect(
      messages({ reference_image_urls: [IMAGE], [type]: "extend" })
    ).toEqual([
      "omni_reference_task_type extend requires reference_video_urls",
    ]);

    const video = { reference_video_urls: [VIDEO] };
    expect(parse({ ...video, [type]: "extend" }).success).toBe(true);
    expect(parse({ ...video, [type]: "edit", duration: -1 }).success).toBe(
      true
    );
    expect(messages({ ...video, [type]: "edit" })).toEqual([
      "omni_reference_task_type edit requires duration -1",
    ]);
    expect(
      messages({ ...video, [type]: "extend", aspect_ratio: "16:9" })
    ).toEqual([
      "omni_reference_task_type extend requires adaptive aspect_ratio",
    ]);
  });

  it("describes the same fields it parses", () => {
    const descriptor = modelInputSchemas[model];
    expect(descriptor?.type).toBe("video");
    expect(Object.keys(descriptor!.fields).sort()).toEqual(
      Object.keys(Seedance26FlashRequestSchema.shape.input.shape).sort()
    );
    expect(descriptor!.fields.resolution.enum).toEqual(["720p", "1080p"]);
    expect(descriptor!.fields.duration.default).toBe(5);
  });
});

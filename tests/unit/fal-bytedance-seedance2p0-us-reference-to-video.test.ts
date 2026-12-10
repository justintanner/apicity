import { describe, expect, it } from "vitest";
import { FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";

describe("Bytedance Seedance 2.0 US reference-to-video", () => {
  it("requires an image or video when audio is provided", () => {
    const audioOnly = schema.safeParse({
      prompt: "follow the rhythm",
      audio_urls: ["https://example.com/audio.mp3"],
    });
    expect(audioOnly.success).toBe(false);
    if (audioOnly.success) throw new Error("expected failure");
    expect(audioOnly.error.issues).toEqual([
      expect.objectContaining({
        path: ["audio_urls"],
        message: "Audio references require at least one image or video",
      }),
    ]);
    for (const reference of [
      { image_urls: ["https://example.com/image.jpg"] },
      { video_urls: ["https://example.com/video.mp4"] },
    ])
      expect(
        schema.safeParse({
          prompt: "follow the rhythm",
          audio_urls: ["https://example.com/audio.mp3"],
          ...reference,
        }).success
      ).toBe(true);
    expect(
      schema.safeParse({ prompt: "follow the rhythm", audio_urls: [] }).success
    ).toBe(true);
  });
});

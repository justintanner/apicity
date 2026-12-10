import { describe, expect, it } from "vitest";
import { FalFlux3KeyframesToVideoDraftRequestSchema as schema } from "@apicity/fal/zod";
const frame = (frame_index: number) => ({
  image_url: "https://example.com/cat.jpg",
  frame_index,
});
const request = {
  prompt: "A cat stretches",
  keyframes: [frame(0), frame(120)],
};

describe("FLUX 3 keyframes-to-video draft", () => {
  it("validates keyframe counts, unique positions and the duration boundary", () => {
    for (const keyframes of [
      [frame(0)],
      Array.from({ length: 10 }, (_, i) => frame(i)),
      [frame(120)],
    ]) {
      expect(schema.safeParse({ ...request, keyframes }).success).toBe(true);
    }
    for (const keyframes of [
      [],
      Array.from({ length: 11 }, (_, i) => frame(i)),
      [frame(-1)],
      [frame(0.5)],
      [frame(0), frame(0)],
      [frame(121)],
    ]) {
      expect(schema.safeParse({ ...request, keyframes }).success).toBe(false);
    }
    expect(
      schema.safeParse({ ...request, duration: 20, keyframes: [frame(480)] })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({ ...request, duration: 20, keyframes: [frame(481)] })
        .success
    ).toBe(false);
  });
});

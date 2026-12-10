import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxInsertVideoRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  video_url:
    "https://v3b.fal.media/files/b/0aac0919/5NYtHn5-5dxFlbH_U9oQW_video.mp4",
  prompt: "A red panda waves once, then holds still.",
  duration: 5,
  resume_time: 2.125,
  resolution: "480p",
  start_time: 1.625,
};

describe("Minimax H3 Max Insert Video", () => {
  it("accepts the minimal documented request and rejects an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(false);
  });
});

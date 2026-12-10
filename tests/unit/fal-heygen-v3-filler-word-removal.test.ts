import { describe, expect, it } from "vitest";
import { type FalHeygenV3FillerWordRemovalRequest } from "@apicity/fal";
import { FalHeygenV3FillerWordRemovalRequestSchema as schema } from "@apicity/fal/zod";
const recorded = {
  video_url: "https://example.com/avatar.mp4",
} satisfies FalHeygenV3FillerWordRemovalRequest;

describe("HeyGen Filler Word Removal contract", () => {
  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(Object.keys(schema.shape)).toEqual(["video_url", "title"]);
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.safeParse({ ...recorded, title: "t".repeat(255) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...recorded, title: "t".repeat(256) }).success
    ).toBe(false);
    expect(schema.safeParse({ ...recorded, title: null }).success).toBe(true);
    expect(schema.safeParse({ ...recorded, title: "" }).success).toBe(true);
    expect(schema.safeParse({ video_url: "" }).success).toBe(true);
    expect(schema.safeParse({ ...recorded, foo: 1 }).success).toBe(true);
  });
});

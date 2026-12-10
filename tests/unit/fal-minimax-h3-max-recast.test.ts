import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxRecastRequestSchema as schema } from "@apicity/fal/zod";
const input = {
  video_url: "https://example.com/video.mp4",
  reference_image_urls: ["https://example.com/person.png"],
};
describe("MiniMax H3 Max Recast", () => {
  it("defaults to1080P and allows omitted prompt/seed", () =>
    expect(schema.parse(input)).toEqual({ ...input, resolution: "1080P" }));
  it.each([1, 4])("accepts %s reference images", (count) =>
    expect(
      schema.safeParse({
        ...input,
        reference_image_urls: Array(count).fill("image"),
      }).success
    ).toBe(true)
  );
  it.each([0, 5])("rejects %s reference images", (count) =>
    expect(
      schema.safeParse({
        ...input,
        reference_image_urls: Array(count).fill("image"),
      }).success
    ).toBe(false)
  );
  it("accepts nullable prompt and seed", () =>
    expect(
      schema.safeParse({ ...input, prompt: null, seed: null }).success
    ).toBe(true));
  it.each([-1, 1.5])("rejects seed%s", (seed) =>
    expect(schema.safeParse({ ...input, seed }).success).toBe(false)
  );
  it("enforces the strict field set", () =>
    expect(schema.safeParse({ ...input, duration: 5 }).success).toBe(false));
  it("rejects prompt over2000characters", () =>
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(2001) }).success
    ).toBe(false));
});

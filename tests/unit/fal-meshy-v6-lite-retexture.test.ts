import { describe, expect, it } from "vitest";
import { type FalMeshyV6LiteRetextureRequest } from "@apicity/fal";
import { FalMeshyV6LiteRetextureRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  model_url: "https://example.com/model.glb",
  text_style_prompt: "watercolor painting",
} satisfies FalMeshyV6LiteRetextureRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Meshy 6 Lite retexture", () => {
  it("requires a text style or an image style", () => {
    const styleless = schema.safeParse({ model_url: payload.model_url });
    expect(styleless.success).toBe(false);
    if (styleless.success) throw new Error("expected failure");
    expect(styleless.error.issues).toEqual([
      expect.objectContaining({
        path: ["text_style_prompt"],
        message: "Either text_style_prompt or image_style_url is required",
      }),
    ]);
    expect(
      schema.safeParse({
        model_url: payload.model_url,
        text_style_prompt: null,
        image_style_url: null,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        model_url: payload.model_url,
        image_style_url: "https://example.com/style.png",
      }).success
    ).toBe(true);
    expect(valid({ image_style_url: "https://example.com/style.png" })).toBe(
      true
    );
  });
});

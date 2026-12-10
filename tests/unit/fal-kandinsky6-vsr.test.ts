import { describe, expect, it } from "vitest";
import { type FalKandinsky6VsrRequest } from "@apicity/fal";
import { FalKandinsky6VsrRequestSchema as schema } from "@apicity/fal/zod";
// The recorded call. The integration test sends tests/fixtures/seedance-ref.mp4
// as a data URL; a short URL stands in here.
const recorded = {
  video_url: "https://example.com/seedance-ref.mp4",
  upscale_factor: 2,
} satisfies FalKandinsky6VsrRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Kandinsky 6.0 VSR contract", () => {
  it("requires only video_url and fills the documented defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "video_url",
      "upscale_factor",
      "num_inference_steps",
      "seed",
      "sync_mode",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ video_url: recorded.video_url })).toEqual({
      video_url: recorded.video_url,
      upscale_factor: 2.25,
      num_inference_steps: 5,
      sync_mode: false,
      enable_safety_checker: true,
    });
    // fal's validator answered a body without video_url with one "missing"
    // error for it alone (free 422 probe, 2026-10-15).
    const missing = schema.safeParse({});
    expect(missing.success).toBe(false);
    expect(missing.error?.issues.map((issue) => issue.path)).toEqual([
      ["video_url"],
    ]);
    // The same probe series passed an empty video_url at field level and
    // ignored an undocumented field.
    expect(accepts({ video_url: "" })).toBe(true);
    expect(accepts({ unknown_field: true })).toBe(true);
    for (const videoUrl of [null, 1, {}])
      expect(accepts({ video_url: videoUrl })).toBe(false);
  });

  it("takes only the documented upscale factors", () => {
    for (const factor of [2, 2.25, 4])
      expect(accepts({ upscale_factor: factor })).toBe(true);
    // 3 is the value fal's validator refused on 2026-10-15 ("must be one of
    // [2.0, 2.25, 4.0]"). Its lax validator also coerced the string "2"; the
    // schema keeps the documented numeric type.
    for (const factor of [3, 1, 2.5, "2", null])
      expect(accepts({ upscale_factor: factor })).toBe(false);
  });

  it("bounds num_inference_steps at two to fifty whole steps", () => {
    for (const steps of [2, 5, 50])
      expect(accepts({ num_inference_steps: steps })).toBe(true);
    // 1, 51 and 2.5 are the values fal's validator refused on 2026-10-15.
    for (const steps of [1, 51, 2.5, "5", null])
      expect(accepts({ num_inference_steps: steps })).toBe(false);
  });

  it("takes an integer or null seed", () => {
    for (const seed of [0, 42, null]) expect(accepts({ seed })).toBe(true);
    expect(schema.parse(recorded).seed).toBeUndefined();
    for (const seed of [1.5, "42", {}]) expect(accepts({ seed })).toBe(false);
  });

  it.each(["sync_mode", "enable_safety_checker"])(
    "takes %s as a boolean",
    (field) => {
      for (const value of [true, false])
        expect(accepts({ [field]: value })).toBe(true);
      for (const value of ["true", 1, null, {}])
        expect(accepts({ [field]: value })).toBe(false);
    }
  );
});

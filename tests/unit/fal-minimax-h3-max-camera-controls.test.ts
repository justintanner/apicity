import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxCameraControlsRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-07 (sha256
// 5f99c76b3ded884165dd8b937fd0b8424da53112aae3c26f34204941fa851407) and the
// unbilled 422 probes of the same day, which showed that upstream requires
// `image_url` alone, closes `prompt_expansion_mode`, bounds the keyframes as
// documented, and refuses non-increasing keyframe times and more than 32 turns
// of summed azimuth travel.
const endpoint = "minimax/h3-max/camera-controls";
const input = { image_url: "https://example.com/first.jpg" };
const defaultPrompt =
  "The same elements in the reference are rigid. Preserve every element exactly. The entire scene is frozen. Only the camera moves. no scene motion only camera motion";

function keyframe(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return { time: 0, azimuth: 0, elevation: 0, distance: 1, ...overrides };
}

// Two keyframes, at times 0 and 1, with one field set on the end whose time
// order the value keeps, so that field's own bound alone decides.
function withField(key: string, value: unknown) {
  const trajectory = [keyframe({ time: 0 }), keyframe({ time: 1 })];
  const at = key === "time" && typeof value === "number" && value <= 0 ? 0 : 1;
  trajectory[at] = { ...trajectory[at], [key]: value };
  return trajectory;
}

function accepts(camera_trajectory: unknown): boolean {
  return schema.safeParse({ ...input, camera_trajectory }).success;
}

describe("MiniMax H3 Max camera controls contract", () => {
  it("requires only the image URL and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      prompt: defaultPrompt,
      duration: 5,
      resolution: "480P",
      enable_safety_checker: true,
      sync_mode: false,
      prompt_expansion_mode: "balanced",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: "Orbit." }).success).toBe(false);
    expect(schema.safeParse({ image_url: "" }).success).toBe(false);
  });

  it("takes a blank prompt and caps it at 50,000 characters", () => {
    expect(schema.safeParse({ ...input, prompt: "" }).success).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(50000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(50001) }).success
    ).toBe(false);
  });

  it.each([0.92, 1, 5.5, 15])("accepts duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([0, 0.91, 15.1, "5"])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it.each(["480P", "768P", "1080P"])("accepts resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["2K", "4K", "720P", "480p"])("rejects resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it("takes the four expansion modes upstream's validator accepts", () => {
    for (const mode of ["disabled", "fast", "balanced", "quality"]) {
      expect(
        schema.safeParse({ ...input, prompt_expansion_mode: mode }).success,
        mode
      ).toBe(true);
    }
    for (const mode of ["bogus", "", null]) {
      expect(
        schema.safeParse({ ...input, prompt_expansion_mode: mode }).success,
        String(mode)
      ).toBe(false);
    }
  });

  it.each([null, 0, 42])("accepts seed %s", (seed) =>
    expect(schema.safeParse({ ...input, seed }).success).toBe(true)
  );

  it("rejects a fractional seed", () =>
    expect(schema.safeParse({ ...input, seed: 1.5 }).success).toBe(false));

  it.each(["enable_safety_checker", "sync_mode"])(
    "takes a boolean %s only",
    (key) => {
      expect(schema.safeParse({ ...input, [key]: false }).success).toBe(true);
      expect(schema.safeParse({ ...input, [key]: "false" }).success).toBe(
        false
      );
    }
  );

  it.each(["time", "azimuth", "elevation", "distance"])(
    "requires %s on every keyframe",
    (key) => {
      const partial: Record<string, unknown> = keyframe({ time: 1 });
      delete partial[key];
      expect(accepts([keyframe(), partial])).toBe(false);
    }
  );

  it.each([
    ["time", -0.1],
    ["time", 1.1],
    ["elevation", -91],
    ["elevation", 91],
    ["distance", 0],
    ["distance", -1],
    ["azimuth", "left"],
  ] as const)("rejects %s %s on a keyframe", (key, value) =>
    expect(accepts(withField(key, value))).toBe(false)
  );

  it("strips the siblings' fields, which it does not document", () => {
    const parsed = schema.parse({
      ...input,
      end_image_url: "https://example.com/last.jpg",
      target_audio_url: "https://example.com/a.wav",
      aspect_ratio: "16:9",
    });
    expect(parsed).not.toHaveProperty("end_image_url");
    expect(parsed).not.toHaveProperty("target_audio_url");
    expect(parsed).not.toHaveProperty("aspect_ratio");
  });

  it("describes every documented field without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "prompt_expansion_mode",
      "image_url",
      "camera_trajectory",
    ]);
    const pose = schema.shape.camera_trajectory.unwrap().element;
    expect(Object.keys(pose.shape)).toEqual([
      "time",
      "azimuth",
      "elevation",
      "distance",
    ]);
    const fields = [
      ...Object.entries(schema.shape),
      ...Object.entries(pose.shape),
      ["camera_trajectory item", pose] as const,
    ];
    for (const [key, field] of fields) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/minimax/h3-max/camera-controls",
      asOf: "2026-11-16",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("h3mcc");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Camera Controls"
    );
  });
});

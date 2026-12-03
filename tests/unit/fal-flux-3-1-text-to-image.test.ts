import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FalFlux3p1TextToImageRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

const endpoint = "blackforestlabs/flux-3.1/text-to-image";

describe("FLUX 3.1 Image (Quality) text-to-image", () => {
  it("registers the leaf and queue schema under blackforestlabs.flux3p1", () => {
    const p = createFal({ apiKey: "test-key" });
    expect(p.run.blackforestlabs.flux3p1.textToImage).toBe(
      p.post.run.blackforestlabs.flux3p1.textToImage
    );
    expect(p.run.blackforestlabs.flux3p1.textToImage.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
  });

  it("requires no reference image and applies defaults", () => {
    expect(schema.parse({ prompt: "Fox" })).toEqual({
      prompt: "Fox",
      aspect_ratio: "auto",
      resolution: "1k",
      enable_prompt_expansion: false,
      safety_tolerance: 2,
      output_format: "jpeg",
      sync_mode: false,
      version: "latest",
    });
  });

  it("omits the edit-only image field from the request schema", () => {
    expect(schema.shape).not.toHaveProperty("image_urls");
  });

  it.each(["1k", "2k", "4k"])("supports resolution %s", (resolution) => {
    expect(schema.safeParse({ prompt: "Fox", resolution }).success).toBe(true);
  });

  it("validates bounding_boxes constraints", () => {
    const valid = schema.safeParse({
      prompt: "A red fox <fox> sits under an umbrella",
      bounding_boxes: [
        {
          label: "fox",
          description: "a red fox with thick orange fur",
          box: { x_min: 0.3, y_min: 0.4, x_max: 0.7, y_max: 0.9 },
        },
        {
          description: "a red umbrella",
          box: { x_min: 0.1, y_min: 0.0, x_max: 0.9, y_max: 0.5 },
        },
      ],
    });
    expect(valid.success).toBe(true);

    expect(
      schema.safeParse({
        prompt: "Fox",
        bounding_boxes: [
          {
            label: "1invalid",
            description: "starts with digit",
            box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
          },
        ],
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        prompt: "Fox",
        bounding_boxes: [
          {
            description: "out of bounds",
            box: { x_min: 0, y_min: 0, x_max: 1.5, y_max: 1 },
          },
        ],
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        prompt: "Fox",
        bounding_boxes: Array.from({ length: 33 }, (_, i) => ({
          label: `obj_${i}`,
          description: "too many boxes",
          box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
        })),
      }).success
    ).toBe(false);
  });

  it("rejects unsupported resolutions and safety_tolerance", () => {
    for (const resolution of ["512sq", "768sq", "1.5k", "8k"]) {
      expect(schema.safeParse({ prompt: "Fox", resolution }).success).toBe(
        false
      );
    }
    expect(
      schema.safeParse({ prompt: "Fox", safety_tolerance: -1 }).success
    ).toBe(false);
    expect(
      schema.safeParse({ prompt: "Fox", safety_tolerance: 5 }).success
    ).toBe(false);
  });

  it("prices 1k, 2k, and 4k images independent of aspect ratio", () => {
    const def = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: "Fox" },
    });
    expect(def.usd).toBe(0.03);
    expect(def.warnings).toEqual([]);

    const twoK = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: "Fox", resolution: "2k", aspect_ratio: "21:9" },
    });
    expect(twoK.usd).toBe(0.06);
    expect(twoK.warnings).toEqual([]);

    const fourK = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: "Fox", resolution: "4k", aspect_ratio: "9:16" },
    });
    expect(fourK.usd).toBe(0.28);
    expect(fourK.warnings).toEqual([]);

    expect(MODEL_SLUGS.fal[endpoint]).toBe("flux3p1i");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("FLUX 3.1 Image");
  });
});

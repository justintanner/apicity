import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FalFlux3p1FastEditImageRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

const endpoint = "blackforestlabs/flux-3.1/fast/edit-image";
const sampleUrl = "https://example.com/cat.jpg";

describe("FLUX 3.1 Image (Fast) edit-image", () => {
  it("registers the leaf and queue schema under blackforestlabs.flux3p1.fast", () => {
    const p = createFal({ apiKey: "test-key" });
    const leaf = p.run.blackforestlabs.flux3p1.fast.editImage;
    expect(p.post.run.blackforestlabs.flux3p1.fast.editImage).toBe(leaf);
    expect(leaf).not.toBe(p.run.blackforestlabs.flux3p1.fast.textToImage);
    expect(leaf).not.toBe(p.run.blackforestlabs.flux3p1.editImage);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
  });

  it("requires prompt and 1-10 image_urls and applies defaults", () => {
    expect(
      schema.parse({ prompt: "Add a collar", image_urls: [sampleUrl] })
    ).toEqual({
      prompt: "Add a collar",
      image_urls: [sampleUrl],
      aspect_ratio: "auto",
      resolution: "1k",
      enable_prompt_expansion: false,
      safety_tolerance: 2,
      output_format: "jpeg",
      sync_mode: false,
      version: "latest",
    });

    expect(
      schema.safeParse({
        prompt: "Combine references",
        image_urls: Array.from({ length: 10 }, (_, i) => `${sampleUrl}?i=${i}`),
      }).success
    ).toBe(true);

    expect(schema.safeParse({ prompt: "Missing images" }).success).toBe(false);
    expect(
      schema.safeParse({ prompt: "Empty images", image_urls: [] }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        prompt: "Too many images",
        image_urls: Array.from({ length: 11 }, (_, i) => `${sampleUrl}?i=${i}`),
      }).success
    ).toBe(false);
  });

  it.each(["1k", "2k", "4k"])("supports resolution %s", (resolution) => {
    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        resolution,
      }).success
    ).toBe(true);
  });

  it("validates edit bounding_boxes constraints", () => {
    const valid = schema.safeParse({
      prompt: "Move <cat> to the right and add <dragon> on the left",
      image_urls: [sampleUrl],
      bounding_boxes: [
        {
          label: "cat",
          description: "the tabby cat from the reference",
          source_image_index: 0,
          source_box: { x_min: 0.1, y_min: 0.1, x_max: 0.5, y_max: 0.9 },
          target_box: { x_min: 0.5, y_min: 0.1, x_max: 0.9, y_max: 0.9 },
        },
        {
          label: "dragon",
          description: "a knitted terracotta dragon",
          box: { x_min: 0.05, y_min: 0.2, x_max: 0.4, y_max: 0.8 },
        },
        {
          description: "object to remove from reference",
          source_image_index: 0,
          source_box: { x_min: 0.0, y_min: 0.0, x_max: 0.2, y_max: 0.2 },
          target_box: null,
        },
      ],
    });
    expect(valid.success).toBe(true);

    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        bounding_boxes: [
          {
            label: "1invalid",
            description: "starts with digit",
          },
        ],
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        bounding_boxes: [
          {
            description: "negative source index",
            source_image_index: -1,
          },
        ],
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        bounding_boxes: [
          {
            description: "out of bounds target box",
            target_box: { x_min: 0, y_min: 0, x_max: 1.2, y_max: 1 },
          },
        ],
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        bounding_boxes: Array.from({ length: 33 }, (_, i) => ({
          label: `obj_${i}`,
          description: "too many boxes",
        })),
      }).success
    ).toBe(false);
  });

  it("rejects unsupported resolutions and safety_tolerance", () => {
    for (const resolution of ["512sq", "768sq", "1.5k", "8k"]) {
      expect(
        schema.safeParse({
          prompt: "Edit",
          image_urls: [sampleUrl],
          resolution,
        }).success
      ).toBe(false);
    }
    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        safety_tolerance: -1,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        prompt: "Edit",
        image_urls: [sampleUrl],
        safety_tolerance: 5,
      }).success
    ).toBe(false);
  });

  it("prices 1k, 2k, and 4k images independent of aspect ratio and reference count", () => {
    const def = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { prompt: "Edit", image_urls: [sampleUrl] },
    });
    expect(def.usd).toBe(0.015);
    expect(def.warnings).toEqual([]);

    const twoK = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        prompt: "Edit",
        image_urls: Array.from({ length: 10 }, (_, i) => `${sampleUrl}?i=${i}`),
        resolution: "2k",
        aspect_ratio: "21:9",
      },
    });
    expect(twoK.usd).toBe(0.04);
    expect(twoK.warnings).toEqual([]);

    const fourK = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {
        prompt: "Edit",
        image_urls: [sampleUrl],
        resolution: "4k",
        aspect_ratio: "9:16",
      },
    });
    expect(fourK.usd).toBe(0.11);
    expect(fourK.warnings).toEqual([]);

    expect(MODEL_SLUGS.fal[endpoint]).toBe("flux3p1if");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("FLUX 3.1 Image (Fast) Edit");
  });
});

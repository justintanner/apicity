import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema as schema,
} from "@apicity/fal/zod";
import { falDynamicBilledUnit } from "../../packages/provider/cost/src/pricing/fal";

const endpoint = "microsoft/mai-image-2.7/flash/text-to-image";

describe("MAI-Image-2.7 Flash text-to-image", () => {
  it("uses the documented defaults on the run and queue schemas", () => {
    const fal = createFal({ apiKey: "test-key" });
    const leaf = fal.run.microsoft.maiImage2p7.flash.textToImage;
    expect(fal.post.run.microsoft.maiImage2p7.flash.textToImage).toBe(leaf);
    expect(leaf.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(schema.parse({ prompt: "Teapot" })).toEqual({
      prompt: "Teapot",
      image_size: "square_hd",
      resolution: "1K",
      background: "opaque",
      output_format: "png",
      sync_mode: false,
    });
  });

  it("enforces the Flash prompt limit and accepts the 2K preset", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "x".repeat(20001) }).success).toBe(false);
    expect(
      schema.safeParse({
        prompt: "x".repeat(20000),
        resolution: "2K",
        image_size: "landscape_16_9",
        background: "transparent",
        output_format: "webp",
        sync_mode: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ prompt: "Teapot", resolution: "4K" }).success
    ).toBe(false);
  });

  it("quotes the Flash text-input and image-output rates", () => {
    expect(falDynamicBilledUnit(endpoint)?.unit).toBe(
      "per 1M tokens: text $1.75 input; image $10 output, rounded up to $0.0001"
    );
  });
});

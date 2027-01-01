import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  setupPollyByStoredBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { retiredInputPath } from "../retired-input-helpers";

describe("fal FLUX 3.1 Image (Fast) edit-image", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // Minimal edit: owned cat photo + prompt, no optional input, so fal
  // defaults to one 1K image ($0.015).
  it("edits the owned cat photo at default 1K", async () => {
    ctx = setupPollyByStoredBody("fal/flux-3-1-fast-edit-image");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const cat = readFileSync(retiredInputPath("legacy/2026-12/cat1.jpg"));
    const result = await provider.run.blackforestlabs.flux3p1.fast.editImage({
      prompt: "Add a small blue collar to the cat.",
      image_urls: [`data:image/jpeg;base64,${cat.toString("base64")}`],
    });
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https?:\/\//);
  }, 900000);
});

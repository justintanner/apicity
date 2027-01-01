import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  setupPollyByStoredBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { retiredInputPath } from "../retired-input-helpers";

describe("fal Seedream 5.5 edit", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // Cheapest documented size: one owned cat photo, auto_1K, no other input.
  // The card prices that call at 0.03 + 0.012 USD.
  it("edits the owned cat photo at auto_1K", async () => {
    ctx = setupPollyByStoredBody("fal/seedream-v55-edit");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const cat = readFileSync(retiredInputPath("legacy/2026-12/cat1.jpg"));
    const result = await provider.run.bytedance.seedream.v5p5.edit({
      prompt: "Add a small red bow tie to the cat.",
      image_size: "auto_1K",
      image_urls: [`data:image/jpeg;base64,${cat.toString("base64")}`],
    });
    expect(result.images).toHaveLength(1);
    expect(result.images[0].url).toMatch(/^https?:\/\//);
  }, 900000);
});

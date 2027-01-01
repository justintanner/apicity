import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createFal } from "@apicity/fal";
import {
  setupPollyByStoredBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { retiredInputPath } from "../retired-input-helpers";

describe("fal Happy Horse reference-to-video", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPollyByStoredBody("fal/alibaba-happy-horse-reference-to-video");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });
  it("keeps the cat1.jpg subject for the shortest 720p clip", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.alibaba.happyHorse.referenceToVideo({
      prompt: "character1 slowly blinks, static camera.",
      image_urls: [
        `data:image/jpeg;base64,${readFileSync(retiredInputPath("legacy/2026-12/cat1.jpg")).toString("base64")}`,
      ],
      resolution: "720p",
      duration: 3,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(Number.isInteger(result.seed)).toBe(true);
  }, 900000);
});

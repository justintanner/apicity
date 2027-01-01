import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  setupPollyByStoredBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { retiredInputPath } from "../retired-input-helpers";

describe("fal FLUX 3 first-last-frame-to-video draft", () => {
  let ctx: PollyContext;
  beforeEach(() => {
    ctx = setupPollyByStoredBody("fal/flux3-first-last-frame-to-video-draft");
  });
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("generates a five-second silent draft", async () => {
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result =
      await provider.run.blackforestlabs.flux3.firstLastFrameToVideo.draft({
        prompt:
          "The camera moves smoothly from the cat to the man, ending on the final frame.",
        end_image_url: `data:image/jpeg;base64,${readFileSync(new URL("../fixtures/legacy/2026-12/man.jpg", import.meta.url)).toString("base64")}`,
        start_image_url: `data:image/jpeg;base64,${readFileSync(retiredInputPath("legacy/2026-12/cat1.jpg")).toString("base64")}`,
        duration: 5,
        generate_audio: false,
      });
    expect(result.video.url).toMatch(/^https?:\/\//);
    if (result.draft_cache) {
      expect(result.draft_cache.url).toMatch(/^https?:\/\//);
    }
  }, 900000);
});

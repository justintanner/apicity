import { readFileSync } from "node:fs";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFreeMediaUpload } from "@apicity/free-media-upload";
import { retiredInputPath } from "../retired-input-helpers";

describe("free-media-upload uguu upload", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("should upload an image", async () => {
    ctx = setupPollyForFileUploads("free-media-upload/uguu-upload-image");
    const provider = createFreeMediaUpload();

    const imgPath = retiredInputPath("legacy/cat1.jpg");
    const imgBuffer = readFileSync(imgPath);
    const file = new Blob([imgBuffer], { type: "image/jpeg" });

    const result = await provider.uguu.upload({
      file,
      filename: "cat1.jpg",
    });

    expect(result.success).toBe(true);
    expect(result.files.length).toBeGreaterThan(0);
    expect(result.files[0].url).toContain("uguu.se");
    expect(result.files[0].size).toBe(imgBuffer.length);
  });
});

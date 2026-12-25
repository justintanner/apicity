import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFreeMediaUpload } from "@apicity/free-media-upload";

describe("free-media-upload litterbox upload", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("should upload an image", async () => {
    ctx = setupPollyForFileUploads("free-media-upload/litterbox-upload-image");
    const provider = createFreeMediaUpload();
    const imgBuffer = readFileSync(
      resolve(__dirname, "../fixtures/legacy/2026-12/cat1.jpg")
    );
    const file = new Blob([imgBuffer], { type: "image/jpeg" });

    const url = await provider.litterbox.upload({
      file,
      filename: "cat1.jpg",
    });

    expect(url).toContain("litter.catbox.moe");
  });
});

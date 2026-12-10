import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFreeMediaUpload } from "@apicity/free-media-upload";

describe("free-media-upload filebin upload", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("should upload a video", async () => {
    ctx = setupPollyForFileUploads("free-media-upload/filebin-upload-video");
    const provider = createFreeMediaUpload();
    const vidBuffer = readFileSync(resolve(__dirname, "../fixtures/jump.mp4"));
    const file = new Blob([vidBuffer], { type: "video/mp4" });

    const result = await provider.filebin.upload({
      file,
      filename: "jump.mp4",
      bin: "apicity-test-video",
    });

    expect(result.bin.id).toBe("apicity-test-video");
    expect(result.file.filename).toBe("jump.mp4");
    expect(result.file.bytes).toBe(vidBuffer.length);
    expect(result.file.sha256).toBeTruthy();
  });
});

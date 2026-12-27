import { readFileSync } from "node:fs";
import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFreeMediaUpload } from "@apicity/free-media-upload";
import { retiredInputPath } from "../retired-input-helpers";

describe("free-media-upload gofile upload", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("should upload a video", async () => {
    ctx = setupPollyForFileUploads("free-media-upload/gofile-upload-video");
    const provider = createFreeMediaUpload();
    const vidBuffer = readFileSync(retiredInputPath("jump.mp4"));
    const file = new Blob([vidBuffer], { type: "video/mp4" });

    const result = await provider.gofile.upload({
      file,
      filename: "jump.mp4",
    });

    expect(result.status).toBe("ok");
    expect(result.data.downloadPage).toContain("gofile.io");
    expect(result.data.size).toBe(vidBuffer.length);
  });
});

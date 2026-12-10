import { describe, it, expect, afterEach } from "vitest";
import {
  setupPollyForFileUploads,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createKie } from "@apicity/kie";

describe("kie upload endpoints", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("uploads a file stream through post.api.fileStreamUpload", async () => {
    ctx = setupPollyForFileUploads("kie/file-uploads/stream");
    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // Create a small 1x1 PNG pixel as Blob
    const base64Pixel =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFCcSAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const binaryString = atob(base64Pixel);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const file = new Blob([bytes], { type: "image/png" });

    const result = await provider.post.api.fileStreamUpload({
      file,
      filename: "test-upload.png",
      uploadPath: "images/test-uploads",
    });

    expect(result.code).toBe(200);
    expect(result.data?.downloadUrl).toBeTruthy();
    expect(result.data?.downloadUrl).toMatch(/^https:\/\//);
  });

  it("uploads base64 content through post.api.fileBase64Upload", async () => {
    ctx = setupPollyForFileUploads("kie/file-uploads/base64");
    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    const base64Pixel =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFCcSAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

    const result = await provider.post.api.fileBase64Upload({
      base64Data: base64Pixel,
      uploadPath: "images/test-uploads",
      fileName: "test-base64.png",
      mimeType: "image/png",
    });

    expect(result.code).toBe(200);
    expect(result.data?.downloadUrl).toBeTruthy();
  });

  it("uploads a remote file through post.api.fileUrlUpload", async () => {
    ctx = setupPollyForFileUploads("kie/file-uploads/url");
    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });

    // KIE's own sample PNG (188,328 bytes), already used by kie tests.
    const result = await provider.post.api.fileUrlUpload({
      fileUrl:
        "https://static.aiquickdraw.com/tools/example/1767694885407_pObJoMcy.png",
      uploadPath: "images/test-uploads",
      fileName: "apicity-url-upload.png",
    });

    expect(result.code).toBe(200);
    expect(result.success).toBe(true);
    expect(result.data?.downloadUrl).toMatch(/^https:\/\//);
    expect(result.data?.fileSize).toBeGreaterThan(0);
  });
});

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import {
  setupPollyIgnoringBody,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { createFal } from "@apicity/fal";
import { FalStorageUploadInitiateRequestSchema } from "@apicity/fal/zod";
import { scaleTimeout } from "../time-scale";

describe("fal storage upload initiate integration", () => {
  let ctx: PollyContext;

  beforeEach(() => {
    ctx = setupPollyIgnoringBody("fal/storage-upload-initiate");
  });

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "should initiate an upload, PUT bytes, and return a usable CDN url",
    async () => {
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 120000,
      });

      const fixturePath = path.resolve(
        import.meta.dirname,
        "..",
        "fixtures",
        "cat1.jpg"
      );
      const bytes = fs.readFileSync(fixturePath);

      const initiated = await provider.storage.upload.initiate({
        file_name: "cat1.jpg",
        content_type: "image/jpeg",
      });

      expect(initiated.file_url).toMatch(/^https:\/\/v3b?\.fal\.media\//);
      expect(initiated.upload_url.startsWith("https://")).toBe(true);

      const putRes = await fetch(initiated.upload_url, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: bytes,
      });
      expect(putRes.ok).toBe(true);
    },
    scaleTimeout(120000)
  );

  it("should validate a valid payload", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.storage.upload.initiate.schema.safeParse({
      file_name: "test.jpg",
      content_type: "image/jpeg",
    });
    expect(v.success).toBe(true);
  });

  it("should reject payload missing required fields", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.storage.upload.initiate.schema.safeParse({});
    expect(v.success).toBe(false);
    if (v.success) throw new Error("expected failure");
    expect(v.error.issues.some((i) => i.path.includes("file_name"))).toBe(true);
    expect(v.error.issues.some((i) => i.path.includes("content_type"))).toBe(
      true
    );
  });

  it("should accept an optional lifecycle object", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const v = provider.storage.upload.initiate.schema.safeParse({
      file_name: "test.jpg",
      content_type: "image/jpeg",
      lifecycle: { expiration_duration_seconds: 3600 },
    });
    expect(v.success).toBe(true);
  });

  it("should expose schema", () => {
    const provider = createFal({ apiKey: "fal-test-key" });
    const schema = provider.storage.upload.initiate.schema;
    // Bind the identity, not just presence: `apicity describe`
    // derives this endpoint's request JSON Schema from `.schema`, so
    // attaching a sibling's schema here would ship a wrong contract silently.
    expect(schema).toBe(FalStorageUploadInitiateRequestSchema);
    expect(typeof schema.safeParse).toBe("function");
  });
});

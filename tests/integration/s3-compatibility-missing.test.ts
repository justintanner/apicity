import { afterEach, describe, expect, it } from "vitest";

import { createS3, S3Error } from "@apicity/s3";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

type Captured<T> = { ok: true; value: T } | { error: S3Error; ok: false };

describe("s3 compatibility gap integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  function createProvider() {
    return createS3({
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "test-access-key",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "test-secret-key",
      region: process.env.S3_REGION ?? "us-east-1",
      endpoint: process.env.S3_ENDPOINT ?? "https://s3.us-east-1.amazonaws.com",
    });
  }

  async function captureS3<T>(call: () => Promise<T>): Promise<Captured<T>> {
    try {
      return { ok: true, value: await call() };
    } catch (error) {
      if (error instanceof S3Error) return { ok: false, error };
      throw error;
    }
  }

  function expectCaptured<T>(result: Captured<T>): void {
    if (result.ok) {
      expect(result.value).toBeDefined();
      return;
    }

    expect(result.error.status).toBeGreaterThanOrEqual(400);
    expect(result.error.code ?? result.error.message).toEqual(
      expect.any(String)
    );
  }

  const bucket = () => process.env.S3_BUCKET ?? "apicity-s3-fixtures";

  it("records ListObjects", async () => {
    ctx = setupPolly("s3/list-objects");

    const result = await createProvider().objects.listLegacy({
      bucket: bucket(),
      prefix: "apicity-tests/",
      maxKeys: 10,
    });

    expect(result.isTruncated).toEqual(expect.any(Boolean));
    expect(result.contents).toEqual(expect.any(Array));
  });

  it("records PutBucketAcl", async () => {
    ctx = setupPolly("s3/bucket-put-acl");

    const result = await captureS3(() =>
      createProvider().buckets.putAcl({ bucket: bucket(), acl: "private" })
    );

    expectCaptured(result);
  });
});

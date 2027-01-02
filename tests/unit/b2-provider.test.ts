import { describe, expect, it, vi } from "vitest";

import { createB2, S3Error } from "../../packages/provider/b2/src";

describe("b2 provider", () => {
  it("uses the Backblaze endpoint, path-style requests, and s3 signing", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      return new Response(null, {
        status: 200,
        headers: { etag: '"abc123"', "x-amz-version-id": "version-1" },
      });
    });
    const b2 = createB2({
      accessKeyId: "test-access-key",
      secretAccessKey: "test-secret-key",
      region: "us-west-004",
      fetch,
    });

    const result = await b2.objects.put({
      bucket: "test-bucket",
      key: "folder/a b.txt",
      body: "hello",
      contentType: "text/plain",
    });

    expect(result.versionId).toBe("version-1");
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe(
      "https://s3.us-west-004.backblazeb2.com/test-bucket/folder/a%20b.txt"
    );
    expect(init?.method).toBe("PUT");
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toContain("/us-west-004/s3/aws4_request");
  });

  it("presigns object URLs with the B2 endpoint", () => {
    const b2 = createB2({
      accessKeyId: "test-access-key",
      secretAccessKey: "test-secret-key",
      region: "us-west-004",
    });

    const signed = b2.presign.getObject({
      bucket: "test-bucket",
      key: "folder/a.txt",
      expiresIn: 60,
    });

    const url = new URL(signed.url);
    expect(url.origin).toBe("https://s3.us-west-004.backblazeb2.com");
    expect(url.pathname).toBe("/test-bucket/folder/a.txt");
    expect(url.searchParams.get("X-Amz-Credential")).toContain(
      "/us-west-004/s3/aws4_request"
    );
  });

  it("refuses a key with nothing left after its dots on every B2 object and presign method", async () => {
    const ONLY_DOTS_MESSAGE =
      'S3 request was not sent: a key with only "." parts would reach the bucket itself';
    const DOT_ONLY_KEYS = [
      ".",
      "./",
      "./.",
      "././",
      "././.",
      "/.",
      "/./",
      ".//",
    ];
    const NON_KEY_OBJECT_METHODS = new Set([
      "delMany",
      "list",
      "listLegacy",
      "listMultipartUploads",
      "listVersions",
    ]);

    const invokeAll = (
      b2: ReturnType<typeof createB2>,
      key: string
    ): Array<[string, () => Promise<unknown>]> => {
      const bucket = "test-bucket";
      return [
        [
          "abortMultipartUpload",
          () =>
            b2.objects.abortMultipartUpload({ bucket, key, uploadId: "u1" }),
        ],
        [
          "completeMultipartUpload",
          () =>
            b2.objects.completeMultipartUpload({
              bucket,
              key,
              uploadId: "u1",
              parts: [{ partNumber: 1, eTag: '"e"' }],
            }),
        ],
        [
          "copy",
          () =>
            b2.objects.copy({
              bucket,
              key,
              sourceBucket: "src-bucket",
              sourceKey: "src.txt",
            }),
        ],
        [
          "createMultipartUpload",
          () => b2.objects.createMultipartUpload({ bucket, key }),
        ],
        ["del", () => b2.objects.del({ bucket, key })],
        ["get", () => b2.objects.get({ bucket, key })],
        ["getAcl", () => b2.objects.getAcl({ bucket, key })],
        ["getLegalHold", () => b2.objects.getLegalHold({ bucket, key })],
        ["getRetention", () => b2.objects.getRetention({ bucket, key })],
        ["getStream", () => b2.objects.getStream({ bucket, key })],
        ["head", () => b2.objects.head({ bucket, key })],
        [
          "listParts",
          () => b2.objects.listParts({ bucket, key, uploadId: "u1" }),
        ],
        ["put", () => b2.objects.put({ bucket, key, body: "x" })],
        ["putAcl", () => b2.objects.putAcl({ bucket, key, acl: "private" })],
        [
          "putLegalHold",
          () => b2.objects.putLegalHold({ bucket, key, status: "ON" }),
        ],
        [
          "putRetention",
          () =>
            b2.objects.putRetention({
              bucket,
              key,
              mode: "GOVERNANCE",
              retainUntilDate: "2030-01-01T00:00:00Z",
            }),
        ],
        [
          "uploadPart",
          () =>
            b2.objects.uploadPart({
              bucket,
              key,
              uploadId: "u1",
              partNumber: 1,
              body: "x",
            }),
        ],
        [
          "uploadPartCopy",
          () =>
            b2.objects.uploadPartCopy({
              bucket,
              key,
              uploadId: "u1",
              partNumber: 1,
              sourceBucket: "src-bucket",
              sourceKey: "src.txt",
            }),
        ],
      ];
    };

    for (const forcePathStyle of [true, false]) {
      const sent: string[] = [];
      const b2 = createB2({
        accessKeyId: "test-access-key",
        secretAccessKey: "test-secret-key",
        region: "us-west-004",
        forcePathStyle,
        fetch: async (input) => {
          sent.push(String(input));
          return new Response(null, { status: 200 });
        },
      });

      const objectNames = Object.keys(b2.objects)
        .filter((name) => !NON_KEY_OBJECT_METHODS.has(name))
        .sort();
      expect(
        invokeAll(b2, ".")
          .map(([name]) => name)
          .sort()
      ).toEqual(objectNames);
      expect(objectNames).toHaveLength(18);

      for (const key of DOT_ONLY_KEYS) {
        for (const [name, call] of invokeAll(b2, key)) {
          await expect(
            call(),
            `${name}(${key}, pathStyle=${forcePathStyle})`
          ).rejects.toMatchObject({
            name: "S3Error",
            status: 400,
            message: ONLY_DOTS_MESSAGE,
          });
        }
        for (const presignName of [
          "deleteObject",
          "getObject",
          "headObject",
          "putObject",
        ] as const) {
          let thrown: unknown;
          try {
            b2.presign[presignName]({ bucket: "test-bucket", key });
          } catch (error) {
            thrown = error;
          }
          expect(thrown, `presign.${presignName}(${key})`).toBeInstanceOf(
            S3Error
          );
          expect(thrown).toMatchObject({
            status: 400,
            message: ONLY_DOTS_MESSAGE,
          });
        }
      }
      expect(sent).toEqual([]);
    }
  });
});

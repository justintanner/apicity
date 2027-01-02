import { describe, expect, it } from "vitest";

import { createB2 } from "../../packages/provider/b2/src/index";
import { createS3, S3Error } from "../../packages/provider/s3/src/index";

// A signed request must reach the bucket and the key that it names, or none.

const KEYS = { accessKeyId: "made-up", secretAccessKey: "made-up" };
const S3_HOST = "https://s3.eu-west-1.amazonaws.com";
const B2_HOST = "https://s3.us-west-004.backblazeb2.com";

type Client = ReturnType<typeof createS3> | ReturnType<typeof createB2>;
type ClientWith = (fetchImpl: typeof fetch) => Client;

const s3With =
  (forcePathStyle?: boolean): ClientWith =>
  (fetchImpl) =>
    createS3({
      ...KEYS,
      region: "eu-west-1",
      forcePathStyle,
      fetch: fetchImpl,
    });
const b2With: ClientWith = (fetchImpl) =>
  createB2({ ...KEYS, region: "us-west-004", fetch: fetchImpl });

async function addressOf(
  clientWith: ClientWith,
  bucket: string,
  key: string
): Promise<string | undefined> {
  const addresses: string[] = [];
  const client = clientWith(async (input) => {
    addresses.push(String(input));
    return new Response(null, { status: 204 });
  });
  await client.objects.del({ bucket, key });
  return addresses[0];
}

describe("the address of an S3 request", () => {
  it.each(["my-bucket", "my_bucket", "123"])(
    "has the bucket %s in the host name",
    async (bucket) => {
      expect(await addressOf(s3With(), bucket, "a/b.sql")).toBe(
        `https://${bucket}.s3.eu-west-1.amazonaws.com/a/b.sql`
      );
    }
  );

  it.each([undefined, false])(
    "has a bucket that is no host name in the path (forcePathStyle: %s)",
    async (forcePathStyle) => {
      const buckets = [
        "my bucket",
        "MyBucket",
        "a:b",
        "a/b",
        "a?b",
        "a#b",
        "2130706433/x",
        "xn--a",
        "bücket",
      ];
      for (const bucket of buckets) {
        const escaped = encodeURIComponent(bucket);
        expect(await addressOf(s3With(forcePathStyle), bucket, "a/b.sql")).toBe(
          `${S3_HOST}/${escaped}/a/b.sql`
        );
      }
    }
  );

  it.each([
    ["http://127.0.0.1:9000", "http://127.0.0.1:9000/my-bucket"],
    ["http://[::1]:9000", "http://[::1]:9000/my-bucket"],
    ["http://localhost:9000", "http://my-bucket.localhost:9000"],
  ])("keeps the bucket at %s without path style", async (endpoint, base) => {
    const clientWith: ClientWith = (fetchImpl) =>
      createS3({
        ...KEYS,
        region: "us-east-1",
        endpoint,
        forcePathStyle: false,
        fetch: fetchImpl,
      });

    expect(await addressOf(clientWith, "my-bucket", "a/b.sql")).toBe(
      `${base}/a/b.sql`
    );
  });

  it("has the same host when it is presigned", () => {
    const { url } = s3With()(fetch).presign.getObject({
      bucket: "a/b",
      key: "c.sql",
    });
    expect(url).toMatch(`${S3_HOST}/a%2Fb/c.sql?`);
  });

  it("keeps two dots that are not a part of their own", async () => {
    expect(await addressOf(s3With(), "my-bucket", "a..b/..c/d..")).toBe(
      "https://my-bucket.s3.eu-west-1.amazonaws.com/a..b/..c/d.."
    );
    expect(await addressOf(b2With, "my-bucket", "a..b/..c/d..")).toBe(
      `${B2_HOST}/my-bucket/a..b/..c/d..`
    );
  });

  it("drops a part that is one dot, as it always has", async () => {
    expect(await addressOf(s3With(), "my-bucket", "./a.png")).toBe(
      "https://my-bucket.s3.eu-west-1.amazonaws.com/a.png"
    );
    expect(await addressOf(s3With(true), "my-bucket", "./a.png")).toBe(
      `${S3_HOST}/my-bucket/a.png`
    );
    expect(await addressOf(s3With(), "my-bucket", "./a/./b.png")).toBe(
      "https://my-bucket.s3.eu-west-1.amazonaws.com/a/b.png"
    );
    expect(await addressOf(b2With, "my-bucket", "./a.png")).toBe(
      `${B2_HOST}/my-bucket/a.png`
    );
  });

  it("keeps a dot source key verbatim in x-amz-copy-source", async () => {
    const headers: Array<Record<string, string>> = [];
    const s3 = createS3({
      ...KEYS,
      region: "eu-west-1",
      fetch: async (_input, init) => {
        headers.push(init?.headers as Record<string, string>);
        return new Response("<CopyObjectResult/>", { status: 200 });
      },
    });
    await s3.objects.copy({
      bucket: "dest-bucket",
      key: "dest.txt",
      sourceBucket: "src-bucket",
      sourceKey: ".",
    });
    await s3.objects.uploadPartCopy({
      bucket: "dest-bucket",
      key: "dest.txt",
      uploadId: "u1",
      partNumber: 1,
      sourceBucket: "src-bucket",
      sourceKey: ".",
    });
    expect(headers.map((h) => h["x-amz-copy-source"])).toEqual([
      "/src-bucket/.",
      "/src-bucket/.",
    ]);
  });

  it("refuses a key with nothing left after its dots on every S3 object and presign method", async () => {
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
      s3: ReturnType<typeof createS3>,
      key: string
    ): Array<[string, () => Promise<unknown>]> => {
      const bucket = "my-bucket";
      const dirBucket = "my-bucket--usw2-az1--x-s3";
      return [
        [
          "abortMultipartUpload",
          () =>
            s3.objects.abortMultipartUpload({ bucket, key, uploadId: "u1" }),
        ],
        [
          "completeMultipartUpload",
          () =>
            s3.objects.completeMultipartUpload({
              bucket,
              key,
              uploadId: "u1",
              parts: [{ partNumber: 1, eTag: '"e"' }],
            }),
        ],
        [
          "copy",
          () =>
            s3.objects.copy({
              bucket,
              key,
              sourceBucket: "src-bucket",
              sourceKey: "src.txt",
            }),
        ],
        [
          "createMultipartUpload",
          () => s3.objects.createMultipartUpload({ bucket, key }),
        ],
        ["del", () => s3.objects.del({ bucket, key })],
        ["delTagging", () => s3.objects.delTagging({ bucket, key })],
        ["get", () => s3.objects.get({ bucket, key })],
        ["getAcl", () => s3.objects.getAcl({ bucket, key })],
        [
          "getAttributes",
          () =>
            s3.objects.getAttributes({
              bucket,
              key,
              objectAttributes: ["ETag"],
            }),
        ],
        ["getLegalHold", () => s3.objects.getLegalHold({ bucket, key })],
        ["getRetention", () => s3.objects.getRetention({ bucket, key })],
        ["getStream", () => s3.objects.getStream({ bucket, key })],
        ["getTagging", () => s3.objects.getTagging({ bucket, key })],
        ["getTorrent", () => s3.objects.getTorrent({ bucket, key })],
        ["head", () => s3.objects.head({ bucket, key })],
        [
          "listParts",
          () => s3.objects.listParts({ bucket, key, uploadId: "u1" }),
        ],
        ["put", () => s3.objects.put({ bucket, key, body: "x" })],
        ["putAcl", () => s3.objects.putAcl({ bucket, key, acl: "private" })],
        [
          "putLegalHold",
          () => s3.objects.putLegalHold({ bucket, key, status: "ON" }),
        ],
        [
          "putRetention",
          () =>
            s3.objects.putRetention({
              bucket,
              key,
              mode: "GOVERNANCE",
              retainUntilDate: "2030-01-01T00:00:00Z",
            }),
        ],
        [
          "putTagging",
          () =>
            s3.objects.putTagging({
              bucket,
              key,
              tagSet: [{ key: "k", value: "v" }],
            }),
        ],
        [
          "rename",
          () =>
            s3.objects.rename({
              bucket: dirBucket,
              key,
              sourceKey: "old.txt",
            }),
        ],
        [
          "restore",
          () => s3.objects.restore({ bucket, key, body: "<RestoreRequest/>" }),
        ],
        [
          "selectContent",
          () =>
            s3.objects.selectContent({
              bucket,
              key,
              body: "<SelectObjectContentRequest/>",
            }),
        ],
        [
          "updateEncryption",
          () =>
            s3.objects.updateEncryption({
              bucket,
              key,
              body: "<UpdateObjectEncryptionRequest/>",
            }),
        ],
        [
          "uploadPart",
          () =>
            s3.objects.uploadPart({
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
            s3.objects.uploadPartCopy({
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

    for (const forcePathStyle of [false, true]) {
      const sent: string[] = [];
      const s3 = createS3({
        ...KEYS,
        region: "eu-west-1",
        forcePathStyle,
        fetch: async (input) => {
          sent.push(String(input));
          return new Response(null, { status: 200 });
        },
      });

      const objectNames = Object.keys(s3.objects)
        .filter((name) => !NON_KEY_OBJECT_METHODS.has(name))
        .sort();
      expect(
        invokeAll(s3, ".")
          .map(([name]) => name)
          .sort()
      ).toEqual(objectNames);
      expect(objectNames).toHaveLength(27);

      for (const key of DOT_ONLY_KEYS) {
        for (const [name, call] of invokeAll(s3, key)) {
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
            s3.presign[presignName]({ bucket: "my-bucket", key });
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

  it.each([
    ["my-bucket", "../another-bucket/a.sql"],
    ["my-bucket", "users/1/../2/a.sql"],
    ["my-bucket", "a/.."],
    ["..", "another-bucket/a.sql"],
    [".", "another-bucket/a.sql"],
  ])("is refused for bucket %s and key %s", async (bucket, key) => {
    for (const clientWith of [s3With(), s3With(true), b2With]) {
      await expect(addressOf(clientWith, bucket, key)).rejects.toThrow(
        /^S3 request was not sent/
      );
    }
    expect(() => s3With()(fetch).presign.getObject({ bucket, key })).toThrow(
      S3Error
    );
  });

  it("does not take another host from an Object Lambda route", async () => {
    const addresses: string[] = [];
    const s3 = s3With()(async (input) => {
      addresses.push(String(input));
      return new Response(null, { status: 200 });
    }) as ReturnType<typeof createS3>;
    const send = (requestRoute: string) =>
      s3.objectLambda.writeGetObjectResponse({
        requestRoute,
        requestToken: "made-up",
        body: "x",
      });

    await send("io-use1-001");
    await expect(send("2130706433/x")).rejects.toThrow(/requestRoute/);

    expect(addresses).toEqual([
      "https://io-use1-001.s3-object-lambda.eu-west-1.amazonaws.com/WriteGetObjectResponse",
    ]);
  });
});

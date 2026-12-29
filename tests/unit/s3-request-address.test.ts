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
    expect(await addressOf(s3With(), "my-bucket", "./a/./b.png")).toBe(
      "https://my-bucket.s3.eu-west-1.amazonaws.com/a/b.png"
    );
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

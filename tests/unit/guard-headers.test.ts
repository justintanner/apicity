import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  checkAddress,
  guardHeaders,
} from "../../shared/provider-src/guard-headers";

describe("guardHeaders", () => {
  const received: Array<{ auth: string | undefined; url: string | undefined }> =
    [];
  const guarded = guardHeaders(fetch);
  let server: Server;
  let url: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      received.push({ auth: req.headers.authorization, url: req.url });
      res.end("ok");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it.each([
    ["a line break", "key-one\nkey-two"],
    ["a line break, and one more at the end", "key-one\nkey-two\n"],
    ["a carriage return", "key-one\rkey-two"],
    ["a NUL character", "key-one\0key-two"],
  ])("names the header, not the value, for %s", async (_what, key) => {
    received.length = 0;
    const Authorization = `Bearer ${key}`;
    const headers = [
      { "Content-Type": "application/json", Authorization },
      [
        ["Content-Type", "application/json"],
        ["Authorization", Authorization],
      ] as [string, string][],
    ];

    for (const form of headers) {
      const error = await guarded(url, { headers: form }).catch(
        (reason: unknown) => reason
      );
      expect(error).toBeInstanceOf(TypeError);
      expect(String(error)).toContain("Authorization");
      expect(String(error)).not.toMatch(/key-(one|two)/);
    }
    expect(received).toEqual([]);
  });

  it.each([
    ["a plain value", "Bearer key-one", "Bearer key-one"],
    ["a line break at the end", "Bearer key-one\r\n", "Bearer key-one"],
    ["a tab inside", "Bearer\tkey-one", "Bearer\tkey-one"],
  ])("sends %s as fetch does", async (_what, value, arrives) => {
    received.length = 0;

    await guarded(url, { headers: { Authorization: value } });
    await fetch(url, { headers: { Authorization: value } });

    expect(received.map((r) => r.auth)).toEqual([arrives, arrives]);
  });

  it("passes on calls without headers, and Headers objects", async () => {
    received.length = 0;

    await guarded(url);
    await guarded(url, {
      headers: new Headers({ Authorization: "Bearer key-one" }),
    });

    expect(received.map((r) => r.auth)).toEqual([undefined, "Bearer key-one"]);
  });

  it.each([
    ["trailing single dot", "v1/items/."],
    ["trailing double dot", "v1/items/.."],
    ["middle single dot", "v1/items/./detail"],
    ["middle double dot", "v1/items/../other"],
    ["root single dot", "."],
    ["root double dot", ".."],
    ["dot before query", "v1/items/..?keep=1"],
    ["dot before hash", "v1/items/..#frag"],
    ["percent-encoded single dot", "v1/items/%2e/detail"],
    ["uppercase percent-encoded single dot", "v1/items/%2E"],
    ["percent-encoded double dot", "v1/items/%2e%2e"],
    ["mixed percent-encoded double dot (leading)", "v1/items/.%2E/other"],
    ["mixed percent-encoded double dot (trailing)", "v1/items/%2e./other"],
    ["backslash single dot", "v1\\items\\.\\detail"],
    ["backslash double dot", "v1\\items\\..\\other"],
    ["line break inside double dot", "v1/items/.\n."],
    ["trailing space after double dot", "v1/items/.. "],
  ])(
    "refuses %s without sending or quoting the address",
    async (_what, path) => {
      received.length = 0;
      const secretUrl = `${url}botSECRET_TOKEN/${path}`;

      const error = await guarded(secretUrl).catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(TypeError);
      expect(String(error)).toContain('"." or ".."');
      expect(String(error)).not.toContain("SECRET_TOKEN");
      expect(received).toEqual([]);
    }
  );

  it("refuses dot segments in relative and scheme-relative addresses", () => {
    expect(() => checkAddress("/v1/items/..")).toThrow(TypeError);
    expect(() => checkAddress("/v1/./items")).toThrow(TypeError);
    expect(() => checkAddress("//example.com/v1/items/..")).toThrow(TypeError);
    expect(() => checkAddress("https://example.com")).not.toThrow();
    expect(() => checkAddress("https://example.com?path=../a")).not.toThrow();
  });

  it.each([
    ["dots in a file name", "v1/items/a.json"],
    ["three dots", "v1/items/..."],
    ["dots inside segments", "v1/a..b/..c/d.."],
    ["leading dot name", "v1/.hidden"],
    ["trailing dot name", "v1/item."],
    ["double-encoded percent-2e", "v1/items/%252e%252e"],
    ["dots in query parameters", "v1/items?path=../secret&dot=."],
    ["dots in fragment", "v1/items#../secret"],
  ])("sends %s as fetch does", async (_what, path) => {
    received.length = 0;

    await guarded(`${url}${path}`);

    expect(received).toHaveLength(1);
  });

  it("passes URL objects through", async () => {
    received.length = 0;

    await guarded(new URL(`${url}v1/items/ok`));

    expect(received).toHaveLength(1);
  });
});

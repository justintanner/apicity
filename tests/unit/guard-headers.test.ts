import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { guardHeaders } from "../../shared/provider-src/guard-headers";

describe("guardHeaders", () => {
  const received: Array<string | undefined> = [];
  const guarded = guardHeaders(fetch);
  let server: Server;
  let url: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      received.push(req.headers.authorization);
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

    expect(received).toEqual([arrives, arrives]);
  });

  it("passes on calls without headers, and Headers objects", async () => {
    received.length = 0;

    await guarded(url);
    await guarded(url, {
      headers: new Headers({ Authorization: "Bearer key-one" }),
    });

    expect(received).toEqual([undefined, "Bearer key-one"]);
  });
});

import { describe, expect, it } from "vitest";

import { createTiktokCreativeCenter } from "@apicity/tiktok-creative-center";
import type { TiktokCreativeCenterError } from "@apicity/tiktok-creative-center";

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

const WEEK = {
  countryCode: "TH",
  periodDimension: 3,
  periodEndTimestamp: 1792886400,
  orderByMetric: 1,
} as const;

function capture(respond: () => Response) {
  const requests: CapturedRequest[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });
    return respond();
  };
  return { requests, fetch };
}

function textResponse(text: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Never answers; rejects once the request's signal aborts.
const hangingFetch: typeof globalThis.fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener(
      "abort",
      () => reject(new Error("aborted")),
      { once: true }
    );
  });

function list(provider: ReturnType<typeof createTiktokCreativeCenter>) {
  return provider.ads.creativeOne.report.creativeCenterGetTopContentsList;
}

describe("tiktok-creative-center provider", () => {
  it("rejects a nonzero BaseResp.StatusCode that arrives with HTTP 200", async () => {
    const body = {
      BaseResp: {
        StatusCode: 38014004,
        StatusMessage: "not supported top contents setting",
      },
      pagination: {},
    };
    const { fetch } = capture(() => textResponse(JSON.stringify(body)));

    await expect(
      list(createTiktokCreativeCenter({ fetch }))({
        ...WEEK,
        periodDimension: 4 as never,
      })
    ).rejects.toMatchObject({
      name: "TiktokCreativeCenterError",
      message:
        "TikTok Creative Center error 38014004: not supported top contents setting",
      status: 200,
      statusCode: 38014004,
      body,
    } satisfies Partial<TiktokCreativeCenterError>);
  });

  it("rejects an answer without BaseResp, such as an HTML page", async () => {
    const { fetch } = capture(
      () => new Response("<!DOCTYPE html><html></html>", { status: 200 })
    );

    await expect(
      list(createTiktokCreativeCenter({ fetch }))(WEEK)
    ).rejects.toMatchObject({
      name: "TiktokCreativeCenterError",
      message: "TikTok Creative Center answered without BaseResp.StatusCode",
      status: 200,
      body: "<!DOCTYPE html><html></html>",
    });
  });

  it("rejects an HTTP error with its status and a bounded message", async () => {
    const page = `<html>${"x".repeat(500)}</html>`;
    const { fetch } = capture(() => new Response(page, { status: 503 }));

    const error = (await list(createTiktokCreativeCenter({ fetch }))(
      WEEK
    ).catch((caught: unknown) => caught)) as TiktokCreativeCenterError;

    expect(error).toMatchObject({
      name: "TiktokCreativeCenterError",
      status: 503,
      body: page,
    });
    expect(error.message).toBe(
      `TikTok Creative Center error 503: ${page.slice(0, 200)}`
    );
  });

  it("reports a timeout as 408, a caller abort as 499 and no response as 500", async () => {
    await expect(
      list(createTiktokCreativeCenter({ timeout: 1, fetch: hangingFetch }))(
        WEEK
      )
    ).rejects.toMatchObject({ status: 408 });

    const caller = new AbortController();
    const pending = list(createTiktokCreativeCenter({ fetch: hangingFetch }))(
      WEEK,
      caller.signal
    );
    caller.abort();
    await expect(pending).rejects.toMatchObject({ status: 499 });

    await expect(
      list(
        createTiktokCreativeCenter({
          fetch: async () => {
            throw new TypeError("fetch failed");
          },
        })
      )(WEEK)
    ).rejects.toMatchObject({
      message: "TikTok Creative Center request failed: fetch failed",
      status: 500,
    });
  });
});

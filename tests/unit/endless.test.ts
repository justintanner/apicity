import { describe, expect, it } from "vitest";

import { createEndless } from "@apicity/endless";
import type { EndlessError } from "@apicity/endless";

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

function capture(respond: () => Response) {
  const requests: CapturedRequest[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });
    return respond();
  };
  return { requests, fetch };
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

describe("endless provider", () => {
  it("keeps a non-JSON error body as text", async () => {
    const { fetch } = capture(
      () => new Response("bad gateway", { status: 502 })
    );
    const endless = createEndless({ fetch });

    const error = await endless.social.tiktokTrends
      .public({ region: "peru" })
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: "EndlessError",
      message: "Endless API error 502: bad gateway",
      status: 502,
      body: "bad gateway",
    } satisfies Partial<EndlessError>);
    expect((error as EndlessError).code).toBeUndefined();
  });

  it("reports a timeout as 408 and a caller abort as 499", async () => {
    const timedOut = createEndless({ timeout: 1, fetch: hangingFetch });
    await expect(
      timedOut.social.tiktokTrends.public({ region: "chile" })
    ).rejects.toMatchObject({ name: "EndlessError", status: 408 });

    const caller = new AbortController();
    const aborted = createEndless({ fetch: hangingFetch });
    const pending = aborted.social.tiktokTrends.public(
      { region: "chile" },
      caller.signal
    );
    caller.abort();
    await expect(pending).rejects.toMatchObject({
      name: "EndlessError",
      status: 499,
    });
  });

  it("reports a request that never got a response as 500 with its cause", async () => {
    const endless = createEndless({
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });

    await expect(
      endless.social.tiktokTrends.public({ region: "egypt" })
    ).rejects.toMatchObject({
      name: "EndlessError",
      message: "Endless request failed: fetch failed",
      status: 500,
    });
  });
});

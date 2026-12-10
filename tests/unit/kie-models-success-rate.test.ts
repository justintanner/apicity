import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";

/**
 * `get.api.v1.models.successRate` with an injected fetch: no network, no
 * recording (ac-cygxx7 REQ-004, REQ-006, REQ-007 item 5).
 */
interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
}

// Answers the i-th call with the i-th responder (the last one repeats).
function stub(...responders: Array<() => Response>) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(
      (init?.headers ?? {}) as Record<string, string>
    )) {
      headers[name.toLowerCase()] = value;
    }
    seen.push({ url: String(input), method: init?.method ?? "GET", headers });
    return responders[Math.min(seen.length, responders.length) - 1]();
  }) as typeof fetch;
  return {
    seen,
    provider: createKie({ apiKey: "test-key", fetch: fetchImpl }),
  };
}

function json(body: unknown, status = 200): () => Response {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
}

const MODEL = "kling/v2-1-master-text-to-video";

// Two buckets of the probe's answer: one with traffic, one without.
const RATES = {
  code: 200,
  msg: "success",
  data: {
    model: MODEL,
    points: [
      {
        start: "2026-09-29T21:30:00Z",
        end: "2026-09-29T21:40:00Z",
        successRate: 91.0,
        errorRate: 9.0,
        isNormal: true,
      },
      {
        start: "2026-09-29T21:40:00Z",
        end: "2026-09-29T21:50:00Z",
        successRate: null,
        errorRate: null,
        isNormal: true,
      },
    ],
  },
};

describe("kie get.api.v1.models.successRate (injected fetch)", () => {
  it("carries the key only as `Authorization: Bearer`", async () => {
    const { seen, provider } = stub(json(RATES));
    await provider.get.api.v1.models.successRate(MODEL);

    expect(seen[0].headers.authorization).toBe("Bearer test-key");
    expect(seen[0].headers.apikey).toBeUndefined();
    expect(seen[0].headers["x-api-key"]).toBeUndefined();
  });
});

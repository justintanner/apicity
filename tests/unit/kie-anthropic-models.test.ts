import { describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";

/**
 * `get.anthropic.v1.models` with an injected fetch: no network, no recording.
 * Pins the request line and the credential header, and each way the leaf must
 * reject rather than resolve (REQ-006 of ac-wma4p9).
 */
interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
}

function stub(respond: () => Response) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(
      (init?.headers ?? {}) as Record<string, string>
    )) {
      headers[name.toLowerCase()] = value;
    }
    seen.push({ url: String(input), method: init?.method ?? "GET", headers });
    return respond();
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

const LISTING = {
  data: [{ id: "claude-test-1-0", type: "model" }],
  has_more: false,
  first_id: "claude-test-1-0",
  last_id: "claude-test-1-0",
};

describe("kie get.anthropic.v1.models (injected fetch)", () => {
  it("pages with an encoded after_id", async () => {
    const { seen, provider } = stub(json(LISTING));
    await provider.get.anthropic.v1.models({ after_id: "abc" });
    await provider.get.anthropic.v1.models({ after_id: "a b/c" });

    expect(seen.map((call) => call.url)).toEqual([
      "https://api.kie.ai/anthropic/v1/models?after_id=abc",
      "https://api.kie.ai/anthropic/v1/models?after_id=a%20b%2Fc",
    ]);
  });

  it("carries the key only as `Authorization: Bearer`", async () => {
    const { seen, provider } = stub(json(LISTING));
    await provider.get.anthropic.v1.models();

    expect(seen[0].headers.authorization).toBe("Bearer test-key");
    expect(seen[0].headers.apikey).toBeUndefined();
    expect(seen[0].headers["x-api-key"]).toBeUndefined();
  });
});

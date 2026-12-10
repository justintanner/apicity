// Tests for query string builders across providers — pure functions, no API calls
import { describe, it, expect } from "vitest";

// Fal query string builder tests
import { createFal } from "../../packages/provider/fal/src/fal";

// XAI query builders
import { createXai } from "../../packages/provider/xai/src/xai";

// Anthropic query builder tests
import { createAnthropic } from "../../packages/provider/anthropic/src/anthropic";

describe("fal buildQueryString", () => {
  it("skips undefined values", async () => {
    let capturedUrl = "";
    const mockFetch = (url: string): Promise<Response> => {
      capturedUrl = url;
      return Promise.resolve(
        new Response(
          JSON.stringify({ models: [], next_cursor: null, has_more: false }),
          { status: 200 }
        )
      );
    };
    const p = createFal({ apiKey: "test", fetch: mockFetch as typeof fetch });
    await p.v1.models({ endpoint_id: "test-model", q: undefined });
    expect(capturedUrl).toContain("endpoint_id=test-model");
    expect(capturedUrl).not.toContain("q=");
  });
});

describe("xai buildQuery", () => {
  it("filters out null values via collections", async () => {
    let capturedUrl = "";
    const mockFetch = (url: string): Promise<Response> => {
      capturedUrl = url;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            collections: [],
            pagination_token: null,
          }),
          { status: 200 }
        )
      );
    };
    const p = createXai({ apiKey: "test", fetch: mockFetch as typeof fetch });
    await p.get.managementApi.v1.collections({
      limit: 10,
      team_id: null as unknown as string,
    });
    expect(capturedUrl).toContain("limit=10");
    expect(capturedUrl).not.toContain("team_id");
  });
});

describe("anthropic list query params", () => {
  it("converts numeric limit to string", async () => {
    let capturedUrl = "";
    const mockFetch = (url: string): Promise<Response> => {
      capturedUrl = url;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: [],
            has_more: false,
            first_id: "",
            last_id: "",
          }),
          { status: 200 }
        )
      );
    };
    const p = createAnthropic({
      apiKey: "test",
      fetch: mockFetch as typeof fetch,
    });
    await p.get.v1.messages.batches.list({ limit: 25 });
    expect(capturedUrl).toContain("limit=25");
  });
});

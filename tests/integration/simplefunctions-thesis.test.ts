import { describe, expect, it } from "vitest";

import { createSimpleFunctions } from "@apicity/simplefunctions";

interface CapturedRequest {
  url: string;
  method: string;
  headers: Headers;
  body?: string;
}

interface MockResponse {
  status?: number;
  body?: unknown;
}

function inputUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function createJsonFetch(
  calls: CapturedRequest[],
  responses: MockResponse[] = []
): typeof fetch {
  return async (input, init) => {
    calls.push({
      url: inputUrl(input),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
    });

    const response = responses.shift() ?? { body: { ok: true } };
    return new Response(JSON.stringify(response.body ?? { ok: true }), {
      status: response.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
}

function parsedUrl(call: CapturedRequest): URL {
  return new URL(call.url);
}

function expectAuth(call: CapturedRequest): void {
  expect(call.headers.get("Authorization")).toBe("Bearer sf_live_test");
}

function expectJsonBody(call: CapturedRequest): Record<string, unknown> {
  expect(call.body).toBeTypeOf("string");
  return JSON.parse(call.body ?? "{}") as Record<string, unknown>;
}

describe("simplefunctions thesis injected fetch coverage", () => {
  it("serializes top-level thesis lifecycle calls", async () => {
    const calls: CapturedRequest[] = [];
    const provider = createSimpleFunctions({
      apiKey: "sf_live_test",
      fetch: createJsonFetch(calls),
    });

    const result = await provider.api.thesis({ limit: 2, status: "active" });
    await provider.api.thesis.create({
      body: { title: "Macro thesis" },
      query: { dryRun: true },
    });
    await provider.api.thesis.retrieve({
      id: " thesis/1 ",
      include: "nodes",
    });
    await provider.api.thesis.update({
      id: "thesis 1",
      score: 0.7,
      title: "Updated",
    });
    await provider.api.thesis.delete({
      id: "thesis 1",
      reason: "cleanup",
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toHaveLength(5);

    const listUrl = parsedUrl(calls[0]);
    expect(calls[0].method).toBe("GET");
    expect(listUrl.pathname).toBe("/api/thesis");
    expect(listUrl.searchParams.get("limit")).toBe("2");
    expect(listUrl.searchParams.get("status")).toBe("active");
    expectAuth(calls[0]);

    const createUrl = parsedUrl(calls[1]);
    expect(calls[1].method).toBe("POST");
    expect(createUrl.pathname).toBe("/api/thesis/create");
    expect(createUrl.searchParams.get("dryRun")).toBe("true");
    expect(expectJsonBody(calls[1])).toEqual({ title: "Macro thesis" });
    expectAuth(calls[1]);

    const retrieveUrl = parsedUrl(calls[2]);
    expect(calls[2].method).toBe("GET");
    expect(retrieveUrl.pathname).toBe("/api/thesis/thesis%2F1");
    expect(retrieveUrl.searchParams.get("include")).toBe("nodes");
    expectAuth(calls[2]);

    expect(calls[3].method).toBe("PATCH");
    expect(parsedUrl(calls[3]).pathname).toBe("/api/thesis/thesis%201");
    expect(expectJsonBody(calls[3])).toEqual({
      score: 0.7,
      title: "Updated",
    });
    expectAuth(calls[3]);

    expect(calls[4].method).toBe("DELETE");
    expect(parsedUrl(calls[4]).pathname).toBe("/api/thesis/thesis%201");
    expect(expectJsonBody(calls[4])).toEqual({ reason: "cleanup" });
    expectAuth(calls[4]);
  });

  it("exposes thesis write endpoints through method namespaces", async () => {
    const calls: CapturedRequest[] = [];
    const provider = createSimpleFunctions({
      apiKey: "sf_live_test",
      fetch: createJsonFetch(calls),
    });

    await provider.post.api.thesis.create({ body: { title: "Post ns" } });
    await provider.patch.api.thesis.positions.update({
      body: { size: 3 },
      id: "thesis/1",
      posId: "pos/1",
    });
    await provider.delete.api.thesis.unpublish({ id: "thesis/1" });

    expect(calls).toHaveLength(3);
    expect(calls[0].method).toBe("POST");
    expect(parsedUrl(calls[0]).pathname).toBe("/api/thesis/create");
    expect(expectJsonBody(calls[0])).toEqual({ title: "Post ns" });

    expect(calls[1].method).toBe("PATCH");
    expect(parsedUrl(calls[1]).pathname).toBe(
      "/api/thesis/thesis%2F1/positions/pos%2F1"
    );
    expect(expectJsonBody(calls[1])).toEqual({ size: 3 });

    expect(calls[2].method).toBe("DELETE");
    expect(parsedUrl(calls[2]).pathname).toBe("/api/thesis/thesis%2F1/publish");
  });
});

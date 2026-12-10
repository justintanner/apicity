import { describe, it, expect } from "vitest";
import { createDoltHub } from "@apicity/dolthub";

describe("dolthub v2 operations get", () => {
  it("should omit the Authorization header when no apiToken is set", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({
            data: {
              id: "op-123",
              type: "fork",
              status: "queued",
              created_at: "2026-07-11T04:00:00Z",
              cancelable: false,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await provider.api.v2.operations.get({ id: "op-123" });
    expect(capturedHeaders.authorization).toBeUndefined();
  });
});

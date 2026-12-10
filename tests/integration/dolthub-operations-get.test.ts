import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createDoltHub, DoltHubError } from "@apicity/dolthub";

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

describe("dolthub v2 operations get integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should surface the live 401 problem-details for an unauthenticated poll", async () => {
    ctx = setupPolly("dolthub/operations-get-unauthenticated");
    // No apiToken: the live v2 poll endpoint returns an RFC 9457 problem-details
    // 401 without mutating anything. This exercises the real v2 transport + the
    // problem-details -> DoltHubError mapping end-to-end against DoltHub, on the
    // GET /api/v2/operations/{id} path.
    const provider = createDoltHub();
    let capturedError: unknown;
    try {
      await provider.api.v2.operations.get({
        id: "fork/dolthub/ip-to-country/abc123",
      });
    } catch (err) {
      capturedError = err;
    }
    expect(capturedError).toBeInstanceOf(DoltHubError);
    const err = capturedError as DoltHubError;
    expect(err.status).toBe(401);
    expect(err.code).toBe("UNAUTHENTICATED");
    expect(err.title).toBeTruthy();
  });
});

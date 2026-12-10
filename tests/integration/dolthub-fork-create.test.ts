import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createDoltHub, DoltHubError } from "@apicity/dolthub";

describe("dolthub v2 fork create", () => {
  it("should omit the Authorization header when no apiToken is set", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({ data: { id: "op", href: "https://x" } }),
          { status: 202, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await provider.api.v2.databases.forks.create({
      owner: "dolthub",
      database: "ip-to-country",
      newOwner: "taylor",
    });

    expect(capturedHeaders.authorization).toBeUndefined();
  });
});

describe("dolthub v2 fork create integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should surface the live 401 problem-details for an unauthenticated fork", async () => {
    ctx = setupPolly("dolthub/fork-create-unauthenticated");
    // No apiToken: the live v2 endpoint returns an RFC 9457 problem-details 401
    // without mutating anything. This exercises the real v2 transport + the
    // problem-details -> DoltHubError mapping end-to-end against DoltHub.
    const provider = createDoltHub();
    let capturedError: unknown;
    try {
      await provider.api.v2.databases.forks.create({
        owner: "dolthub",
        database: "ip-to-country",
        newOwner: "apicity-fork-probe",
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

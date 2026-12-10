import { describe, it, expect } from "vitest";
import { createDoltHub } from "@apicity/dolthub";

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

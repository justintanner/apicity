import { describe, expect, it } from "vitest";
import {
  createDoltHub,
  DoltHubV2SqlWriteRequestSchema,
} from "@apicity/dolthub";

const VALID_REQUEST = {
  owner: "dolthub",
  database: "ip-to-country",
  fromBranch: "main",
  toBranch: "feature/new-states",
  query: "INSERT INTO states (name, abbr) VALUES ('Puerto Rico', 'PR')",
};

describe("dolthub v2 sql write", () => {
  it("omits the Authorization header when no apiToken is set", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({
            data: { id: "op-1", href: "/api/v2/operations/op-1" },
            meta: {},
          }),
          { status: 202, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await provider.api.v2.databases.sql.write(VALID_REQUEST);

    expect(capturedHeaders.authorization).toBeUndefined();
  });

  it("validates the request body via the exported zod schema", () => {
    expect(
      DoltHubV2SqlWriteRequestSchema.safeParse(VALID_REQUEST).success
    ).toBe(true);

    // All five fields are required by v2.
    for (const field of [
      "owner",
      "database",
      "fromBranch",
      "toBranch",
      "query",
    ] as const) {
      const missing: Record<string, string> = { ...VALID_REQUEST };
      delete missing[field];
      expect(DoltHubV2SqlWriteRequestSchema.safeParse(missing).success).toBe(
        false
      );

      // Every field is .min(1): present-but-empty is rejected, not just
      // missing.
      expect(
        DoltHubV2SqlWriteRequestSchema.safeParse({
          ...VALID_REQUEST,
          [field]: "",
        }).success
      ).toBe(false);
    }
  });
});

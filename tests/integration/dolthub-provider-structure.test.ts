import { describe, it, expect } from "vitest";
import { createDoltHub } from "@apicity/dolthub";

describe("dolthub provider structure", () => {
  it("should pass apiToken in authorization header", async () => {
    let capturedHeaders: Record<string, string> = {};
    const provider = createDoltHub({
      apiToken: "test-token-123",
      fetch: async (_url, init) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(
          JSON.stringify({
            query_execution_status: "Success",
            query_execution_message: "",
            repository_owner: "test",
            repository_name: "test",
            commit_ref: "main",
            sql_query: "SELECT 1",
            schema: [],
            rows: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });
    await provider.v1alpha1.sql.read({
      owner: "test",
      database: "test",
      query: "SELECT 1",
    });
    expect(capturedHeaders.authorization).toBe("token test-token-123");
  });
});

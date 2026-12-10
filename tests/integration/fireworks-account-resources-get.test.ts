import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFireworks } from "@apicity/fireworks";

describe("fireworks account resources GET endpoints integration", () => {
  const accountId = "test-account";

  function provider() {
    return createFireworks({
      apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
    });
  }

  describe("apiKeys", () => {
    describe("list api keys", () => {
      let ctx: PollyContext;
      beforeEach(() => {
        ctx = setupPolly("fireworks/apikeys-list");
      });
      afterEach(async () => {
        await teardownPolly(ctx);
      });

      it("should list api keys for a user", async () => {
        const result = await provider().inference.v1.accounts.apiKeys.list(
          accountId,
          "test-user"
        );
        expect(result).toBeDefined();
        expect(result.apiKeys).toBeDefined();
        expect(Array.isArray(result.apiKeys)).toBe(true);
      });
    });
  });

  describe("secrets", () => {
    describe("get secret", () => {
      let ctx: PollyContext;
      beforeEach(() => {
        ctx = setupPolly("fireworks/secrets-get");
      });
      afterEach(async () => {
        await teardownPolly(ctx);
      });

      it("should get managed test secret details", async () => {
        // TEST_SECRET is a managed fixture secret with redacted value.
        const result = await provider().inference.v1.accounts.secrets.get(
          accountId,
          "test-secret"
        );

        expect(result).toMatchObject({
          keyName: "TEST_SECRET",
          name: "accounts/test-account/secrets/test-secret",
          value: "",
        });
      });
    });
  });
});

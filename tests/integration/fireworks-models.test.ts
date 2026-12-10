import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFireworks } from "@apicity/fireworks";

describe("fireworks models CRUD integration", () => {
  let ctx: PollyContext;
  const accountId = "fireworks";

  describe("list models", () => {
    beforeEach(() => {
      ctx = setupPolly("fireworks/models-list");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should list models for an account", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });
      const result = await provider.inference.v1.accounts.models.list(
        accountId,
        {
          pageSize: 5,
        }
      );
      expect(result.models).toBeDefined();
      expect(Array.isArray(result.models)).toBe(true);
    });
  });

  describe("get model", () => {
    beforeEach(() => {
      ctx = setupPolly("fireworks/models-get");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should get a specific model", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });
      const result = await provider.inference.v1.accounts.models.get(
        accountId,
        "llama-v3p3-70b-instruct"
      );
      expect(result.name).toBeTruthy();
      expect(result.kind).toBeTruthy();
    });
  });
});

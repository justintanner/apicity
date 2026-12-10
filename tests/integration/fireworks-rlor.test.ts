import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFireworks } from "@apicity/fireworks";

describe("fireworks rlor trainer jobs integration", () => {
  const accountId = "test-account";

  function provider() {
    return createFireworks({
      apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
    });
  }

  describe("list RLOR trainer jobs", () => {
    let ctx: PollyContext;
    beforeEach(() => {
      ctx = setupPolly("fireworks/rlor-trainer-jobs-list");
    });
    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should list RLOR trainer jobs", async () => {
      const result =
        await provider().inference.v1.accounts.rlorTrainerJobs.list(accountId, {
          pageSize: 5,
        });
      expect(result).toBeDefined();
      expect(result.rlorTrainerJobs).toBeDefined();
      expect(Array.isArray(result.rlorTrainerJobs)).toBe(true);
    });
  });

  describe("create RLOR trainer job", () => {
    let ctx: PollyContext;
    beforeEach(() => {
      ctx = setupPolly("fireworks/rlor-trainer-jobs-create");
    });
    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should handle API error for invalid evaluator field", async () => {
      // The API rejects the "evaluator" field as unknown
      await expect(
        provider().inference.v1.accounts.rlorTrainerJobs.create(accountId, {
          dataset: "accounts/test-account/datasets/test-rlor-dataset",
          evaluator: "accounts/test-account/evaluators/test-evaluator",
          displayName: "Test RLOR Trainer Job",
          trainingConfig: {
            baseModel: "accounts/fireworks/models/llama-v3p1-8b-instruct",
            epochs: 1,
            learningRate: 1e-5,
          },
        })
      ).rejects.toMatchObject({
        name: "FireworksError",
        status: 400,
        body: { message: expect.stringContaining('unknown field "evaluator"') },
      });
    });
  });
});

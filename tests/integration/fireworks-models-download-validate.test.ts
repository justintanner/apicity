import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFireworks, FireworksError } from "@apicity/fireworks";

describe("fireworks models download endpoint and validate upload", () => {
  let ctx: PollyContext;
  const accountId = "fireworks";
  const modelId = "llama-v3p3-70b-instruct";

  describe("get download endpoint", () => {
    beforeEach(() => {
      ctx = setupPolly("fireworks/models-download-endpoint");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    // Foundation models (accounts/fireworks/...) are not downloadable by
    // users; the API returns 403. These tests pin that contract.
    it("should 403 when requesting download endpoint for foundation model", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });

      const err = await provider.inference.v1.accounts.models
        .getDownloadEndpoint(accountId, modelId, { readMask: "url,expiration" })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(FireworksError);
      expect((err as FireworksError).status).toBe(403);
    });
  });

  describe("validate upload", () => {
    beforeEach(() => {
      ctx = setupPolly("fireworks/models-validate-upload");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should 403 when validating upload for foundation model", async () => {
      const provider = createFireworks({
        apiKey: process.env.FIREWORKS_API_KEY ?? "fw-test-key",
      });

      // `readMask` is an optional request field sent as a query param at
      // runtime and declared on the request type.
      const err = await provider.inference.v1.accounts.models
        .validateUpload(accountId, modelId, {
          readMask: "status,errors",
        })
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(FireworksError);
      expect((err as FireworksError).status).toBe(403);
    });
  });
});

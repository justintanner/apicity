import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createFal } from "@apicity/fal";

describe("fal models pricing integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should get model pricing", async () => {
    ctx = setupPolly("fal/models-pricing");
    const provider = createFal({
      apiKey: process.env.FAL_ADMIN_API_KEY ?? "fal-admin-test-key",
    });
    const result = await provider.v1.models.pricing({
      endpoint_id: "fal-ai/flux/dev",
    });
    expect(result.prices).toBeDefined();
    expect(Array.isArray(result.prices)).toBe(true);
    expect(result.prices.length).toBeGreaterThan(0);
  });
});

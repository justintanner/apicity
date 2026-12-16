import { afterEach, describe, expect, it } from "vitest";
import { createFirecrawl, FirecrawlError } from "@apicity/firecrawl";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("firecrawl v2.team.creditUsage integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reads the remaining and plan credits", async () => {
    ctx = setupPolly("firecrawl/credit-usage");
    const client = createFirecrawl({
      apiKey: process.env.FIRECRAWL_API_KEY ?? "fc-test-key",
    });
    const response = await client.v2.team.creditUsage();
    expect(response.success).toBe(true);
    expect(typeof response.data.remainingCredits).toBe("number");
    expect(typeof response.data.planCredits).toBe("number");
    expect(typeof response.data.billingPeriodStart).toBe("string");
    expect(typeof response.data.billingPeriodEnd).toBe("string");
  });

  it("rejects an invalid key with FirecrawlError", async () => {
    ctx = setupPolly("firecrawl/invalid-key");
    const client = createFirecrawl({
      apiKey: "fc-invalid00000000000000000000000000",
    });
    const error = await client.v2.team
      .creditUsage()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(FirecrawlError);
    expect(error).toMatchObject({
      status: 401,
      body: { success: false, error: "Unauthorized: Invalid token" },
    });
  });
});

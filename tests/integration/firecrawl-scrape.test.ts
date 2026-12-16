import { afterEach, describe, expect, it } from "vitest";
import {
  createFirecrawl,
  FirecrawlError,
  type FirecrawlHirebaseJobsSearchData,
} from "@apicity/firecrawl";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// Paid: Hirebase jobs/search bills 2 Firecrawl credits per job returned, so
// limit 1 bills 2 credits. The unknown-capability call executes nothing.
describe("firecrawl v2.scrape integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("runs a Hirebase jobs/search with limit 1 and returns one live job", async () => {
    ctx = setupPolly("firecrawl/scrape-hirebase-jobs-search");
    const client = createFirecrawl({
      apiKey: process.env.FIRECRAWL_API_KEY ?? "fc-test-key",
    });
    const response = await client.v2.scrape({
      alexandria: {
        provider: "hirebase",
        capability: "jobs/search",
        options: { limit: 1 },
      },
    });
    expect(response.success).toBe(true);
    expect(typeof response.scrape_id).toBe("string");
    expect(response.data.alexandria).toHaveLength(1);
    const [result] = response.data.alexandria;
    if (result.error !== undefined) throw new Error(result.error.message);
    expect(result).toMatchObject({
      provider: "hirebase",
      capability: "jobs/search",
      creditsCost: 2,
    });
    const data = result.data as FirecrawlHirebaseJobsSearchData;
    expect(data.jobs).toHaveLength(1);
    expect(typeof data.jobs[0]._id).toBe("string");
    expect(typeof data.jobs[0].job_title).toBe("string");
    expect(response.data.creditsCost).toBe(2);
  });

  it("rejects an unknown capability without running it", async () => {
    ctx = setupPolly("firecrawl/scrape-unknown-capability");
    const client = createFirecrawl({
      apiKey: process.env.FIRECRAWL_API_KEY ?? "fc-test-key",
    });
    const error = await client.v2
      .scrape({
        alexandria: { provider: "hirebase", capability: "jobs/not-a-tool" },
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(FirecrawlError);
    expect(error).toMatchObject({
      status: 404,
      code: "unknown_capability",
      body: { success: false },
    });
  });
});

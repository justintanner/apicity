import { afterEach, describe, expect, it } from "vitest";
import { createDoltHub } from "@apicity/dolthub";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("dolthub v2 pulls get integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("fetches a public database's single pull request with the detail envelope", async () => {
    // `dolthub/SHAQ` is a public database, so an unauthenticated read of pull
    // request #1 returns a populated `{ data }` envelope (v2 pulls.get allows
    // public reads, exactly like pulls.list). The single-pull payload is the
    // fuller detail model with structured from_branch / to_branch references.
    ctx = setupPolly("dolthub/pulls-get-v2");
    const provider = createDoltHub();
    const result = await provider.api.v2.databases.pulls.get({
      owner: "dolthub",
      database: "SHAQ",
      pull_number: 1,
    });

    expect(result.data.pull_number).toBe(1);
    expect(typeof result.data.title).toBe("string");
    expect(result.data.title.length).toBeGreaterThan(0);
    expect(typeof result.data.state).toBe("string");
    expect(typeof result.data.created_at).toBe("string");
    expect(typeof result.data.creator).toBe("string");
    // The fuller detail model carries structured branch references the compact
    // list summary omits.
    expect(typeof result.data.from_branch.branch_name).toBe("string");
    expect(typeof result.data.from_branch.database.owner).toBe("string");
    expect(typeof result.data.from_branch.database.name).toBe("string");
    expect(typeof result.data.to_branch.branch_name).toBe("string");
    expect(result.data.to_branch.database.owner).toBe("dolthub");
    expect(result.data.to_branch.database.name).toBe("SHAQ");
  });
});

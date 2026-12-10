import { afterEach, describe, expect, it } from "vitest";
import { createDoltHub } from "@apicity/dolthub";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("dolthub v2 pulls list integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("lists a public database's pull requests with its envelope intact", async () => {
    // `dolthub/SHAQ` is a public database with real pull requests, so an
    // unauthenticated read returns a populated `{ data }` envelope (the v2
    // pulls list allows public reads, exactly like branches.list). This is the
    // terminal (and only) page for this database, so the server omits `meta`.
    ctx = setupPolly("dolthub/pulls-list-v2");
    const provider = createDoltHub();
    const result = await provider.api.v2.databases.pulls.list({
      owner: "dolthub",
      database: "SHAQ",
    });

    expect(Array.isArray(result.data)).toBe(true);
    expect(result.data.length).toBeGreaterThan(0);
    for (const pull of result.data) {
      expect(typeof pull.pull_number).toBe("number");
      expect(typeof pull.title).toBe("string");
      expect(pull.title.length).toBeGreaterThan(0);
      expect(typeof pull.state).toBe("string");
      expect(typeof pull.created_at).toBe("string");
      expect(typeof pull.creator).toBe("string");
    }
    // The server omits `meta` at the end of the cursor sequence.
    expect(result.meta?.next_page_token).toBeUndefined();
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { createDoltHub } from "@apicity/dolthub";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("dolthub v2 branches list integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("lists a public database's branches with its envelope intact", async () => {
    ctx = setupPolly("dolthub/branches-list-v2");
    const provider = createDoltHub();
    const result = await provider.api.v2.databases.branches.list({
      owner: "dolthub",
      database: "ip-to-country",
    });

    expect(Array.isArray(result.data)).toBe(true);
    expect(result.data.length).toBeGreaterThan(0);
    expect(result.data[0].name).toBeTruthy();
    // The server omits `meta` at the end of the cursor sequence.
    expect(result.meta?.next_page_token).toBeUndefined();
  });

  it("lists a multi-branch public database and preserves the terminal envelope", async () => {
    // `dolthub/SHAQ` is the branch-richest database currently served by the v2
    // REST branches endpoint (a live read-only probe across the public corpus
    // found no database whose first page returns a cursor — the endpoint's page
    // size exceeds every public database's branch count). This recording proves
    // the `{ data, meta }` envelope round-trips with real multi-branch data and
    // that a real terminal page omits `meta.next_page_token` (REQ-009/REQ-011).
    ctx = setupPolly("dolthub/branches-list-v2-pagination");
    const provider = createDoltHub();
    const result = await provider.api.v2.databases.branches.list({
      owner: "dolthub",
      database: "SHAQ",
    });

    expect(Array.isArray(result.data)).toBe(true);
    // More than one real branch distinguishes this from the single-branch
    // `ip-to-country` fixture and exercises the list envelope.
    expect(result.data.length).toBeGreaterThan(1);
    for (const branch of result.data) {
      expect(typeof branch.name).toBe("string");
      expect(branch.name.length).toBeGreaterThan(0);
      expect(typeof branch.head_commit_sha).toBe("string");
      expect(typeof branch.last_updated_at).toBe("string");
    }
    // This is the terminal (and only) page for this database: no next cursor.
    expect(result.meta?.next_page_token).toBeUndefined();
  });
});

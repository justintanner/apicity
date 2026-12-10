import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createPolymarket } from "@apicity/polymarket";

describe("polymarket gamma series + tags surface", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("series() lists series as a bare JSON array", async () => {
    ctx = setupPolly("polymarket/gamma-series-list");
    const provider = createPolymarket();

    const res = await provider.get.gamma.series({ limit: 1 });
    expect(Array.isArray(res)).toBe(true);
    if (Array.isArray(res)) {
      expect(res.length).toBeGreaterThan(0);
      expect(typeof res[0].id).toBe("string");
      expect(typeof res[0].slug).toBe("string");
    }
  });

  it("series(id) retrieves a single series", async () => {
    ctx = setupPolly("polymarket/gamma-series-by-id");
    const provider = createPolymarket();

    const s = await provider.get.gamma.series("1");
    expect(Array.isArray(s)).toBe(false);
    if (!Array.isArray(s)) {
      expect(s.id).toBe("1");
    }
  });

  it("tags() lists tags as a bare JSON array", async () => {
    ctx = setupPolly("polymarket/gamma-tags-list");
    const provider = createPolymarket();

    const res = await provider.get.gamma.tags({ limit: 2 });
    expect(Array.isArray(res)).toBe(true);
    if (Array.isArray(res)) {
      expect(res.length).toBeGreaterThan(0);
    }
  });

  it("tags(id) retrieves a single tag", async () => {
    ctx = setupPolly("polymarket/gamma-tags-by-id");
    const provider = createPolymarket();

    const t = await provider.get.gamma.tags("2");
    expect(Array.isArray(t)).toBe(false);
    if (!Array.isArray(t)) {
      expect(t.id).toBe("2");
      expect(typeof t.label).toBe("string");
    }
  });
});

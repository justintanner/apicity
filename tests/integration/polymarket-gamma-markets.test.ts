import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createPolymarket } from "@apicity/polymarket";

const MARKET_ID = "540816";
const MARKET_SLUG = "russia-ukraine-ceasefire-before-gta-vi-554";

describe("polymarket gamma markets surface", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("markets() lists active markets as a bare JSON array", async () => {
    ctx = setupPolly("polymarket/gamma-markets-list");
    const provider = createPolymarket();

    const res = await provider.get.gamma.markets({ limit: 2, closed: false });

    expect(Array.isArray(res)).toBe(true);
    if (Array.isArray(res)) {
      expect(res.length).toBeGreaterThan(0);
      const m = res[0];
      expect(typeof m.id).toBe("string");
      expect(typeof m.slug).toBe("string");
      expect(typeof m.question).toBe("string");
    }
  });

  it("markets(id) retrieves a single market", async () => {
    ctx = setupPolly("polymarket/gamma-markets-by-id");
    const provider = createPolymarket();

    const m = await provider.get.gamma.markets(MARKET_ID);

    expect(Array.isArray(m)).toBe(false);
    if (!Array.isArray(m)) {
      expect(m.id).toBe(MARKET_ID);
      expect(m.slug).toBe(MARKET_SLUG);
    }
  });
});

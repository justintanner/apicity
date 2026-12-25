import { describe, it, expect } from "vitest";
import {
  PolymarketOptionsSchema,
  PolymarketClobL1HeadersSchema,
  PolymarketClobBalanceAllowanceQuerySchema,
  PolymarketClobSideSchema,
  PolymarketClobPlaceOrderRequestSchema,
  PolymarketClobTokenBatchRequestSchema,
  PolymarketClobPricesBatchRequestSchema,
  PolymarketClobPriceHistoryIntervalSchema,
  PolymarketClobBatchPricesHistoryRequestSchema,
} from "../../packages/provider/polymarket/src/zod";
import { createPolymarket } from "../../packages/provider/polymarket/src/index";

describe("Polymarket Zod schemas", () => {
  describe("PolymarketOptionsSchema", () => {
    it("accepts valid options with all fields", () => {
      const result = PolymarketOptionsSchema.safeParse({
        gammaBaseURL: "https://gamma.example.com",
        dataBaseURL: "https://data.example.com",
        clobBaseURL: "https://clob.example.com",
        timeout: 10000,
        fetch: globalThis.fetch,
      });
      expect(result.success).toBe(true);
    });

    it("accepts empty options", () => {
      const result = PolymarketOptionsSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("accepts valid clobBuilderCode and rejects malformed values", () => {
      const valid =
        "0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      expect(
        PolymarketOptionsSchema.safeParse({ clobBuilderCode: valid }).success
      ).toBe(true);
      expect(
        PolymarketOptionsSchema.safeParse({
          clobBuilderCode: valid.toUpperCase().replace("0X", "0x"),
        }).success
      ).toBe(true);
      expect(
        PolymarketOptionsSchema.safeParse({ clobBuilderCode: "0x1234" }).success
      ).toBe(false);
      expect(
        PolymarketOptionsSchema.safeParse({
          clobBuilderCode:
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        }).success
      ).toBe(false);

      expect(
        PolymarketClobPlaceOrderRequestSchema.safeParse({
          tokenID: "123",
          side: "BUY",
          price: 0.5,
          size: 10,
          builder: valid,
        }).success
      ).toBe(true);
      expect(
        PolymarketClobPlaceOrderRequestSchema.safeParse({
          tokenID: "123",
          side: "BUY",
          price: 0.5,
          size: 10,
          builder: "not-bytes32",
        }).success
      ).toBe(false);
    });

    it("rejects invalid timeout type", () => {
      const result = PolymarketOptionsSchema.safeParse({
        timeout: "fast",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobSideSchema", () => {
    it("accepts BUY", () => {
      const result = PolymarketClobSideSchema.safeParse("BUY");
      expect(result.success).toBe(true);
    });

    it("accepts SELL", () => {
      const result = PolymarketClobSideSchema.safeParse("SELL");
      expect(result.success).toBe(true);
    });

    it("rejects invalid side", () => {
      const result = PolymarketClobSideSchema.safeParse("HOLD");
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobTokenBatchRequestSchema", () => {
    it("accepts valid token array", () => {
      const result = PolymarketClobTokenBatchRequestSchema.safeParse([
        { token_id: "123" },
        { token_id: "456" },
      ]);
      expect(result.success).toBe(true);
    });

    it("rejects empty array", () => {
      const result = PolymarketClobTokenBatchRequestSchema.safeParse([]);
      expect(result.success).toBe(false);
    });

    it("rejects missing token_id", () => {
      const result = PolymarketClobTokenBatchRequestSchema.safeParse([
        { token_id: "123" },
        { id: "456" },
      ]);
      expect(result.success).toBe(false);
    });

    it("rejects empty token_id", () => {
      const result = PolymarketClobTokenBatchRequestSchema.safeParse([
        { token_id: "" },
      ]);
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobPricesBatchRequestSchema", () => {
    it("accepts valid prices batch", () => {
      const result = PolymarketClobPricesBatchRequestSchema.safeParse([
        { token_id: "123", side: "BUY" },
        { token_id: "456", side: "SELL" },
      ]);
      expect(result.success).toBe(true);
    });

    it("rejects empty array", () => {
      const result = PolymarketClobPricesBatchRequestSchema.safeParse([]);
      expect(result.success).toBe(false);
    });

    it("rejects invalid side", () => {
      const result = PolymarketClobPricesBatchRequestSchema.safeParse([
        { token_id: "123", side: "HOLD" },
      ]);
      expect(result.success).toBe(false);
    });

    it("rejects empty token_id", () => {
      const result = PolymarketClobPricesBatchRequestSchema.safeParse([
        { token_id: "", side: "BUY" },
      ]);
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobPriceHistoryIntervalSchema", () => {
    it.each(["1m", "1h", "6h", "1d", "1w", "max"] as const)(
      "accepts %s",
      (interval) => {
        const result =
          PolymarketClobPriceHistoryIntervalSchema.safeParse(interval);
        expect(result.success).toBe(true);
      }
    );

    it("rejects invalid interval", () => {
      const result = PolymarketClobPriceHistoryIntervalSchema.safeParse("2d");
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobBatchPricesHistoryRequestSchema", () => {
    it("accepts valid request with markets", () => {
      const result = PolymarketClobBatchPricesHistoryRequestSchema.safeParse({
        markets: ["123", "456"],
        interval: "1d",
        startTs: 1700000000,
        endTs: 1700003600,
        fidelity: 5,
      });
      expect(result.success).toBe(true);
    });

    it("accepts minimal request", () => {
      const result = PolymarketClobBatchPricesHistoryRequestSchema.safeParse({
        markets: ["123"],
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty markets array", () => {
      const result = PolymarketClobBatchPricesHistoryRequestSchema.safeParse({
        markets: [],
      });
      expect(result.success).toBe(false);
    });

    it("rejects empty market token", () => {
      const result = PolymarketClobBatchPricesHistoryRequestSchema.safeParse({
        markets: ["123", ""],
      });
      expect(result.success).toBe(false);
    });

    it("rejects invalid interval", () => {
      const result = PolymarketClobBatchPricesHistoryRequestSchema.safeParse({
        markets: ["123"],
        interval: "2d",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("PolymarketClobL1HeadersSchema and balanceAllowance PUT schema", () => {
    it("attaches .schema on post.clob.auth.apiKey and put.clob.balanceAllowance", () => {
      const polymarket = createPolymarket({});
      expect(polymarket.post.clob.auth.apiKey.schema).toBe(
        PolymarketClobL1HeadersSchema
      );
      expect(polymarket.put.clob.balanceAllowance.schema).toBe(
        PolymarketClobBalanceAllowanceQuerySchema
      );
    });

    it("validates PolymarketClobL1HeadersSchema", () => {
      expect(
        PolymarketClobL1HeadersSchema.safeParse({
          address: "0xabc",
          signature: "0xsig",
          timestamp: 1700000000,
          nonce: 0,
        }).success
      ).toBe(true);
      expect(
        PolymarketClobL1HeadersSchema.safeParse({
          address: "0xabc",
          signature: "0xsig",
          timestamp: "1700000000",
        }).success
      ).toBe(true);
      expect(
        PolymarketClobL1HeadersSchema.safeParse({
          address: "",
          signature: "0xsig",
          timestamp: 1700000000,
        }).success
      ).toBe(false);
      expect(
        PolymarketClobL1HeadersSchema.safeParse({
          address: "0xabc",
          timestamp: 1700000000,
        }).success
      ).toBe(false);
    });

    it("validates PolymarketClobBalanceAllowanceQuerySchema", () => {
      expect(
        PolymarketClobBalanceAllowanceQuerySchema.safeParse({
          asset_type: "COLLATERAL",
        }).success
      ).toBe(true);
      expect(
        PolymarketClobBalanceAllowanceQuerySchema.safeParse({
          asset_type: "CONDITIONAL",
          token_id: "123",
          signature_type: 2,
        }).success
      ).toBe(true);
      expect(
        PolymarketClobBalanceAllowanceQuerySchema.safeParse({
          asset_type: "UNKNOWN",
        }).success
      ).toBe(false);
    });
  });
});

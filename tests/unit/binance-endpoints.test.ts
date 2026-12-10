import { describe, expect, it, vi } from "vitest";

import {
  createBinance,
  BinanceError,
  BinanceOptionsSchema,
} from "../../packages/provider/binance/src";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Binance endpoint wiring", () => {
  it("passes optional API key header for future signed endpoints", async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse({}));
    const binance = createBinance({
      apiKey: "binance-test-key",
      fetch: mockFetch,
    });

    await binance.api.v3.ping();

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toEqual({ "X-MBX-APIKEY": "binance-test-key" });
  });

  it("omits API key headers for public derivative host requests", async () => {
    const mockFetch = vi.fn(async () => jsonResponse([]));
    const binance = createBinance({
      apiKey: "binance-test-key",
      fapiBaseURL: "https://fapi.public.local",
      futuresDataBaseURL: "https://futures.public.local",
      dapiBaseURL: "https://dapi.public.local",
      eapiBaseURL: "https://eapi.public.local",
      fetch: mockFetch,
    });

    await binance.fapi.v1.trades({ symbol: "BTCUSDT" });
    await binance.futures.data.openInterestHist({
      symbol: "BTCUSDT",
      period: "5m",
    });
    await binance.dapi.v1.trades({ symbol: "BTCUSD_PERP" });
    await binance.eapi.v1.trades({ symbol: "BTC-260626-140000-C" });

    const calls = mockFetch.mock.calls as unknown as Array<
      [string, RequestInit]
    >;
    expect(calls.map(([url]) => url)).toEqual([
      "https://fapi.public.local/fapi/v1/trades?symbol=BTCUSDT",
      "https://futures.public.local/futures/data/openInterestHist?symbol=BTCUSDT&period=5m",
      "https://dapi.public.local/dapi/v1/trades?symbol=BTCUSD_PERP",
      "https://eapi.public.local/eapi/v1/trades?symbol=BTC-260626-140000-C",
    ]);
    expect(
      calls.every(
        ([, init]) =>
          !("X-MBX-APIKEY" in (init.headers as Record<string, string>))
      )
    ).toBe(true);
  });

  it("serializes Binance array query params as JSON strings", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        timezone: "UTC",
        serverTime: 0,
        rateLimits: [],
        exchangeFilters: [],
        symbols: [],
      })
    );
    const binance = createBinance({ fetch: mockFetch });

    await binance.api.v3.exchangeInfo({
      symbols: ["BTCUSDT", "ETHUSDT"],
      permissions: ["SPOT", "MARGIN"],
    });

    const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
    const params = new URL(url).searchParams;
    expect(params.get("symbols")).toBe(JSON.stringify(["BTCUSDT", "ETHUSDT"]));
    expect(params.get("permissions")).toBe(JSON.stringify(["SPOT", "MARGIN"]));
  });

  it("validates public base URL options", () => {
    expect(
      BinanceOptionsSchema.parse({
        publicBaseURLs: {
          spot: "https://spot.example",
          spotData: "https://spot-data.example",
          fapi: "https://fapi.example",
          dapi: "https://dapi.example",
          eapi: "https://eapi.example",
        },
        spotBaseURL: "https://spot-override.example",
        spotDataBaseURL: "https://spot-data-override.example",
        fapiBaseURL: "https://fapi-override.example",
        dapiBaseURL: "https://dapi-override.example",
        eapiBaseURL: "https://eapi-override.example",
      })
    ).toMatchObject({
      publicBaseURLs: {
        spot: "https://spot.example",
        spotData: "https://spot-data.example",
        fapi: "https://fapi.example",
        dapi: "https://dapi.example",
        eapi: "https://eapi.example",
      },
    });
  });

  it("surfaces Binance error responses", async () => {
    const binance = createBinance({
      fetch: async () =>
        jsonResponse({ code: -1003, msg: "Too many requests" }, 429),
    });

    try {
      await binance.api.v3.ping();
    } catch (error) {
      expect(error).toBeInstanceOf(BinanceError);
      const binanceError = error as BinanceError;
      expect(binanceError.status).toBe(429);
      expect(binanceError.code).toBe("-1003");
      expect(binanceError.message).toBe(
        "Binance API error 429: Too many requests"
      );
      return;
    }

    throw new Error("Expected BinanceError");
  });
});

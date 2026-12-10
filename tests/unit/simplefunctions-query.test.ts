import { describe, expect, it } from "vitest";
import { createSimpleFunctions } from "@apicity/simplefunctions";

const BASE_URL = "https://simplefunctions.example.test";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

function textResponse(body: string): Response {
  return new Response(body, {
    headers: { "content-type": "text/markdown" },
  });
}

function createQueryClient() {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    return jsonResponse({ query: "Fed rate cut", meta: { mode: "full" } });
  };

  return {
    provider: createSimpleFunctions({
      baseURL: BASE_URL,
      fetch: fetchImpl,
    }),
    requests,
  };
}

function createClient(response: Response = jsonResponse({ ok: true })) {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    return response.clone();
  };

  return {
    provider: createSimpleFunctions({
      baseURL: BASE_URL,
      fetch: fetchImpl,
    }),
    requests,
  };
}

function requestSearchParams(
  requests: Array<{ url: string; init?: RequestInit }>,
  path = "/api/public/query"
): URLSearchParams {
  expect(requests).toHaveLength(1);
  const url = new URL(requests[0].url);
  expect(`${url.origin}${url.pathname}`).toBe(`${BASE_URL}${path}`);
  expect(requests[0].init?.method).toBe("GET");
  return url.searchParams;
}

function requestUrl(
  requests: Array<{ url: string; init?: RequestInit }>,
  path: string,
  method = "GET"
): URL {
  expect(requests).toHaveLength(1);
  const url = new URL(requests[0].url);
  expect(`${url.origin}${url.pathname}`).toBe(`${BASE_URL}${path}`);
  expect(requests[0].init?.method).toBe(method);
  return url;
}

describe("simplefunctions Query API provider", () => {
  it("sends bearer auth for authenticated model-tier calls", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const provider = createSimpleFunctions({
      apiKey: "sf_live_test",
      baseURL: BASE_URL,
      fetch: async (url, init) => {
        requests.push({ url: String(url), init });
        return jsonResponse({ query: "Fed rate cut" });
      },
    });

    await provider.api.public.query({
      q: "Fed rate cut",
      model: "medium",
      limit: 3,
    });

    const params = requestSearchParams(requests);
    expect(params.get("model")).toBe("medium");
    expect(params.get("limit")).toBe("3");
    expect(requests[0].init?.headers).toEqual({
      Authorization: "Bearer sf_live_test",
    });
  });

  it("rejects medium or heavy models without an API key", async () => {
    const { provider, requests } = createQueryClient();

    await expect(
      provider.api.public.query({ q: "Fed rate cut", model: "heavy" })
    ).rejects.toMatchObject({
      name: "SimpleFunctionsError",
      status: 401,
    });
    expect(requests).toHaveLength(0);
  });
});

describe("simplefunctions public analytical endpoints", () => {
  it("serializes index, regime, odds, calendar, and liquidity endpoints", async () => {
    const { provider, requests } = createClient();

    await provider.api.public.index.history({ days: 90, theme: "monetary" });
    let url = requestUrl(requests, "/api/public/index/history");
    expect(url.searchParams.get("days")).toBe("90");
    expect(url.searchParams.get("theme")).toBe("monetary");

    requests.length = 0;
    await provider.api.public.regime.scan({ label: "maker", limit: 20 });
    url = requestUrl(requests, "/api/public/regime/scan");
    expect(url.searchParams.get("label")).toBe("maker");
    expect(url.searchParams.get("limit")).toBe("20");

    requests.length = 0;
    await provider.api.public.odds({ category: "economy", band: "moving" });
    url = requestUrl(requests, "/api/public/odds");
    expect(url.searchParams.get("category")).toBe("economy");
    expect(url.searchParams.get("band")).toBe("moving");

    requests.length = 0;
    const textClient = createClient(textResponse("# odds"));
    await textClient.provider.api.public.oddsMd({ limit: 3 });
    url = requestUrl(textClient.requests, "/api/public/odds.md");
    expect(url.searchParams.get("limit")).toBe("3");

    requests.length = 0;
    await provider.api.public.yieldCurves.event({ event: "fomc" });
    requestUrl(requests, "/api/public/yield-curves/fomc");

    requests.length = 0;
    await provider.api.public.contagion({ ticker: "KXFED", window: "6h" });
    url = requestUrl(requests, "/api/public/contagion");
    expect(url.searchParams.get("ticker")).toBe("KXFED");
    expect(url.searchParams.get("window")).toBe("6h");
  });

  it("serializes public content endpoints without auth", async () => {
    const { provider, requests } = createClient();

    await provider.api.changes({ since: "1h", type: "price_move" });
    let url = requestUrl(requests, "/api/changes");
    expect(url.searchParams.get("since")).toBe("1h");
    expect(url.searchParams.get("type")).toBe("price_move");

    requests.length = 0;
    await provider.api.public.context({ compact: true });
    url = requestUrl(requests, "/api/public/context");
    expect(url.searchParams.get("compact")).toBe("true");
    expect(requests[0].init?.headers).toEqual({});

    requests.length = 0;
    await provider.api.public.briefing({
      topic: "macro",
      date: "2026-06-23",
      compact: false,
    });
    url = requestUrl(requests, "/api/public/briefing");
    expect(url.searchParams.get("topic")).toBe("macro");
    expect(url.searchParams.get("date")).toBe("2026-06-23");
    expect(url.searchParams.get("compact")).toBe("false");

    requests.length = 0;
    await provider.api.public.topic({ slug: "fed rates" });
    requestUrl(requests, "/api/public/topic/fed%20rates");

    requests.length = 0;
    await provider.api.public.answer({ slug: "fed/rates" });
    requestUrl(requests, "/api/public/answer/fed%2Frates");

    requests.length = 0;
    await provider.api.public.glossary({
      q: "yield",
      category: "education",
      limit: 5,
      offset: 10,
    });
    url = requestUrl(requests, "/api/public/glossary");
    expect(url.searchParams.get("q")).toBe("yield");
    expect(url.searchParams.get("category")).toBe("education");
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("offset")).toBe("10");

    requests.length = 0;
    await provider.api.public.glossary.entry({ slug: "implied-yield" });
    requestUrl(requests, "/api/public/glossary/implied-yield");

    requests.length = 0;
    await provider.api.public.guide();
    requestUrl(requests, "/api/public/guide");

    requests.length = 0;
    await provider.api.public.highlights({ venue: "kalshi", limit: 4 });
    url = requestUrl(requests, "/api/public/highlights");
    expect(url.searchParams.get("venue")).toBe("kalshi");
    expect(url.searchParams.get("limit")).toBe("4");

    requests.length = 0;
    await provider.api.public.diff({ q: "rates", offset: 2 });
    url = requestUrl(requests, "/api/public/diff");
    expect(url.searchParams.get("q")).toBe("rates");
    expect(url.searchParams.get("offset")).toBe("2");
  });

  it("serializes public catalog, thesis, opinion, and guide endpoints", async () => {
    const { provider, requests } = createClient();

    await provider.api.public.skills({ q: "risk", limit: 3 });
    let url = requestUrl(requests, "/api/public/skills");
    expect(url.searchParams.get("q")).toBe("risk");
    expect(url.searchParams.get("limit")).toBe("3");
    expect(requests[0].init?.headers).toEqual({});

    requests.length = 0;
    await provider.api.public.skill({ slug: "market monitor" });
    requestUrl(requests, "/api/public/skill/market%20monitor");

    requests.length = 0;
    await provider.api.public.ideas({
      category: "macro",
      venue: "kalshi",
      limit: 2,
      offset: 1,
    });
    url = requestUrl(requests, "/api/public/ideas");
    expect(url.searchParams.get("category")).toBe("macro");
    expect(url.searchParams.get("venue")).toBe("kalshi");
    expect(url.searchParams.get("limit")).toBe("2");
    expect(url.searchParams.get("offset")).toBe("1");

    requests.length = 0;
    await provider.api.public.ideas.byId({ id: "idea 42" });
    requestUrl(requests, "/api/public/ideas/idea%2042");

    requests.length = 0;
    await provider.api.public.theses({ q: "inflation", limit: 6 });
    url = requestUrl(requests, "/api/public/theses");
    expect(url.searchParams.get("q")).toBe("inflation");
    expect(url.searchParams.get("limit")).toBe("6");

    requests.length = 0;
    await provider.api.public.thesis({ slug: "inflation thesis" });
    requestUrl(requests, "/api/public/thesis/inflation%20thesis");

    requests.length = 0;
    await provider.api.public.opinions({ category: "macro", limit: 7 });
    url = requestUrl(requests, "/api/public/opinions");
    expect(url.searchParams.get("category")).toBe("macro");
    expect(url.searchParams.get("limit")).toBe("7");

    requests.length = 0;
    await provider.api.public.opinions.entry({ slug: "powell path" });
    requestUrl(requests, "/api/public/opinions/powell%20path");

    requests.length = 0;
    await provider.api.public.technicals({ q: "yield curve", limit: 8 });
    url = requestUrl(requests, "/api/public/technicals");
    expect(url.searchParams.get("q")).toBe("yield curve");
    expect(url.searchParams.get("limit")).toBe("8");

    requests.length = 0;
    await provider.api.public.technicals.entry({ slug: "term premium" });
    requestUrl(requests, "/api/public/technicals/term%20premium");
  });

  it("serializes public discuss as JSON POST without credentials", async () => {
    const { provider, requests } = createClient();

    await provider.api.public.discuss({
      topic: "fed",
      question: "why now?",
      context: { tickers: ["KXFED"] },
    });
    requestUrl(requests, "/api/public/discuss", "POST");
    expect(requests[0].init?.headers).toEqual({
      "Content-Type": "application/json",
    });
    expect(JSON.parse(requests[0].init?.body as string)).toEqual({
      topic: "fed",
      question: "why now?",
      context: { tickers: ["KXFED"] },
    });

    requests.length = 0;
    await provider.post.api.public.discuss({
      topic: "rates",
      question: "what changed?",
    });
    requestUrl(requests, "/api/public/discuss", "POST");
    expect(JSON.parse(requests[0].init?.body as string)).toEqual({
      topic: "rates",
      question: "what changed?",
    });
  });

  it("sends bearer auth for refresh, calibration, and edges", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const provider = createSimpleFunctions({
      apiKey: "sf_live_test",
      baseURL: BASE_URL,
      fetch: async (url, init) => {
        requests.push({ url: String(url), init });
        return jsonResponse({ ok: true });
      },
    });

    await provider.api.public.market({ ticker: "KXFED", refresh: true });
    let url = requestUrl(requests, "/api/public/market/KXFED");
    expect(url.searchParams.get("refresh")).toBe("true");
    expect(requests[0].init?.headers).toEqual({
      Authorization: "Bearer sf_live_test",
    });

    requests.length = 0;
    await provider.api.calibration({ period: "90d", minVolume: 10000 });
    url = requestUrl(requests, "/api/calibration");
    expect(url.searchParams.get("period")).toBe("90d");
    expect(url.searchParams.get("min_volume")).toBe("10000");
    expect(requests[0].init?.headers).toEqual({
      Authorization: "Bearer sf_live_test",
    });

    requests.length = 0;
    await provider.api.edges({ minStrength: 0.6, venue: "polymarket" });
    url = requestUrl(requests, "/api/edges");
    expect(url.searchParams.get("minStrength")).toBe("0.6");
    expect(url.searchParams.get("venue")).toBe("polymarket");
  });
});

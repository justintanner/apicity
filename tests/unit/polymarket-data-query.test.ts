import { describe, expect, it } from "vitest";
import { createPolymarket } from "@apicity/polymarket";

const DATA_BASE_URL = "https://data-api.example.test";
const USER_ADDRESS = "0xf9ac4c4ef54ee6010a28299ec1d616b63bf7806e";
const CONDITION_ID_A =
  "0x384e2707bbb95da4bfa6f330fe7d5ccbec1c0a85e20be900cbf599987588e1a4";
const CONDITION_ID_B =
  "0x95d66c1152bfc3470ba4e08ac77729b244a5b2f12a21efc8dc75c2873d1fb2fb";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

function createDataClient(
  response: Response | (() => Response) = jsonResponse([])
) {
  const requests: string[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    requests.push(String(url));
    expect(init?.method).toBe("GET");
    return typeof response === "function" ? response() : response.clone();
  };

  return {
    provider: createPolymarket({
      dataBaseURL: DATA_BASE_URL,
      fetch: fetchImpl,
    }),
    requests,
  };
}

function requestSearchParams(
  requests: string[],
  index: number,
  path: string
): URLSearchParams {
  const url = new URL(requests[index]);
  expect(`${url.origin}${url.pathname}`).toBe(`${DATA_BASE_URL}${path}`);
  return url.searchParams;
}

describe("polymarket Data API query serialization", () => {
  it("serializes health root and accounting snapshot binary requests", async () => {
    const responses = [
      jsonResponse({ data: "OK" }),
      new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
        headers: { "content-type": "application/zip" },
      }),
    ];
    const { provider, requests } = createDataClient(() => {
      const response = responses.shift();
      if (!response) throw new Error("unexpected request");
      return response;
    });

    await expect(provider.get.data.health()).resolves.toEqual({ data: "OK" });
    const snapshot = await provider.get.data.accounting.snapshot({
      user: USER_ADDRESS,
    });

    expect(new Uint8Array(snapshot)).toEqual(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04])
    );
    expect(requests).toHaveLength(2);
    expect(new URL(requests[0]).pathname).toBe("/");
    const snapshotParams = requestSearchParams(
      requests,
      1,
      "/v1/accounting/snapshot"
    );
    expect(snapshotParams.get("user")).toBe(USER_ADDRESS);
  });

  it("serializes value, traded, open-interest, and live-volume inputs", async () => {
    const { provider, requests } = createDataClient();

    await provider.get.data.value({
      user: USER_ADDRESS,
      market: [CONDITION_ID_A, CONDITION_ID_B],
    });
    await provider.get.data.traded({ user: USER_ADDRESS });
    await provider.get.data.oi();
    await provider.get.data.oi({ market: [CONDITION_ID_A, CONDITION_ID_B] });
    await provider.get.data.liveVolume({ id: 16167 });

    expect(requests).toHaveLength(5);

    const value = requestSearchParams(requests, 0, "/value");
    expect(value.get("user")).toBe(USER_ADDRESS);
    expect(value.get("market")).toBe(`${CONDITION_ID_A},${CONDITION_ID_B}`);

    const traded = requestSearchParams(requests, 1, "/traded");
    expect(traded.get("user")).toBe(USER_ADDRESS);

    expect(new URL(requests[2]).search).toBe("");

    const oi = requestSearchParams(requests, 3, "/oi");
    expect(oi.get("market")).toBe(`${CONDITION_ID_A},${CONDITION_ID_B}`);

    const liveVolume = requestSearchParams(requests, 4, "/live-volume");
    expect(liveVolume.get("id")).toBe("16167");
  });
});

import { describe, expect, it } from "vitest";

import { createOpenF1, OpenF1Error } from "@apicity/openf1";
import type { OpenF1CarData } from "@apicity/openf1";

interface FetchCall {
  url: string;
  init?: RequestInit;
}

const sampleCarData: OpenF1CarData = {
  brake: 0,
  date: "2023-09-15T13:08:19.923000+00:00",
  driver_number: 55,
  drs: 12,
  meeting_key: 1219,
  n_gear: 8,
  rpm: 11141,
  session_key: 9159,
  speed: 315,
  throttle: 99,
};

function inputUrl(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

function createJsonFetch(
  calls: FetchCall[],
  body: unknown = [sampleCarData],
  status = 200
): typeof fetch {
  return async (input, init) => {
    calls.push({ url: inputUrl(input), init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
}

describe("openf1 car data", () => {
  it("returns typed CSV text when csv=true", async () => {
    const calls: FetchCall[] = [];
    const openf1 = createOpenF1({
      fetch: async (input, init) => {
        calls.push({ url: inputUrl(input), init });
        return new Response("driver_number,speed\n55,315\n", {
          headers: { "content-type": "text/csv" },
        });
      },
    });

    const result = await openf1.v1.carData({
      csv: true,
      session_key: 9159,
    });

    expect(result).toBe("driver_number,speed\n55,315\n");
    const url = new URL(calls[0].url);
    expect(url.searchParams.get("csv")).toBe("true");
    expect(url.searchParams.get("session_key")).toBe("9159");
  });

  it("preserves JSON error bodies on non-ok responses", async () => {
    const openf1 = createOpenF1({
      fetch: createJsonFetch([], { detail: "No results found." }, 404),
    });

    await expect(openf1.v1.carData({ session_key: 1 })).rejects.toMatchObject({
      name: "OpenF1Error",
      status: 404,
      body: { detail: "No results found." },
    } satisfies Partial<OpenF1Error>);
  });
});

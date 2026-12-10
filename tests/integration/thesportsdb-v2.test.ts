import { describe, expect, it } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBLeagueScheduleRequestSchema,
  type TheSportsDBEventScheduleList,
} from "@apicity/thesportsdb";

interface CapturedFetchCall {
  url: string;
  init?: RequestInit;
}

function inputUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

function headersRecord(init?: RequestInit): Record<string, string> {
  return (init?.headers ?? {}) as Record<string, string>;
}

function createJsonFetch(
  calls: CapturedFetchCall[],
  body: unknown,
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

describe("thesportsdb V2 premium schedule and livescore provider", () => {
  it("sends X-API-KEY and builds V2 schedule paths", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      apiKey: "premium key",
      v2BaseURL: "https://example.test/v2/",
      fetch: createJsonFetch(calls, {
        schedule: [
          {
            idEvent: "2070217",
            strEvent: "Wolves vs Brentford",
            intHomeScore: null,
            intAwayScore: "1",
            strStatus: null,
          },
        ],
      }),
    });

    const result: TheSportsDBEventScheduleList =
      await provider.v2.schedule.next.league({ idLeague: 4328 });

    expect(result.schedule?.[0]).toEqual(
      expect.objectContaining({
        idEvent: "2070217",
        strEvent: "Wolves vs Brentford",
        intHomeScore: null,
        intAwayScore: "1",
        strStatus: null,
      })
    );
    expect(calls[0].url).toBe(
      "https://example.test/v2/schedule/next/league/4328"
    );
    expect(calls[0].init?.method).toBe("GET");
    expect(headersRecord(calls[0].init)["X-API-KEY"]).toBe("premium key");
    expect(provider.v2.schedule.next.league.schema).toBe(
      TheSportsDBLeagueScheduleRequestSchema
    );
  });
});

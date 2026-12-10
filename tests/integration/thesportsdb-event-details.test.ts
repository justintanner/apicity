import { describe, expect, it } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBEventLookupRequestSchema,
  TheSportsDBEventResponseSchema,
  TheSportsDBEventResultsResponseSchema,
  TheSportsDBEventStatsResponseSchema,
  TheSportsDBLineupResponseSchema,
  TheSportsDBTimelineResponseSchema,
  TheSportsDBTvEventResponseSchema,
  type TheSportsDBEventResponse,
  type TheSportsDBEventResultsResponse,
  type TheSportsDBEventStatsResponse,
  type TheSportsDBLineupResponse,
  type TheSportsDBTimelineResponse,
  type TheSportsDBTvEventResponse,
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

describe("thesportsdb V1 event detail lookup provider", () => {
  it("uses apiKey and baseURL overrides for event lookups", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      apiKey: "premium key",
      baseURL: "https://example.test/root/",
      fetch: createJsonFetch(calls, { lineup: null }),
    });

    const result: TheSportsDBLineupResponse =
      await provider.get.v1.lookupLineup({ idEvent: 1032723 });

    expect(result.lineup).toBeNull();
    expect(calls[0].url).toBe(
      "https://example.test/root/premium%20key/lookuplineup.php?id=1032723"
    );
  });

  it("exports request and response schemas for event wrappers", () => {
    const eventResponse: TheSportsDBEventResponse = {
      events: [{ idEvent: "441613", strEvent: "Liverpool vs Swansea" }],
    };
    const resultsResponse: TheSportsDBEventResultsResponse = {
      results: [{ idEvent: "652890", strEvent: "Anaheim 1" }],
    };
    const lineupResponse: TheSportsDBLineupResponse = {
      lineup: [{ idEvent: "1032723", strPlayer: "Emiliano Martinez" }],
    };
    const timelineResponse: TheSportsDBTimelineResponse = {
      timeline: [{ idEvent: "1032718", strTimeline: "Card" }],
    };
    const statsResponse: TheSportsDBEventStatsResponse = {
      eventstats: [{ idEvent: "1032723", strStat: "Shots on Goal" }],
    };
    const tvResponse: TheSportsDBTvEventResponse = {
      tvevent: [{ idEvent: "584911", strChannel: "BT Sport ESPN HD" }],
    };

    expect(
      TheSportsDBEventLookupRequestSchema.safeParse({ idEvent: "1032723" })
        .success
    ).toBe(true);
    expect(
      TheSportsDBEventLookupRequestSchema.safeParse({ idEvent: "" }).success
    ).toBe(false);
    expect(
      TheSportsDBEventResponseSchema.safeParse(eventResponse).success
    ).toBe(true);
    expect(
      TheSportsDBEventResultsResponseSchema.safeParse(resultsResponse).success
    ).toBe(true);
    expect(
      TheSportsDBLineupResponseSchema.safeParse(lineupResponse).success
    ).toBe(true);
    expect(
      TheSportsDBTimelineResponseSchema.safeParse(timelineResponse).success
    ).toBe(true);
    expect(
      TheSportsDBEventStatsResponseSchema.safeParse(statsResponse).success
    ).toBe(true);
    expect(TheSportsDBTvEventResponseSchema.safeParse(tvResponse).success).toBe(
      true
    );
  });
});

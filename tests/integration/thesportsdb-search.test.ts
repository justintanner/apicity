import { describe, expect, it } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBSearchEventsRequestSchema,
  TheSportsDBSearchFilenameRequestSchema,
  TheSportsDBSearchPlayersRequestSchema,
  TheSportsDBSearchTeamsRequestSchema,
  type TheSportsDBFilenameSearchResponse,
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

describe("thesportsdb V1 search provider", () => {
  it("supports filename search filters and apiKey path overrides", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      apiKey: "paid key",
      baseURL: "https://example.test/api/v1/json/",
      fetch: createJsonFetch(calls, {
        event: [{ idEvent: "480006", strSeason: "2014-2015" }],
      }),
    });

    const result: TheSportsDBFilenameSearchResponse =
      await provider.get.v1.searchFilename({
        filename: "English_Premier_League_2015-04-26_Arsenal_vs_Chelsea",
        season: "2016-2017",
      });

    expect(result.event?.[0]).toEqual(
      expect.objectContaining({ idEvent: "480006" })
    );
    expect(calls[0].url).toBe(
      "https://example.test/api/v1/json/paid%20key/searchfilename.php?e=English_Premier_League_2015-04-26_Arsenal_vs_Chelsea&s=2016-2017"
    );
    expect(provider.get.v1.searchFilename.schema).toBe(
      TheSportsDBSearchFilenameRequestSchema
    );
  });

  it("parses JSON error bodies for search endpoints", async () => {
    const provider = createTheSportsDB({
      fetch: createJsonFetch([], { error: { message: "bad key" } }, 403),
    });

    await expect(
      provider.v1.searchPlayers({ player: "Danny Welbeck" })
    ).rejects.toMatchObject({
      name: "TheSportsDBError",
      status: 403,
      body: { error: { message: "bad key" } },
      message: "TheSportsDB API error 403: bad key",
    });
  });

  it("exports request schemas for the search slice", () => {
    expect(
      TheSportsDBSearchEventsRequestSchema.safeParse({
        event: "Arsenal_vs_Chelsea",
        season: "2016-2017",
        date: "2015-04-26",
        filename: "English_Premier_League_2015-04-26_Arsenal_vs_Chelsea",
      }).success
    ).toBe(true);
    expect(
      TheSportsDBSearchFilenameRequestSchema.safeParse({
        filename: "English_Premier_League_2015-04-26_Arsenal_vs_Chelsea",
      }).success
    ).toBe(true);
    expect(
      TheSportsDBSearchPlayersRequestSchema.safeParse({
        player: "Danny Welbeck",
      }).success
    ).toBe(true);
    expect(
      TheSportsDBSearchTeamsRequestSchema.safeParse({ team: "" }).success
    ).toBe(false);
  });
});

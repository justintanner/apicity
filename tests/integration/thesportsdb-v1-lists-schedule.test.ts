import { describe, expect, it } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBEventsDayRequestSchema,
  TheSportsDBEventsHighlightsRequestSchema,
  TheSportsDBEventsSeasonRequestSchema,
  TheSportsDBEventsTVRequestSchema,
  TheSportsDBLeagueEventsRequestSchema,
  TheSportsDBLookupAllPlayersRequestSchema,
  TheSportsDBSearchAllLeaguesRequestSchema,
  TheSportsDBSearchAllSeasonsRequestSchema,
  TheSportsDBSearchAllTeamsRequestSchema,
  TheSportsDBTeamEventsRequestSchema,
  type TheSportsDBPlayersResponse,
  type TheSportsDBSearchAllLeaguesResponse,
  type TheSportsDBSeasonsResponse,
  type TheSportsDBTeamsResponse,
} from "@apicity/thesportsdb";

interface CapturedFetchCall {
  url: string;
  init?: RequestInit;
}

interface JsonFetchResponse {
  body: unknown;
  status?: number;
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
  responses: JsonFetchResponse[]
): typeof fetch {
  let index = 0;
  return async (input, init) => {
    calls.push({ url: inputUrl(input), init });
    const response = responses[Math.min(index, responses.length - 1)];
    index += 1;
    return new Response(JSON.stringify(response.body), {
      status: response.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
}

describe("thesportsdb V1 list, schedule, and video endpoints", () => {
  it("constructs list endpoint queries and unwraps documented wrappers", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      fetch: createJsonFetch(calls, [
        {
          body: {
            countries: [
              {
                idLeague: "4328",
                strLeague: "English Premier League",
                strSport: "Soccer",
              },
            ],
          },
        },
        {
          body: {
            seasons: [
              {
                strSeason: "2024-2025",
                strBadge: "https://example.test/badge.png",
              },
            ],
          },
        },
        {
          body: {
            teams: [
              {
                idTeam: "133604",
                strTeam: "Arsenal",
                strLeague: "English Premier League",
              },
            ],
          },
        },
        {
          body: {
            player: [
              {
                idPlayer: "34145937",
                idTeam: "133604",
                strPlayer: "Danny Welbeck",
              },
            ],
          },
        },
      ]),
    });

    const leagues: TheSportsDBSearchAllLeaguesResponse =
      await provider.v1.searchAllLeagues({
        country: "England",
        sport: "Soccer",
      });
    const seasons: TheSportsDBSeasonsResponse =
      await provider.v1.searchAllSeasons({
        idLeague: 4328,
        poster: true,
        badge: 0,
      });
    const teams: TheSportsDBTeamsResponse = await provider.v1.searchAllTeams({
      sport: "Soccer",
      country: "Spain",
    });
    const players: TheSportsDBPlayersResponse =
      await provider.v1.lookupAllPlayers({ idTeam: "133604" });

    expect(leagues.countries?.[0].strLeague).toBe("English Premier League");
    expect(seasons.seasons?.[0].strSeason).toBe("2024-2025");
    expect(teams.teams?.[0].strTeam).toBe("Arsenal");
    expect(players.player?.[0].strPlayer).toBe("Danny Welbeck");
    expect(calls.map((call) => call.url)).toEqual([
      "https://www.thesportsdb.com/api/v1/json/123/search_all_leagues.php?c=England&s=Soccer",
      "https://www.thesportsdb.com/api/v1/json/123/search_all_seasons.php?id=4328&poster=1&badge=0",
      "https://www.thesportsdb.com/api/v1/json/123/search_all_teams.php?s=Soccer&c=Spain",
      "https://www.thesportsdb.com/api/v1/json/123/lookup_all_players.php?id=133604",
    ]);
    for (const call of calls) {
      expect(call.init?.method).toBe("GET");
      expect(call.url).not.toContain("undefined");
    }
  });

  it("exports schemas for list, schedule, TV, and highlight filters", () => {
    expect(
      TheSportsDBSearchAllLeaguesRequestSchema.safeParse({
        country: "England",
        sport: "Soccer",
      }).success
    ).toBe(true);
    expect(
      TheSportsDBSearchAllLeaguesRequestSchema.safeParse({
        country: "",
        sport: "Soccer",
      }).success
    ).toBe(false);
    expect(
      TheSportsDBSearchAllSeasonsRequestSchema.safeParse({
        idLeague: 4328,
        poster: true,
        description: 1,
      }).success
    ).toBe(true);
    expect(TheSportsDBSearchAllTeamsRequestSchema.safeParse({}).success).toBe(
      false
    );
    expect(
      TheSportsDBSearchAllTeamsRequestSchema.safeParse({
        sport: "",
      }).success
    ).toBe(false);
    expect(
      TheSportsDBLookupAllPlayersRequestSchema.safeParse({
        idTeam: 133604,
      }).success
    ).toBe(true);
    expect(
      TheSportsDBTeamEventsRequestSchema.safeParse({ idTeam: 133602 }).success
    ).toBe(true);
    expect(
      TheSportsDBLeagueEventsRequestSchema.safeParse({ idLeague: 4328 }).success
    ).toBe(true);
    expect(
      TheSportsDBEventsDayRequestSchema.safeParse({
        date: "2014-10-10",
      }).success
    ).toBe(true);
    expect(
      TheSportsDBEventsSeasonRequestSchema.safeParse({
        idLeague: 4328,
        season: "2014-2015",
      }).success
    ).toBe(true);
    expect(TheSportsDBEventsTVRequestSchema.safeParse({}).success).toBe(false);
    expect(
      TheSportsDBEventsTVRequestSchema.safeParse({
        channel: "",
      }).success
    ).toBe(false);
    expect(
      TheSportsDBEventsHighlightsRequestSchema.safeParse({
        date: "2024-07-07",
      }).success
    ).toBe(true);
  });
});

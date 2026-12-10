import { describe, expect, it } from "vitest";

import { createTheSportsDB } from "@apicity/thesportsdb";
import {
  TheSportsDBLookupPlayerStatsResponseSchema,
  TheSportsDBPlayerResultsResponseSchema,
} from "@apicity/thesportsdb/zod";
import type {
  TheSportsDBLookupPlayerResponse,
  TheSportsDBProvider,
} from "@apicity/thesportsdb";

const samplePlayerResponse: TheSportsDBLookupPlayerResponse = {
  players: [
    {
      idPlayer: "34145937",
      idTeam: "133675",
      idTeam2: null,
      strPlayer: "Mario Balotelli",
      strTeam: "Genoa",
      strTeam2: "",
      strSport: "Soccer",
      dateDied: null,
      strDescriptionEN: "Forward",
      strInstagram: "",
      strThumb: "https://www.thesportsdb.com/images/media/player/thumb.jpg",
      strLocked: "unlocked",
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeProvider(responseBody: unknown = samplePlayerResponse): {
  thesportsdb: TheSportsDBProvider;
  requests: Array<{ url: string; method?: string }>;
} {
  const requests: Array<{ url: string; method?: string }> = [];
  const thesportsdb = createTheSportsDB({
    apiKey: "premium/key",
    baseURL: "https://sports.example/api/v1/json/",
    fetch: async (input, init) => {
      requests.push({
        url: String(input),
        method: init?.method,
      });
      return jsonResponse(responseBody);
    },
  });
  return { thesportsdb, requests };
}

describe("thesportsdb player lookup endpoints", () => {
  it("builds player-centric lookup URLs with the configured API key", async () => {
    const { thesportsdb, requests } = makeProvider();

    await thesportsdb.v1.lookupplayer({ idPlayer: 34145937 });
    await thesportsdb.v1.lookuphonours({ idPlayer: 34147178 });
    await thesportsdb.v1.lookupformerteams({ idPlayer: 34147178 });
    await thesportsdb.v1.lookupmilestones({ idPlayer: 34146304 });
    await thesportsdb.v1.lookupcontracts({ idPlayer: 34146304 });
    await thesportsdb.v1.playerresults({ idPlayer: 34160573 });
    await thesportsdb.v1.lookupplayerstats({ idPlayer: 34146304 });

    expect(requests).toEqual([
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookupplayer.php?id=34145937",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookuphonours.php?id=34147178",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookupformerteams.php?id=34147178",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookupmilestones.php?id=34146304",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookupcontracts.php?id=34146304",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "playerresults.php?id=34160573",
        method: "GET",
      },
      {
        url:
          "https://sports.example/api/v1/json/premium%2Fkey/" +
          "lookupplayerstats.php?id=34146304",
        method: "GET",
      },
    ]);
  });

  it("accepts documented guide-only result and stat wrappers", () => {
    const playerResults = {
      results: [
        {
          idResult: "21890",
          idPlayer: "34160573",
          strResult: null,
          intPosition: "4",
          intPoints: "0",
          strDetail: "+ 3.631",
        },
      ],
    };
    const playerStats = {
      playerstats: [
        {
          id: "5321",
          idPlayer: "34146304",
          strStatistic: "Appearances",
          strValue: "6",
          strSeason: "2004",
        },
      ],
    };

    expect(
      TheSportsDBPlayerResultsResponseSchema.safeParse(playerResults).success
    ).toBe(true);
    expect(
      TheSportsDBLookupPlayerStatsResponseSchema.safeParse(playerStats).success
    ).toBe(true);
  });
});

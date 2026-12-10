import { describe, expect, it, vi } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBError,
  TheSportsDBEquipmentLookupRequestSchema,
  TheSportsDBLeagueLookupRequestSchema,
  TheSportsDBTableLookupRequestSchema,
  type TheSportsDBProvider,
} from "../../packages/provider/thesportsdb/src";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface V2LookupCase {
  name: string;
  run: (provider: TheSportsDBProvider) => Promise<unknown>;
  expectedUrl: string;
}

function requestHeaders(init: RequestInit | undefined): Record<string, string> {
  return init?.headers as Record<string, string>;
}

describe("thesportsdb provider", () => {
  it("validates integer and string IDs", () => {
    expect(
      TheSportsDBLeagueLookupRequestSchema.safeParse({ idLeague: 4328 }).success
    ).toBe(true);
    expect(
      TheSportsDBEquipmentLookupRequestSchema.safeParse({ idTeam: "133597" })
        .success
    ).toBe(true);
    expect(
      TheSportsDBTableLookupRequestSchema.safeParse({
        idLeague: "4328",
        season: "",
      }).success
    ).toBe(false);
    expect(
      TheSportsDBLeagueLookupRequestSchema.safeParse({ idLeague: "" }).success
    ).toBe(false);
  });

  it("uses apiKey overrides in the V1 path segment", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({
        teams: [
          {
            idTeam: "133604",
            strTeam: "Arsenal",
            idLeague: "4328",
            strLeague: "English Premier League",
            strSport: "Soccer",
            strCountry: "England",
          },
        ],
      })
    );
    const thesportsdb = createTheSportsDB({
      apiKey: "premium-key",
      fetch,
    });

    const result = await thesportsdb.v1.lookup.team({ idTeam: "133604" });

    expect(result.teams?.[0]?.strTeam).toBe("Arsenal");
    expect(String(fetch.mock.calls[0][0])).toBe(
      "https://www.thesportsdb.com/api/v1/json/premium-key/lookupteam.php?id=133604"
    );
  });

  it("throws TheSportsDBError for JSON and non-JSON HTTP errors", async () => {
    const jsonErrorProvider = createTheSportsDB({
      fetch: async () => jsonResponse({ message: "Rate limited" }, 429),
    });
    await expect(
      jsonErrorProvider.v1.lookup.league({ idLeague: 4328 })
    ).rejects.toMatchObject({
      name: "TheSportsDBError",
      status: 429,
      body: { message: "Rate limited" },
    });

    const textErrorProvider = createTheSportsDB({
      fetch: async () => new Response("upstream unavailable", { status: 503 }),
    });
    await expect(
      textErrorProvider.v1.lookup.team({ idTeam: 133604 })
    ).rejects.toBeInstanceOf(TheSportsDBError);
  });

  it("constructs every V2 lookup path and sends X-API-KEY", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ lookup: [] })
    );
    const thesportsdb = createTheSportsDB({
      apiKey: "premium-key",
      fetch,
    });
    const cases: V2LookupCase[] = [
      {
        name: "league",
        run: (provider) => provider.v2.lookup.league({ idLeague: 4328 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/league/4328",
      },
      {
        name: "team",
        run: (provider) => provider.v2.lookup.team({ idTeam: 133597 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/team/133597",
      },
      {
        name: "team equipment",
        run: (provider) => provider.v2.lookup.teamEquipment({ idTeam: 133597 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/team_equipment/133597",
      },
      {
        name: "player",
        run: (provider) => provider.v2.lookup.player({ idPlayer: 34172575 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player/34172575",
      },
      {
        name: "player contracts",
        run: (provider) =>
          provider.v2.lookup.playerContracts({ idPlayer: 34146304 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_contracts/34146304",
      },
      {
        name: "player results",
        run: (provider) =>
          provider.v2.lookup.playerResults({ idPlayer: 34160573 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_results/34160573",
      },
      {
        name: "player honours",
        run: (provider) =>
          provider.v2.lookup.playerHonours({ idPlayer: 34146304 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_honours/34146304",
      },
      {
        name: "player milestones",
        run: (provider) =>
          provider.v2.lookup.playerMilestones({ idPlayer: 34146304 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_milestones/34146304",
      },
      {
        name: "player teams",
        run: (provider) =>
          provider.v2.lookup.playerTeams({ idPlayer: 34146304 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_teams/34146304",
      },
      {
        name: "player stats",
        run: (provider) =>
          provider.v2.lookup.playerStats({ idPlayer: 34146304 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/player_stats/34146304",
      },
      {
        name: "event",
        run: (provider) => provider.v2.lookup.event({ idEvent: 441613 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event/441613",
      },
      {
        name: "event lineup",
        run: (provider) => provider.v2.lookup.eventLineup({ idEvent: 1937584 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_lineup/1937584",
      },
      {
        name: "event results",
        run: (provider) => provider.v2.lookup.eventResults({ idEvent: 652890 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_results/652890",
      },
      {
        name: "event stats",
        run: (provider) => provider.v2.lookup.eventStats({ idEvent: 1937584 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_stats/1937584",
      },
      {
        name: "event timeline",
        run: (provider) =>
          provider.v2.lookup.eventTimeline({ idEvent: 1937584 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_timeline/1937584",
      },
      {
        name: "event tv",
        run: (provider) => provider.v2.lookup.eventTv({ idEvent: 584911 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_tv/584911",
      },
      {
        name: "event highlights",
        run: (provider) =>
          provider.v2.lookup.eventHighlights({ idEvent: 2044892 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/event_highlights/2044892",
      },
      {
        name: "venue",
        run: (provider) => provider.v2.lookup.venue({ idVenue: 15910 }),
        expectedUrl:
          "https://www.thesportsdb.com/api/v2/json/lookup/venue/15910",
      },
    ];

    for (const [index, c] of cases.entries()) {
      await c.run(thesportsdb);
      expect(String(fetch.mock.calls[index][0]), c.name).toBe(c.expectedUrl);
      expect(requestHeaders(fetch.mock.calls[index][1])["X-API-KEY"]).toBe(
        "premium-key"
      );
      expect(fetch.mock.calls[index][1]?.method).toBe("GET");
    }
  });

  it("throws a local TheSportsDBError when V2 apiKey is missing", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      jsonResponse({ message: "premium key required" }, 403)
    );
    const thesportsdb = createTheSportsDB({ fetch });

    await expect(
      thesportsdb.v2.lookup.league({ idLeague: 4328 })
    ).rejects.toMatchObject({
      name: "TheSportsDBError",
      status: 401,
      body: {
        error: "TheSportsDB V2 requires apiKey for X-API-KEY authentication",
      },
      message:
        "TheSportsDB API error 401: TheSportsDB V2 requires apiKey for X-API-KEY authentication",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

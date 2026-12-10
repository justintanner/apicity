import { describe, expect, it } from "vitest";

import {
  createTheSportsDB,
  TheSportsDBError,
  TheSportsDBSearchTeamRequestSchema,
  TheSportsDBOptionsSchema,
  type TheSportsDBCountriesResponse,
  type TheSportsDBTeamSearchResponse,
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

describe("thesportsdb V1 catalog provider", () => {
  it("uses apiKey and baseURL overrides for V1 catalog calls", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      apiKey: "premium key",
      baseURL: "https://example.test/root/",
      fetch: createJsonFetch(calls, {
        countries: [{ name_en: "England" }],
      }),
    });

    const result: TheSportsDBCountriesResponse =
      await provider.v1.allCountries();

    expect(result.countries?.[0]).toEqual({ name_en: "England" });
    expect(calls[0].url).toBe(
      "https://example.test/root/premium%20key/all_countries.php"
    );
  });

  it("wraps timeout aborts in TheSportsDBError", async () => {
    const hangingFetch: typeof fetch = (_input, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new Error("aborted")),
          { once: true }
        );
      });
    };
    const provider = createTheSportsDB({
      fetch: hangingFetch,
      timeout: 1,
    });

    await expect(provider.v1.allLeagues()).rejects.toBeInstanceOf(
      TheSportsDBError
    );
  });

  it("exports provider option schema metadata", () => {
    expect(
      TheSportsDBOptionsSchema.safeParse({
        apiKey: "123",
        baseURL: "https://www.thesportsdb.com/api/v1/json",
        v2BaseURL: "https://www.thesportsdb.com/api/v2/json",
        timeout: 1000,
        fetch,
      }).success
    ).toBe(true);
  });
});

describe("thesportsdb V2 premium provider", () => {
  it("requires an apiKey before V2 fetches", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      fetch: createJsonFetch(calls, { search: [] }),
    });

    await expect(
      provider.v2.search.league({ leagueName: "English Premier League" })
    ).rejects.toMatchObject({
      name: "TheSportsDBError",
      status: 401,
      body: {
        error: "TheSportsDB V2 requires apiKey for X-API-KEY authentication",
      },
    });
    expect(calls).toHaveLength(0);
  });

  it("sends X-API-KEY and encodes V2 search path params", async () => {
    const calls: CapturedFetchCall[] = [];
    const provider = createTheSportsDB({
      apiKey: "premium key",
      v2BaseURL: "https://example.test/api/v2/json/",
      fetch: createJsonFetch(calls, {
        search: [
          {
            idTeam: "133612",
            strTeam: "Manchester United",
            strSport: "Soccer",
          },
        ],
      }),
    });

    const result: TheSportsDBTeamSearchResponse = await provider.v2.search.team(
      { teamName: "Manchester United" }
    );
    const headers = calls[0].init?.headers as Record<string, string>;

    expect(result.search?.[0]).toEqual(
      expect.objectContaining({
        idTeam: "133612",
        strTeam: "Manchester United",
      })
    );
    expect(calls[0].url).toBe(
      "https://example.test/api/v2/json/search/team/Manchester%20United"
    );
    expect(headers["X-API-KEY"]).toBe("premium key");
    expect(
      TheSportsDBSearchTeamRequestSchema.safeParse({
        teamName: "manchester_united",
      }).success
    ).toBe(true);
  });
});

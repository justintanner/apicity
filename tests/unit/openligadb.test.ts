import { describe, expect, it } from "vitest";

import { createOpenLigaDB, OpenLigaDBError } from "@apicity/openligadb";
import {
  OpenLigaDBCurrentGroupRequestSchema,
  OpenLigaDBLastChangeDateRequestSchema,
  OpenLigaDBLeagueSeasonRequestSchema,
  OpenLigaDBResultInfosRequestSchema,
  OpenLigaDBSeasonRequestSchema,
} from "@apicity/openligadb/zod";

describe("OpenLigaDB provider", () => {
  it("preserves text error bodies", async () => {
    const provider = createOpenLigaDB({
      fetch: async () => new Response("not found", { status: 404 }),
    });

    await expect(provider.getresultinfos({ leagueId: 999 })).rejects.toThrow(
      OpenLigaDBError
    );
    await expect(
      provider.getresultinfos({ leagueId: 999 })
    ).rejects.toMatchObject({
      status: 404,
      body: "not found",
    });
  });
});

describe("OpenLigaDB request schemas", () => {
  it("validates integer path params", () => {
    expect(
      OpenLigaDBSeasonRequestSchema.safeParse({ season: 2024 }).success
    ).toBe(true);
    expect(
      OpenLigaDBSeasonRequestSchema.safeParse({ season: 2024.5 }).success
    ).toBe(false);
    expect(
      OpenLigaDBResultInfosRequestSchema.safeParse({ leagueId: "4500" }).success
    ).toBe(false);
  });

  it("validates non-empty shortcut path params", () => {
    expect(
      OpenLigaDBLeagueSeasonRequestSchema.safeParse({
        leagueShortcut: "bl1",
        leagueSeason: 2024,
      }).success
    ).toBe(true);
    expect(
      OpenLigaDBLeagueSeasonRequestSchema.safeParse({
        leagueShortcut: "",
        leagueSeason: 2024,
      }).success
    ).toBe(false);
    expect(
      OpenLigaDBCurrentGroupRequestSchema.safeParse({
        leagueShortcut: "",
      }).success
    ).toBe(false);
  });

  it("validates last change date path params", () => {
    expect(
      OpenLigaDBLastChangeDateRequestSchema.safeParse({
        leagueShortcut: "bl1",
        leagueSeason: 2024,
        groupOrderId: 1,
      }).success
    ).toBe(true);
    expect(
      OpenLigaDBLastChangeDateRequestSchema.safeParse({
        leagueShortcut: "bl1",
        leagueSeason: 2024,
        groupOrderId: 1.5,
      }).success
    ).toBe(false);
  });
});

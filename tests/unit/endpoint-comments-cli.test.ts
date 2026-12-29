import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  findInternalOverloadPlaceholders,
  findMethodMismatch,
  parseMethodCommentLine,
  validateCatalogTsv,
} from "../../scripts/check-endpoint-comments.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

function runEndpointComments(args: string[]) {
  return spawnSync(
    process.execPath,
    ["scripts/check-endpoint-comments.mjs", ...args],
    {
      cwd: repoRoot,
      encoding: "utf8",
    }
  );
}

describe("parseMethodCommentLine", () => {
  it("parses WS comments with wss:// URLs and HTTP comments with http(s):// URLs", () => {
    expect(parseMethodCommentLine("// WS wss://host/a/b")).toEqual({
      method: "WS",
      url: "wss://host/a/b",
    });
    expect(parseMethodCommentLine("  // WS wss://host/a/b  ")).toEqual({
      method: "WS",
      url: "wss://host/a/b",
    });
    expect(parseMethodCommentLine("// POST https://host/a")).toEqual({
      method: "POST",
      url: "https://host/a",
    });
    expect(parseMethodCommentLine("// GET http://host/a")).toEqual({
      method: "GET",
      url: "http://host/a",
    });
  });

  it("rejects mismatched schemes for WS and HTTP methods", () => {
    expect(parseMethodCommentLine("// WS https://host/a")).toBeNull();
    expect(parseMethodCommentLine("// WS http://host/a")).toBeNull();
    expect(parseMethodCommentLine("// WS ws://host/a")).toBeNull();
    expect(parseMethodCommentLine("// POST wss://host/a")).toBeNull();
    expect(parseMethodCommentLine("// GET wss://host/a")).toBeNull();
  });

  it("flags internal overload placeholder names in comment URLs", () => {
    expect(
      findInternalOverloadPlaceholders(
        "https://api.openai.com/v1/batches/{idOrOpts}"
      )
    ).toEqual(["idOrOpts"]);
    expect(
      findInternalOverloadPlaceholders(
        "https://management-api.x.ai/v1/collections/{collectionId}/documents/{paramsOrFileId}"
      )
    ).toEqual(["paramsOrFileId"]);
    expect(
      findInternalOverloadPlaceholders(
        "https://api.openai.com/v1/chat/completions"
      )
    ).toEqual([]);
    expect(
      findInternalOverloadPlaceholders("https://api.openai.com/v1/batches/{id}")
    ).toEqual([]);
  });
});

describe("findMethodMismatch", () => {
  const payloads = {
    provider: "fal",
    fullDotPath: "get.v1.models.requests.payloads",
    method: "GET",
  };

  it("reports a call filed under GET that sends DELETE", () => {
    expect(findMethodMismatch({ ...payloads, bodyMethod: "DELETE" })).toBe(
      "filed under GET as get.v1.models.requests.payloads but sends DELETE"
    );
  });

  it("accepts a call that sends what it is filed under, or cannot be read", () => {
    expect(findMethodMismatch({ ...payloads, bodyMethod: "GET" })).toBeNull();
    expect(findMethodMismatch({ ...payloads, bodyMethod: null })).toBeNull();
  });

  it("accepts only the listed differences", () => {
    const apiKeys = {
      provider: "fireworks",
      fullDotPath: "inference.v1.accounts.apiKeys.delete",
      method: "DELETE",
      bodyMethod: "POST",
    };
    expect(findMethodMismatch(apiKeys)).toBeNull();
    expect(findMethodMismatch({ ...apiKeys, provider: "openai" })).toBe(
      "filed under DELETE as inference.v1.accounts.apiKeys.delete but sends POST"
    );
  });
});

describe("validateCatalogTsv", () => {
  const header = "provider\tdotPath\tmethod\tfullUrl\tdocsUrl";

  it("accepts valid HTTP and WS catalog rows", () => {
    const tsv = [
      header,
      "youtube\tvideoMetadata\tGET\thttps://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={videoId}&format=json\thttps://developers.google.com/youtube/player_parameters",
      "xai\tv1.realtime\tWS\twss://api.x.ai/v1/realtime\thttps://docs.x.ai/realtime",
    ].join("\n");

    expect(validateCatalogTsv(tsv)).toEqual([]);
  });

  it("fails when any row has ? as its method or URL", () => {
    const tsv = [
      header,
      "youtube\tvideoMetadata\t?\t?\thttps://developers.google.com/youtube/player_parameters",
      "openai\tv1.models\tGET\t?\thttps://platform.openai.com/docs",
      "xai\tv1.chat\t?\thttps://api.x.ai/v1/chat\thttps://docs.x.ai/chat",
    ].join("\n");

    const errors = validateCatalogTsv(tsv);
    expect(errors).toHaveLength(4);
    expect(errors[0]).toContain("youtube.videoMetadata");
    expect(errors[0]).toContain('got: "?"');
    expect(errors[1]).toContain("youtube.videoMetadata");
    expect(errors[1]).toContain('got: "?"');
    expect(errors[2]).toContain("openai.v1.models");
    expect(errors[3]).toContain("xai.v1.chat");
  });

  it("scopes validation when providers are specified and rejects WS scheme mismatches", () => {
    const tsv = [
      header,
      "youtube\tvideoMetadata\t?\t?\thttps://developers.google.com/youtube/player_parameters",
      "xai\tv1.realtime\tWS\thttps://api.x.ai/v1/realtime\thttps://docs.x.ai/realtime",
    ].join("\n");

    expect(validateCatalogTsv(tsv, ["youtube"])).toHaveLength(2);
    expect(validateCatalogTsv(tsv, ["xai"])).toHaveLength(1);
    expect(validateCatalogTsv(tsv, ["openai"])).toEqual([]);
  });
});

describe("check-endpoint-comments CLI", () => {
  it("accepts TSV-only providers", () => {
    const result = runEndpointComments(["--provider", "b2"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Checked 0 endpoints for b2");
    expect(result.stdout).toContain("all have valid URL comments.");
  });

  it("still rejects unknown providers", () => {
    const result = runEndpointComments(["--provider", "not-a-provider"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Unknown provider(s): not-a-provider.");
    expect(result.stderr).toContain("Known providers:");
  });
});

import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  findInternalOverloadPlaceholders,
  parseMethodCommentLine,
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

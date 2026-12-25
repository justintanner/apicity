import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import {
  CALL_SHAPES,
  callShapeKey,
  type CallShape,
} from "../../packages/cli/src/call-shapes";
import {
  INJECTED_PLACEHOLDERS,
  OVERRIDES,
  classifyAll,
  classifyPlaceholders,
  isInternalOverloadName,
  plainOverloadParamName,
  urlPlaceholders,
} from "../../scripts/lib/call-shapes.mjs";

// The generated binding table is what stops the CLI guessing a placeholder's
// binding from the URL — a guess that is wrong for more than half of the rows
// that carry one. These tests pin the rules, then pin the committed file
// against a fresh generation so an endpoint change cannot drift past review.

const execFileAsync = promisify(execFile);

interface TsvRow {
  provider: string;
  dotPath: string;
  method: string;
  fullUrl: string;
}

function tsvRows(): TsvRow[] {
  return readFileSync("scripts/endpoint-docs.tsv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => {
      const [provider, dotPath, method, fullUrl] = line.split("\t");
      return { provider, dotPath, method, fullUrl };
    });
}

function shapeFor(
  provider: string,
  method: string,
  dotPath: string
): CallShape {
  const shape = CALL_SHAPES[callShapeKey(provider, method, dotPath)];
  expect(shape, `${provider} ${method} ${dotPath}`).toBeDefined();
  return shape;
}

describe("call-shape rules", () => {
  it("treats a factory-substituted credential as injected, never as input", () => {
    const telegram = shapeFor("telegram", "POST", "sendMessage");

    expect(telegram.injected).toEqual(["token"]);
    expect(telegram.positional).toEqual([]);
    expect(telegram.fields).toEqual([]);
  });

  it("splits thesportsdb's URL into the injected key and the request field", () => {
    const lookup = shapeFor("thesportsdb", "GET", "v1.lookupplayer");

    expect(lookup.injected).toEqual(["apiKey"]);
    expect(lookup.fields).toEqual([
      { placeholder: "idPlayer", property: "idPlayer" },
    ]);
    expect(lookup.positional).toEqual([]);
  });

  it("holds no spurious entry for a row without a placeholder or optional overload", () => {
    const keyed = new Set(Object.keys(CALL_SHAPES));
    const empty = Object.values(CALL_SHAPES)
      .filter(
        (shape) =>
          shape.positional.length === 0 &&
          shape.fields.length === 0 &&
          shape.injected.length === 0 &&
          shape.derived.length === 0
      )
      .map((shape) =>
        callShapeKey(shape.provider, shape.method, shape.dotPath)
      );
    expect(empty).toEqual([]);

    const spurious = tsvRows()
      .filter((row) => urlPlaceholders(row.fullUrl).length === 0)
      .map((row) => callShapeKey(row.provider, row.method, row.dotPath))
      .filter((key) => {
        if (!keyed.has(key)) return false;
        const shape = CALL_SHAPES[key];
        const isOptionalOverload =
          shape.positional.length > 0 &&
          shape.positional.every((p) => p.optional) &&
          shape.fields.length === 0 &&
          shape.injected.length === 0 &&
          shape.derived.length === 0;
        return !isOptionalOverload;
      });

    expect(spurious).toEqual([]);
  });

  it("exposes no internal overload names in any TSV URL or call-shape param", () => {
    const badTsv = tsvRows()
      .filter((row) =>
        urlPlaceholders(row.fullUrl).some(isInternalOverloadName)
      )
      .map((row) => `${row.provider} ${row.method} ${row.dotPath}`);
    expect(badTsv).toEqual([]);

    const badShapes = Object.values(CALL_SHAPES)
      .filter(
        (shape) =>
          shape.positional.some(
            (p) =>
              isInternalOverloadName(p.placeholder) ||
              isInternalOverloadName(p.param)
          ) ||
          shape.fields.some(
            (f) =>
              isInternalOverloadName(f.placeholder) ||
              isInternalOverloadName(f.property)
          )
      )
      .map((shape) => `${shape.provider} ${shape.method} ${shape.dotPath}`);
    expect(badShapes).toEqual([]);
  });

  it("normalizes internal overload parameter names and rejects ambiguous ones", () => {
    expect(plainOverloadParamName("idOrOpts")).toBe("id");
    expect(plainOverloadParamName("reqOrId")).toBe("id");
    expect(plainOverloadParamName("modelIdOrSignal")).toBe("modelId");
    expect(plainOverloadParamName("paramsOrConditionIdOrSignal")).toBe(
      "conditionId"
    );
    expect(plainOverloadParamName("paramsOrIdOrSignal")).toBe("id");
    expect(plainOverloadParamName("paramsOrFileId")).toBe("fileId");
    expect(plainOverloadParamName("paramsOrFileIdOrSignal")).toBe("fileId");
    expect(plainOverloadParamName("paramsOrVoiceIdOrSignal")).toBe("voiceId");
    expect(plainOverloadParamName("id")).toBe("id");
    expect(plainOverloadParamName("fooOrBar")).toBeNull();
    expect(plainOverloadParamName("optsOrSignal")).toBeNull();
  });

  it("refuses a TSV URL or overload parameter with an unnormalized internal name", () => {
    const badUrl = classifyAll(
      [
        {
          provider: "example",
          method: "GET",
          dotPath: "v1.things",
          fullUrl: "https://example.test/v1/things/{idOrOpts}",
        },
      ],
      () => ({
        params: [{ name: "idOrOpts", optional: true, isRequestObject: false }],
      })
    );
    expect(badUrl.unresolved).toEqual([
      {
        key: "example\tGET\tv1.things",
        reason: "internal-overload-placeholder",
        placeholders: ["idOrOpts"],
      },
    ]);

    const ambiguousOverload = classifyPlaceholders({
      provider: "example",
      method: "GET",
      dotPath: "v1.things",
      fullUrl: "https://example.test/v1/things",
      params: [{ name: "fooOrBar", optional: true, isRequestObject: false }],
      stringOverload: { param: "fooOrBar", path: "/v1/things/{fooOrBar}" },
    });
    expect(ambiguousOverload.unresolved).toEqual(["fooOrBar"]);
  });

  it("documents why on every override", () => {
    const undocumented = Object.entries(
      OVERRIDES as Record<string, { why?: string }>
    )
      .filter(([, entry]) => !entry.why || entry.why.length === 0)
      .map(([key]) => key);

    expect(undocumented).toEqual([]);
  });

  it("leaves a placeholder it cannot bind unresolved rather than guessing", () => {
    const result = classifyPlaceholders({
      provider: "example",
      method: "GET",
      dotPath: "v1.thing",
      fullUrl: "https://example.test/v1/thing/{somethingElse}",
      params: [
        {
          name: "req",
          optional: false,
          isRequestObject: true,
          properties: ["id"],
        },
      ],
    });

    expect(result.unresolved).toEqual(["somethingElse"]);
    expect(result.positional).toEqual([]);
    expect(result.fields).toEqual([]);
  });

  it("names the two providers whose credential appears in a URL", () => {
    expect(Object.keys(INJECTED_PLACEHOLDERS).sort()).toEqual([
      "telegram",
      "thesportsdb",
    ]);
  });
});

describe("generated call-shape table", () => {
  it("matches a fresh generation from the current endpoint sources", async () => {
    const { stdout } = await execFileAsync("node", [
      "scripts/gen-call-shapes.mjs",
      "--check",
    ]);

    expect(stdout).toContain("up to date");
  }, 120_000);
});

import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import {
  CALL_SHAPES,
  callShapeKey,
  type CallShape,
} from "../../packages/cli/src/call-shapes";
import { isPaidEndpoint } from "../../packages/provider/cost/src/paid-endpoints";
import {
  INJECTED_PLACEHOLDERS,
  OVERRIDES,
  UNWALKED_ROWS,
  classifyAll,
  classifyParameters,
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

  it("holds an entry only for a row with something to bind or to refuse", () => {
    const keyed = new Set(Object.keys(CALL_SHAPES));
    const empty = Object.values(CALL_SHAPES)
      .filter(
        (shape) =>
          shape.positional.length === 0 &&
          shape.fields.length === 0 &&
          shape.injected.length === 0 &&
          shape.derived.length === 0 &&
          !shape.arguments?.length &&
          shape.body !== "none"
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
        return (
          !isOptionalOverload &&
          !shape.arguments?.length &&
          shape.body !== "none"
        );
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

// ac-za4kjn: a function may not take an input the catalog hides. Every
// parameter that no URL placeholder binds is the one request object, a
// declared argument, or an optional parameter a ruling marks unexposed; the
// generator refuses anything else, and `gen:call-shapes:check` fails with it.
describe("parameter rules", () => {
  const param = (
    name: string,
    kind: string,
    position: number,
    extra: Record<string, unknown> = {}
  ) => ({ name, kind, position, optional: false, ...extra });

  it("types a string, a string list and a Blob without a ruling", () => {
    const result = classifyParameters({
      params: [
        param("mediaId", "primitive", 0, { primitive: "string" }),
        param("fileIds", "string[]", 1),
        param("file", "binary", 2, { optional: true }),
      ],
    });

    expect(result.unresolved).toEqual([]);
    expect(result.body).toBe("none");
    expect(result.arguments).toEqual([
      {
        param: "mediaId",
        alias: "media_id",
        index: 0,
        optional: false,
        type: "string",
      },
      {
        param: "fileIds",
        alias: "file_ids",
        index: 1,
        optional: false,
        type: "string[]",
      },
      { param: "file", index: 2, optional: true, type: "file" },
    ]);
  });

  it("leaves a parameter it cannot type unresolved rather than guessing", () => {
    const result = classifyParameters({
      params: [param("files", "other", 0)],
    });

    expect(result.unresolved).toEqual([
      { param: "files", reason: "unclassified-parameter" },
    ]);
    expect(result.arguments).toEqual([]);
  });

  it("checks a URL without placeholders and reports the hidden parameter", () => {
    const row = {
      provider: "example",
      method: "GET",
      dotPath: "v1.status",
      fullUrl: "https://example.test/v1/status{query}",
    };
    const result = classifyAll([row], () => ({
      params: [param("ids", "other", 0)],
    }));
    expect(result.unresolved).toEqual([
      {
        key: "example\tGET\tv1.status",
        reason: "unclassified-parameter",
        params: ["ids"],
        placeholders: [],
      },
    ]);
  });

  it("refuses a real input after the signal", () => {
    const result = classifyParameters({
      params: [param("ids", "string[]", 0, { afterSignal: true })],
    });
    expect(result.unresolved).toEqual([
      { param: "ids", reason: "declared-after-signal" },
    ]);
  });

  it("invalidates a missing-leaf exception when its function becomes readable", () => {
    const row = {
      provider: "example",
      method: "GET",
      dotPath: "v1.status",
      fullUrl: "https://example.test/v1/status",
    };
    const key = callShapeKey(row.provider, row.method, row.dotPath);
    const baseline = { [key]: "synthetic missing function" };
    expect(classifyAll([row], () => null, baseline).unresolved).toEqual([]);
    expect(
      classifyAll([row], () => ({ params: [] }), baseline).unresolved
    ).toEqual([{ key, reason: "stale-unwalked-row", placeholders: [] }]);
  });

  it("refuses a second request object, and a required one ruled unexposed", () => {
    const params = [param("req", "request", 0), param("options", "named", 1)];

    expect(classifyParameters({ params }).unresolved).toEqual([
      { param: "options", reason: "second-request-object" },
    ]);
    expect(
      classifyParameters({
        params,
        override: { parameters: { options: { kind: "unexposed" } } },
      }).unresolved
    ).toEqual([{ param: "options", reason: "unexposed-required" }]);
    expect(
      classifyParameters({
        params: [params[0], { ...params[1], optional: true }],
        override: { parameters: { options: { kind: "unexposed" } } },
      }).unresolved
    ).toEqual([]);
  });

  it("refuses an argument beside a request object", () => {
    const result = classifyParameters({
      params: [
        param("mediaId", "primitive", 0, { primitive: "string" }),
        param("req", "request", 1),
      ],
    });

    expect(result.unresolved).toEqual([
      { param: "mediaId", reason: "argument-with-request-object" },
    ]);
  });

  it("refuses a ruling for a parameter the function no longer has", () => {
    const result = classifyParameters({
      params: [param("req", "request", 0)],
      override: { parameters: { options: { kind: "unexposed" } } },
    });

    expect(result.unresolved).toEqual([
      { param: "options", reason: "stale-ruling" },
    ]);
  });

  it("marks no request object only when every input is a primitive", () => {
    const positional = [{ param: "id" }];
    const primitive = param("id", "primitive", 0, { primitive: "string" });

    expect(classifyParameters({ params: [], positional: [] }).body).toBe(
      "none"
    );
    expect(classifyParameters({ params: [primitive], positional }).body).toBe(
      "none"
    );
    // An overloaded `string | Request` slot still takes the request object.
    expect(
      classifyParameters({
        params: [param("idOrOpts", "request", 0)],
        positional: [{ param: "id", alias: "idOrOpts", optional: true }],
      }).body
    ).toBeUndefined();
    expect(
      classifyParameters({
        params: [primitive, param("req", "named", 1)],
        positional,
      }).body
    ).toBeUndefined();
  });

  it("pins the rows that declare an argument", () => {
    const declared = Object.entries(CALL_SHAPES)
      .filter(([, shape]) => shape.arguments !== undefined)
      .map(
        ([key, shape]) =>
          `${key.replaceAll("\t", " ")}: ` +
          shape
            .arguments!.map(
              (a) => `${a.param}${a.optional ? "?" : ""}:${a.type}@${a.index}`
            )
            .join(", ")
      )
      .sort();

    expect(declared).toEqual([
      "anthropic POST v1.files: file:file@0",
      "anthropic POST v1.skills.create: displayTitle:string@0, files:json@1",
      "anthropic POST v1.skills.versions.create: files:json@1",
      "x GET v2.media.upload: mediaId:string@0",
      "xai GET managementApi.v1.collections.documents.batchGet: fileIds:string[]@1",
      "xai POST v1.files: file:file@0, filename:string@1, purpose?:string@2",
    ]);
  });

  it("pins the parameters the CLI leaves unexposed, each optional", () => {
    const unexposed = Object.entries(
      OVERRIDES as Record<
        string,
        { parameters?: Record<string, { kind: string }> }
      >
    )
      .flatMap(([key, entry]) =>
        Object.entries(entry.parameters ?? {})
          .filter(([, ruling]) => ruling.kind === "unexposed")
          .map(([name]) => `${key.replaceAll("\t", " ")}: ${name}`)
      )
      .sort();

    expect(unexposed).toEqual([
      "fal POST v1.serverless.logs.stream: body",
      "fireworks PATCH inference.v1.accounts.evaluators.update: options",
      "fireworks POST inference.v1.accounts.deployedModels.create: options",
      "fireworks POST inference.v1.accounts.deployments.create: options",
      "fireworks POST inference.v1.accounts.users.create: options",
    ]);
  });

  it("pins the rows whose function the walker cannot read", () => {
    expect(
      Object.keys(UNWALKED_ROWS as Record<string, string>)
        .map((key) => key.replaceAll("\t", " "))
        .sort()
    ).toEqual([
      "binance GET public.coinMFutures.dapi.v1.ping",
      "kie POST api.fileBase64Upload",
      "kie POST api.fileStreamUpload",
      "kie POST api.fileUrlUpload",
      "kie POST api.v1.common.downloadUrl",
      "kie POST api.v1.flux.kontext.generate",
      "kie POST api.v1.gpt4oImage.downloadUrl",
      "kie POST api.v1.gpt4oImage.generate",
      "kie POST api.v1.jobs.createTask",
      "kie POST api.v1.omni.audio.create",
      "kie POST api.v1.omni.character.create",
      "kie POST api.v1.runway.extend",
      "kie POST api.v1.runway.generate",
    ]);
  });

  // `withPaidGate` hashes the request object it is handed, and `bindArguments`
  // always calls an SDK-gated row as `fn(request, approval)`.
  it("keeps every SDK-gated row on the request-object convention", () => {
    const offenders = Object.values(CALL_SHAPES)
      .filter((shape) =>
        isPaidEndpoint(shape.provider, shape.method, shape.dotPath)
      )
      .filter((shape) => shape.arguments !== undefined || shape.body === "none")
      .map((shape) => `${shape.provider} ${shape.method} ${shape.dotPath}`);

    expect(offenders).toEqual([]);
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

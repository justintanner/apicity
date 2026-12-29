import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { CALL_SHAPES, callShapeKey } from "../../packages/cli/src/call-shapes";
import { findEntries, loadCatalog } from "../../packages/cli/src/catalog";
import { describeEndpoint } from "../../packages/cli/src/discovery";
import type { CliWriter } from "../../packages/cli/src/envelope";
import {
  bindArguments,
  type BindArgumentsOptions,
} from "../../packages/cli/src/invoke";
import { runEndpoint } from "../../packages/cli/src/main";
import type { InstantiatedProvider } from "../../packages/cli/src/providers";
import { createAnthropic } from "../../packages/provider/anthropic/src/index";
import { createElevenLabs } from "../../packages/provider/elevenlabs/src/index";
import { createFal } from "../../packages/provider/fal/src/index";
import { createFireworks } from "../../packages/provider/fireworks/src/index";
import { createOpenAi } from "../../packages/provider/openai/src/index";
import { createSimpleFunctions } from "../../packages/provider/simplefunctions/src/index";
import { createX } from "../../packages/provider/x/src/index";
import { createXai } from "../../packages/provider/xai/src/index";

// Exercise the real provider functions offline. The fetch stub lets us
// check the exact URLs built by the SDK, including repeated query keys.
const HOME = mkdtempSync(join(tmpdir(), "apicity-cli-args-"));
afterAll(() => rmSync(HOME, { recursive: true, force: true }));

interface Sent {
  url: string;
  method: string;
}

function recorder(): { sent: Sent[]; fetch: typeof fetch } {
  const sent: Sent[] = [];
  const fake = async (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    sent.push({
      url: typeof input === "string" ? input : input.toString(),
      method: init?.method ?? "GET",
    });
    return new Response("{}", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { sent, fetch: fake as typeof fetch };
}

interface Run {
  code: number;
  out: string[];
  err: string[];
  sent: Sent[];
}

const FACTORIES: Record<
  string,
  { env: NodeJS.ProcessEnv; build: (f: typeof fetch) => unknown }
> = {
  x: {
    env: { HOME, X_ACCESS_TOKEN: "made-up" },
    build: (f) => createX({ accessToken: "made-up", fetch: f }),
  },
  xai: {
    env: { HOME, XAI_API_KEY: "made-up" },
    build: (f) => createXai({ apiKey: "made-up", fetch: f }),
  },
  elevenlabs: {
    env: { HOME, ELEVENLABS_API_KEY: "made-up" },
    build: (f) => createElevenLabs({ apiKey: "made-up", fetch: f }),
  },
  openai: {
    env: { HOME, OPENAI_API_KEY: "made-up" },
    build: (f) => createOpenAi({ apiKey: "made-up", fetch: f }),
  },
  fal: {
    env: { HOME, FAL_API_KEY: "made-up" },
    build: (f) => createFal({ apiKey: "made-up", fetch: f }),
  },
  anthropic: {
    env: { HOME, ANTHROPIC_API_KEY: "made-up" },
    build: (f) => createAnthropic({ apiKey: "made-up", fetch: f }),
  },
  fireworks: {
    env: { HOME, FIREWORKS_API_KEY: "made-up" },
    build: (f) => createFireworks({ apiKey: "made-up", fetch: f }),
  },
  simplefunctions: {
    env: { HOME, SIMPLEFUNCTIONS_API_KEY: "made-up" },
    build: (f) => createSimpleFunctions({ apiKey: "made-up", fetch: f }),
  },
};

async function run(
  provider: string,
  argv: string[],
  env?: NodeJS.ProcessEnv
): Promise<Run> {
  const { sent, fetch: fake } = recorder();
  const out: string[] = [];
  const err: string[] = [];
  const writer: CliWriter = {
    out: (text) => out.push(text),
    err: (text) => err.push(text),
  };
  const factory = FACTORIES[provider];
  const code = await runEndpoint(provider, [...argv, "--json"], writer, {
    env: env ?? factory.env,
    stdoutIsTTY: false,
    cwd: HOME,
    instantiate: () =>
      Promise.resolve(factory.build(fake) as InstantiatedProvider),
  });
  return { code, out, err, sent };
}

function envelope(result: Run): {
  ok: boolean;
  error?: string;
  code?: string;
  hint?: string;
} {
  // A success envelope is on stdout, a failure envelope on stderr.
  const text = result.code === 0 ? result.out.join("") : result.err.join("");
  return JSON.parse(text) as ReturnType<typeof envelope>;
}

const X_STATUS = "https://api.x.com/2/media/upload?media_id=123&command=STATUS";

describe("x GET v2.media.upload (mediaId)", () => {
  it.each([
    ["the --data form the report used", ["--data", '{"media_id":"123"}']],
    ["the declared name in --data", ["--data", '{"mediaId":"123"}']],
    ["the declared name as a flag", ["--mediaId", "123"]],
    ["the snake_case flag", ["--media_id=123"]],
    [
      "a flag overriding the same key",
      ["--media_id", "123", "--data", '{"media_id":"other"}'],
    ],
    ["matching aliases", ["--media_id", "123", "--mediaId", "123"]],
    // Worked before the fix too: a bare value is the next argument.
    ["a bare JSON string", ["--data", '"123"']],
  ])("sends media_id=123 for %s", async (_label, argv) => {
    const result = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      ...argv,
    ]);

    expect(result.code).toBe(0);
    expect(result.sent).toEqual([{ url: X_STATUS, method: "GET" }]);
  });

  it.each(['{"media_id":1880028106020515840}', "123"])(
    "refuses a numeric media ID in %s",
    async (data) => {
      const result = await run("x", [
        "v2.media.upload",
        "--method",
        "GET",
        "--data",
        data,
      ]);

      expect(result.code).toBe(1);
      expect(envelope(result)).toMatchObject({
        ok: false,
        code: "usage",
        error: '"mediaId" must be a string',
        hint: expect.stringContaining("quote"),
      });
      expect(result.sent).toEqual([]);
    }
  );

  it("preserves all digits of a quoted media ID", async () => {
    const id = "1880028106020515841";
    const result = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      "--data",
      JSON.stringify({ media_id: id }),
    ]);
    expect(result.sent).toEqual([
      { url: X_STATUS.replace("123", id), method: "GET" },
    ]);
  });

  it("names both accepted flags in the usage hint", async () => {
    const result = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      "--unknown",
      "123",
    ]);
    expect(envelope(result).hint).toContain("--mediaId, --media_id");
    expect(result.sent).toEqual([]);
  });

  it.each([
    ["--mediaId", "1", "--media_id", "2"],
    ["--mediaId", "1", "--data", '{"media_id":"2"}'],
  ])(
    "rejects conflicting spellings before credentials (%s %s %s %s)",
    async (...argv) => {
      const result = await run(
        "x",
        ["v2.media.upload", "--method", "GET", ...argv],
        { HOME }
      );
      expect(envelope(result)).toMatchObject({
        code: "usage",
        error: 'both "mediaId" and "media_id" were given',
      });
      expect(result.sent).toEqual([]);
    }
  );

  it("refuses a call without it, a second spelling and a stray field", async () => {
    const missing = await run("x", ["v2.media.upload", "--method", "GET"]);
    expect(envelope(missing)).toMatchObject({
      code: "usage",
      error: "missing required argument: mediaId",
    });

    const both = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      "--data",
      '{"media_id":"1","mediaId":"2"}',
    ]);
    expect(envelope(both)).toMatchObject({
      code: "usage",
      error: 'both "mediaId" and "media_id" were given',
    });

    const stray = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      "--data",
      '{"media_id":"1","command":"STATUS"}',
    ]);
    expect(envelope(stray)).toMatchObject({
      code: "usage",
      error: "unknown request field: command",
    });
    expect([...missing.sent, ...both.sent, ...stray.sent]).toEqual([]);
  });
});

// The row is CLI-gated: with a secret configured and no approval it is
// refused with the hash an approver must sign. Every spelling of one call
// must name one hash, or an approval for `--mediaId 123` would not cover
// `--data '{"media_id":"123"}'`.
describe("x GET v2.media.upload under the pay gate", () => {
  const secret = join(HOME, "paygate.secret");
  writeFileSync(secret, "made-up-shared-secret\n", { mode: 0o600 });

  async function refusedHash(argv: string[]): Promise<string | undefined> {
    const result = await run("x", [
      "v2.media.upload",
      "--method",
      "GET",
      ...argv,
      "--paygate-secret-file",
      secret,
    ]);
    expect(result.code).toBe(4);
    expect(result.sent).toEqual([]);
    const refusal = JSON.parse(
      result.err.filter((line) => line.startsWith("{")).join("")
    ) as { code: string; meta?: { requestHash?: string } };
    expect(refusal.code).toBe("paygate");
    return refusal.meta?.requestHash;
  }

  it("asks for one approval whichever way the id is spelled", async () => {
    const hash = await refusedHash(["--data", '{"media_id":"123"}']);

    expect(hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(await refusedHash(["--data", '{"mediaId":"123"}'])).toBe(hash);
    expect(await refusedHash(["--mediaId", "123"])).toBe(hash);
    expect(await refusedHash(["--media_id", "123"])).toBe(hash);
    expect(await refusedHash(["--data", '"123"'])).toBe(hash);
    expect(await refusedHash(["--media_id", "124"])).not.toBe(hash);
  });
});

describe("xai GET managementApi.v1.collections.documents.batchGet (fileIds)", () => {
  const url =
    "https://management-api.x.ai/v1/collections/c1/documents:batchGet?file_ids=f1&file_ids=f2";

  it.each([
    ["the form the report used", '{"fileIds":["f1","f2"]}'],
    ["the snake_case property", '{"file_ids":["f1","f2"]}'],
    // Worked before the fix too: a bare value is the next argument.
    ["a bare JSON array", '["f1","f2"]'],
  ])("sends both file ids for %s", async (_label, data) => {
    const result = await run("xai", [
      "managementApi.v1.collections.documents.batchGet",
      "--collectionId",
      "c1",
      "--data",
      data,
    ]);

    expect(result.code).toBe(0);
    expect(result.sent).toEqual([{ url, method: "GET" }]);
  });

  it("refuses a list passed as a flag, and a list of the wrong type", async () => {
    const flag = await run("xai", [
      "managementApi.v1.collections.documents.batchGet",
      "--collectionId",
      "c1",
      "--fileIds",
      "f1",
    ]);
    expect(envelope(flag)).toMatchObject({
      code: "usage",
      error: "--fileIds is not a flag: fileIds is a list of strings",
    });

    const wrong = await run("xai", [
      "managementApi.v1.collections.documents.batchGet",
      "--collectionId",
      "c1",
      "--data",
      '{"fileIds":"f1"}',
    ]);
    expect(envelope(wrong)).toMatchObject({
      code: "usage",
      error: '"fileIds" must be a list of strings',
    });
    expect([...flag.sent, ...wrong.sent]).toEqual([]);
  });
});

describe("elevenlabs GET v1.convai.knowledgeBase.ragIndex", () => {
  const base = "https://api.elevenlabs.io/v1/convai/knowledge-base";

  it("calls the overview, with no id in the path", async () => {
    const result = await run("elevenlabs", [
      "v1.convai.knowledgeBase.ragIndex",
      "--method",
      "GET",
    ]);

    expect(result.code).toBe(0);
    expect(result.sent).toEqual([{ url: `${base}/rag-index`, method: "GET" }]);
  });

  it("sends doc_1 through the .get row", async () => {
    const result = await run("elevenlabs", [
      "v1.convai.knowledgeBase.ragIndex.get",
      "--documentationId",
      "doc_1",
    ]);

    expect(result.code).toBe(0);
    expect(result.sent).toEqual([
      { url: `${base}/doc_1/rag-index`, method: "GET" },
    ]);
  });

  it.each([
    ["the report's object", '{"documentationId":"doc_1"}'],
    ["a bare string", '"doc_1"'],
    ["an explicit empty object", "{}"],
  ])("refuses %s on the overview and names the .get row", async (_l, data) => {
    const result = await run("elevenlabs", [
      "v1.convai.knowledgeBase.ragIndex",
      "--method",
      "GET",
      "--data",
      data,
    ]);

    expect(result.code).toBe(1);
    expect(envelope(result)).toMatchObject({
      ok: false,
      code: "usage",
      error:
        "elevenlabs v1.convai.knowledgeBase.ragIndex (GET) takes no request body",
      hint:
        "drop --data and --data-file, or call: apicity elevenlabs " +
        "v1.convai.knowledgeBase.ragIndex.get --documentationId <value>",
    });
    expect(result.sent).toEqual([]);
  });
});

// A bare `--data` value was always the next function argument. On a row
// whose only open parameter is an optional positional, that stays true.
describe("a bare --data value on a row with an optional positional", () => {
  it("is the positional when no flag filled it", async () => {
    const bare = await run("openai", [
      "v1.models",
      "--method",
      "GET",
      "--data",
      '"gpt-5"',
    ]);
    const flag = await run("openai", [
      "v1.models",
      "--method",
      "GET",
      "--id",
      "gpt-5",
    ]);

    expect(bare.code).toBe(0);
    expect(bare.sent).toEqual([
      { url: "https://api.openai.com/v1/models/gpt-5", method: "GET" },
    ]);
    expect(flag.sent).toEqual(bare.sent);
  });

  it("is refused when the flag filled it, and as an object", async () => {
    const both = await run("openai", [
      "v1.models",
      "--method",
      "GET",
      "--id",
      "gpt-5",
      "--data",
      '"extra"',
    ]);
    const object = await run("openai", [
      "v1.models",
      "--method",
      "GET",
      "--data",
      '{"id":"gpt-5"}',
    ]);

    for (const result of [both, object]) {
      expect(envelope(result)).toMatchObject({
        code: "usage",
        error: "openai v1.models (GET) takes no request body",
      });
      expect(result.sent).toEqual([]);
    }
  });
});

interface UnsaidDelete {
  provider: string;
  dotPath: string;
  flags: string[];
  sends: Sent;
}

const UNSAID_DELETES: UnsaidDelete[] = [
  {
    provider: "fal",
    dotPath: "v1.models.requests.payloads",
    flags: ["--request_id", "req-1"],
    sends: {
      url: "https://api.fal.ai/v1/models/requests/req-1/payloads",
      method: "DELETE",
    },
  },
  {
    provider: "fireworks",
    dotPath: "inference.v1.accounts.apiKeys",
    flags: ["--accountId", "a1", "--userId", "u1", "--data", '{"keyId":"k1"}'],
    // Fireworks deletes a key with a POST.
    sends: {
      url: "https://api.fireworks.ai/v1/accounts/a1/users/u1/apiKeys:delete",
      method: "POST",
    },
  },
  {
    provider: "simplefunctions",
    dotPath: "api.dashboard2.marketWatch.panels",
    flags: ["--id", "p1"],
    sends: {
      url: "https://simplefunctions.dev/api/dashboard2/market-watch/panels/p1",
      method: "DELETE",
    },
  },
  {
    provider: "simplefunctions",
    dotPath: "api.portfolio.secrets",
    flags: [],
    sends: {
      url: "https://simplefunctions.dev/api/portfolio/secrets",
      method: "DELETE",
    },
  },
  {
    provider: "simplefunctions",
    dotPath: "api.thesis.positions",
    flags: ["--id", "t1", "--posId", "pos1"],
    sends: {
      url: "https://simplefunctions.dev/api/thesis/t1/positions/pos1",
      method: "DELETE",
    },
  },
  {
    provider: "simplefunctions",
    dotPath: "api.thesis.strategies",
    flags: ["--id", "t1", "--sid", "s1"],
    sends: {
      url: "https://simplefunctions.dev/api/thesis/t1/strategies/s1",
      method: "DELETE",
    },
  },
];

describe("a path that only deletes although its name does not say so", () => {
  it.each(UNSAID_DELETES)(
    "$provider $dotPath sends nothing until the call names DELETE",
    async ({ provider, dotPath, flags }) => {
      const result = await run(provider, [dotPath, ...flags]);

      expect(result.code).toBe(8);
      expect(envelope(result)).toMatchObject({
        code: "ambiguous",
        hint: expect.stringContaining("--method DELETE"),
      });
      expect(result.sent).toEqual([]);
    }
  );

  it.each(UNSAID_DELETES)(
    "$provider $dotPath deletes when it does",
    async ({ provider, dotPath, flags, sends }) => {
      const result = await run(provider, [
        dotPath,
        ...flags,
        "--method",
        "DELETE",
      ]);

      expect(result.code).toBe(0);
      expect(result.sent).toEqual([sends]);
    }
  );

  it("covers every such path in the catalog", async () => {
    const saysSo = /^(del|remove|cancel|abort|unassign|unpublish)/;
    const catalog = await loadCatalog({ env: { HOME } });
    const unsaid = catalog.filter(
      (entry) =>
        entry.method === "DELETE" &&
        findEntries(catalog, entry.provider, entry.dotPath).length === 1 &&
        !saysSo.test(entry.dotPath.split(".").at(-1)!)
    );

    expect(unsaid.map((e) => `${e.provider} ${e.dotPath}`).sort()).toEqual(
      UNSAID_DELETES.map((e) => `${e.provider} ${e.dotPath}`).sort()
    );
  });
});

describe("file arguments need explicit markers", () => {
  it.each([
    ["anthropic", ["v1.files", "--data", '{"file":"x"}'], "file"],
    [
      "anthropic",
      [
        "v1.skills.create",
        "--data",
        '{"display_title":"t","files":[{"path":"p","data":"x"}]}',
      ],
      "files",
    ],
    [
      "anthropic",
      [
        "v1.skills.versions.create",
        "--skillId",
        "s1",
        "--data",
        '{"files":[{"path":"p","data":"x"}]}',
      ],
      "files",
    ],
    [
      "xai",
      [
        "v1.files",
        "--method",
        "POST",
        "--data",
        '{"file":"x","filename":"x.txt"}',
      ],
      "file",
    ],
  ])(
    "%s %j is refused before credentials or any request",
    async (provider, argv, param) => {
      const result = await run(provider, argv, { HOME });

      expect(result.code).toBe(1);
      expect(envelope(result)).toMatchObject({ ok: false, code: "usage" });
      expect(envelope(result).error).toContain(param);
      expect(envelope(result).hint).toContain("$file");
      expect(result.sent).toEqual([]);
    }
  );
});

// `bindArguments` is exported: a caller that skips the CLI path must get the
// same refusals, never a body bound into the AbortSignal parameter.
describe("bindArguments", () => {
  const bind = (
    provider: string,
    method: string,
    dotPath: string,
    positional: Record<string, string>,
    body: unknown
  ): unknown[] =>
    bindArguments({
      entry: { gate: "none" } as BindArgumentsOptions["entry"],
      shape: CALL_SHAPES[callShapeKey(provider, method, dotPath)],
      positional,
      body,
    });

  it("uses the catalog entry when a caller omits the generated shape", async () => {
    const entry = (await loadCatalog({ env: { HOME } })).find(
      (row) =>
        row.provider === "x" &&
        row.method === "GET" &&
        row.dotPath === "v2.media.upload"
    )!;
    expect(
      bindArguments({ entry, positional: {}, body: { media_id: "123" } })
    ).toEqual(["123"]);
  });

  it("puts each argument at its declared position", () => {
    expect(
      bind("x", "GET", "v2.media.upload", {}, { media_id: "123" })
    ).toEqual(["123"]);
    expect(
      bind(
        "xai",
        "GET",
        "managementApi.v1.collections.documents.batchGet",
        { collectionId: "c1" },
        { fileIds: ["f1", "f2"] }
      )
    ).toEqual(["c1", ["f1", "f2"]]);
  });

  it("omits an absent optional last argument", () => {
    const file = new Blob(["x"]);

    expect(
      bind("xai", "POST", "v1.files", {}, { file, filename: "a.txt" })
    ).toEqual([file, "a.txt"]);
    expect(
      bind(
        "xai",
        "POST",
        "v1.files",
        {},
        { file, filename: "a.txt", purpose: "assistants" }
      )
    ).toEqual([file, "a.txt", "assistants"]);
  });

  it("throws for a body the endpoint cannot take", () => {
    expect(() =>
      bind(
        "elevenlabs",
        "GET",
        "v1.convai.knowledgeBase.ragIndex",
        {},
        { documentationId: "doc_1" }
      )
    ).toThrow("takes no request body");
    expect(() =>
      bind("x", "GET", "v2.media.upload", {}, { media_id: "1", extra: true })
    ).toThrow("unknown request field: extra");
    expect(
      bind("elevenlabs", "GET", "v1.convai.knowledgeBase.ragIndex", {}, {})
    ).toEqual([]);
  });
});

describe("describe", () => {
  it("lists a declared argument and leaves the path and request lists alone", async () => {
    const description = await describeEndpoint("x", "v2.media.upload", {
      method: "GET",
      env: { HOME },
    });

    expect(description.pathParams).toEqual([]);
    expect(description.requestParams).toEqual([]);
    expect(description.dataParams).toEqual(["mediaId"]);
    // The recording also sent command=STATUS, which the endpoint sets itself.
    expect(description.example).toMatchObject({
      source: "x/media-upload-status",
      payload: { media_id: "2050120900222296064" },
    });
    expect(
      Object.keys((description.example as { payload: object }).payload)
    ).toEqual(["media_id"]);
    expect(description.callShape).toMatchObject({
      arguments: [
        {
          param: "mediaId",
          alias: "media_id",
          index: 0,
          optional: false,
          type: "string",
        },
      ],
      body: "none",
    });
  });

  it("describes the overview row from the overview function", async () => {
    const description = await describeEndpoint(
      "elevenlabs",
      "v1.convai.knowledgeBase.ragIndex",
      { method: "GET", env: { HOME } }
    );

    expect(description.callShape).toMatchObject({
      positional: [],
      body: "none",
    });
    expect(description.dataParams).toBeUndefined();
  });
});

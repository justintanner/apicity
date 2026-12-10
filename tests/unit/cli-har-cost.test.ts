/** Regenerate reviewed goldens: UPDATE_HAR_COST=1 pnpm run test:run tests/unit/cli-har-cost.test.ts */
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PRICING } from "@apicity/cost";
import { runHarCommand } from "../../packages/cli/src/har";
import type { HarCostReport } from "../../packages/cli/src/har-cost";
import {
  tokenVote,
  unitVote,
} from "../../packages/cli/src/har-cost-corrections";
import type { CostHelperActual } from "../../packages/cli/src/cost";

const root = "tests/fixtures/har-cost";
const corpus = `${root}/corpus`;
const source = { url: "https://example.test/rates", asOf: "2026-02-01" };

// Every priced model the fixtures name, so a later rate change cannot move a
// golden. The xAI rows carry no cached rate, which is what AC-02 solves for.
const stub = (input: number, output: number, cacheRead?: number) => ({
  kind: "tokens" as const,
  rate: { input, output, ...(cacheRead === undefined ? {} : { cacheRead }) },
  source,
});
const video = (rate: number) => ({
  kind: "perUnit" as const,
  unit: "seconds" as const,
  units: (payload: Record<string, unknown>) =>
    Number((payload.input as { duration?: string } | undefined)?.duration),
  select: [
    {
      name: "resolution",
      pick: (payload: Record<string, unknown>) =>
        (payload.input as { resolution?: string } | undefined)?.resolution,
    },
  ],
  rates: { "720p": rate },
  source,
});
const stubs: Record<string, Record<string, unknown>> = {
  xai: {
    "grok-4-fast": stub(0.2, 0.5),
    "grok-4.6": stub(2, 6),
    "grok-4": stub(3, 15),
  },
  kie: {
    "fixture/agrees": video(0.09),
    "fixture/disagrees": video(0.09),
    "fixture/before-rate": video(0.09),
    "fixture/matches": video(0.09),
  },
  openai: { "fixture-token": stub(2, 8, 0.5) },
};
const tables = PRICING as unknown as Record<string, Record<string, unknown>>;
const saved: Array<[string, string, unknown]> = [];

beforeAll(() => {
  for (const [provider, entries] of Object.entries(stubs)) {
    for (const [key, entry] of Object.entries(entries)) {
      saved.push([provider, key, tables[provider]![key]]);
      tables[provider]![key] = entry;
    }
  }
});
afterAll(() => {
  for (const [provider, key, entry] of saved) {
    if (entry === undefined) delete tables[provider]![key];
    else tables[provider]![key] = entry;
  }
});

async function run(args: string[]): Promise<string> {
  let output = "";
  const exit = await runHarCommand(
    ["cost", ...args],
    {
      out: (s) => {
        output += `${s}\n`;
      },
      err: (s) => {
        throw new Error(s);
      },
    },
    { stdoutIsTTY: false }
  );
  expect(exit).toBe(0);
  return output;
}
const report = async (args: string[]) =>
  (JSON.parse(await run([...args, "--json"])) as { data: HarCostReport }).data;

function exchange(
  method: string,
  url: string,
  request: unknown,
  response: unknown,
  started = "2026-06-25T00:00:00.000Z"
) {
  return {
    startedDateTime: started,
    time: 1,
    request: {
      method,
      url,
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: [],
      queryString: [],
      headersSize: -1,
      bodySize: 0,
      ...(request
        ? {
            postData: {
              mimeType: "application/json",
              text: JSON.stringify(request),
            },
          }
        : {}),
    },
    response: {
      status: 200,
      statusText: "OK",
      httpVersion: "HTTP/1.1",
      cookies: [],
      headers: [],
      content: {
        size: 0,
        mimeType: "application/json",
        text: JSON.stringify(response),
      },
      redirectURL: "",
      headersSize: -1,
      bodySize: 0,
    },
    cache: {},
    timings: { send: 0, wait: 1, receive: 0 },
  };
}
type Exchange = ReturnType<typeof exchange>;

/** Runs the report over HARs built here, as files in a directory of their own. */
async function reportOn(
  files: Record<string, { entries: Exchange[]; extra?: object }>
) {
  const dir = mkdtempSync(join(tmpdir(), "apicity-har-cost-"));
  try {
    mkdirSync(join(dir, "corpus"));
    for (const [name, { entries, extra }] of Object.entries(files)) {
      writeFileSync(
        join(dir, "corpus", `${name}.har`),
        JSON.stringify({
          log: {
            version: "1.2",
            creator: { name: "test", version: "1" },
            entries,
            ...(extra ?? { _recordingName: `${name.split("-")[0]}/${name}` }),
          },
        })
      );
    }
    return await report([join(dir, "corpus")]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const KIE_CREATE = "https://api.kie.ai/api/v1/jobs/createTask";
const kiePoll = (task: string) =>
  `https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${task}`;
const kieSubmit = (task: string, seconds = 5, model = "fixture/matches") =>
  exchange(
    "POST",
    KIE_CREATE,
    {
      model,
      input: { duration: String(seconds), resolution: "720p" },
    },
    { code: 200, data: { taskId: task } }
  );
const kieFinished = (task: string, credits: number) =>
  exchange("GET", kiePoll(task), null, {
    code: 200,
    data: { taskId: task, state: "success", creditsConsumed: credits },
  });

const XAI_RESPONSES = "https://api.x.ai/v1/responses";
const xaiCall = (
  usage: Record<string, unknown>,
  body: Record<string, unknown> = {},
  url = XAI_RESPONSES
) =>
  exchange(
    "POST",
    url,
    { model: "grok-4.6", input: "hello" },
    { id: "resp", status: "completed", model: "grok-4.6", usage, ...body }
  );
const cachedUsage = (ticks: number, extra: object = {}) => ({
  input_tokens: 221,
  input_tokens_details: { cached_tokens: 128 },
  output_tokens: 128,
  cost_in_usd_ticks: ticks,
  ...extra,
});

describe("apicity har cost", () => {
  it.each([
    ["md", []],
    ["json", ["--json"]],
  ])(
    "gives identical bytes twice, pinned to a golden (%s)",
    async (kind, flags) => {
      const actual = await run([corpus, ...flags]);
      expect(await run([corpus, ...flags])).toBe(actual);
      const file = `${root}/report.${kind}.golden`;
      if (process.env.UPDATE_HAR_COST === "1") writeFileSync(file, actual);
      expect(actual).toBe(readFileSync(file, "utf8"));
    },
    120_000
  );

  it("applies each filter", async () => {
    const all = await report([corpus]);
    expect(all.summary.groups).toBeGreaterThan(3);
    const provider = await report([corpus, "--provider", "openai"]);
    expect(new Set(provider.groups.map((g) => g.provider))).toEqual(
      new Set(["openai"])
    );
    const endpoint = await report([corpus, "--endpoint", "api.v1.chat.credit"]);
    expect(endpoint.groups.map((g) => g.endpoint)).toEqual([
      "api.v1.chat.credit",
    ]);
    const model = await report([corpus, "--model", "grok-4"]);
    expect(model.groups.map((g) => g.model)).toEqual(["grok-4"]);
    const since = await report([corpus, "--since", "2026-06-26"]);
    expect(since.groups.map((g) => g.model)).toEqual([
      "fixture/agrees",
      "grok-4.6",
    ]);
    expect(since.filters.since).toBe("2026-06-26T00:00:00.000Z");
  });

  describe("which calls a poll belongs to", () => {
    it("leaves a poll of another task on its own", async () => {
      const data = await reportOn({
        "kie-foreign": {
          entries: [
            kieSubmit("task-a-12345678"),
            kieFinished("task-a-12345678", 90),
            kieFinished("task-other-999999", 500),
          ],
        },
      });
      const submit = data.groups.find(
        (group) => group.endpoint === "api.v1.jobs.createTask"
      );
      expect(submit).toMatchObject({ actual: { usd: 0.45 } });
      expect(data.corrections).toEqual([]);
    });
  });

  describe("what it refuses to solve from", () => {
    it.each([
      [
        "a server-side tool's fee",
        xaiCall(cachedUsage(60_180_000, { num_server_side_tools_used: 1 })),
      ],
      [
        "a non-standard service tier",
        xaiCall(cachedUsage(20_360_000), { service_tier: "priority" }),
      ],
    ])("proposes nothing from %s", async (_, call) => {
      const data = await reportOn({ "xai-charged": { entries: [call] } });
      expect(data.summary.calls).toBe(1);
      expect(data.corrections).toEqual([]);
    });
  });

  it.each([
    ["an unknown flag", [corpus, "--nope"]],
    ["no paths", ["--json"]],
    ["a flag with no value", [corpus, "--model"]],
    ["a bad date", [corpus, "--since", "nope"]],
    ["a bad tolerance", [corpus, "--tolerance", "-1"]],
    ["a tolerance that is not a number", [corpus, "--tolerance", "lots"]],
    ["an unknown provider", [corpus, "--provider", "nope"]],
  ])("exits usage on %s", async (_, args) => {
    await expect(
      runHarCommand(["cost", ...args], { out: () => {}, err: () => {} })
    ).rejects.toMatchObject({ code: "usage" });
  });

  it("exits not_found on a missing path or no readable HAR", async () => {
    const empty = mkdtempSync(join(tmpdir(), "apicity-har-cost-"));
    try {
      for (const path of [join(empty, "missing"), empty]) {
        await expect(
          runHarCommand(["cost", path], { out: () => {}, err: () => {} })
        ).rejects.toMatchObject({ code: "not_found" });
      }
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("the corrections method", () => {
  const base = { provider: "xai", pricingKey: "m", file: "a.har" };
  const entry = (rate: Record<string, number>) => ({
    kind: "tokens" as const,
    rate: { input: 2, output: 6, ...rate },
    source: {},
  });
  const actual = (
    statedUsd: number | null,
    usage: CostHelperActual["usage"],
    statedListUsd: number | null = null
  ): CostHelperActual => ({
    model: "m",
    usage,
    statedUsd,
    statedListUsd,
    usd: statedUsd,
    basis: "stated",
    settled: true,
  });
  const usage = {
    inputTokens: 221,
    cacheReadInputTokens: 128,
    outputTokens: 128,
  };

  it("keeps one-hour writes separate when solving a missing cache rate", () => {
    const mixed = {
      inputTokens: 1000,
      outputTokens: 100,
      cacheReadInputTokens: 0,
      cacheWriteInputTokens: 300,
      cacheWrite1hInputTokens: 100,
    };
    const result = tokenVote(
      actual(0.0029, mixed),
      entry({ cacheWrite5m: 2.5 }),
      { ...base, provider: "anthropic" }
    );
    expect(result.vote?.field).toBe("cacheWrite1h");
    expect(result.vote?.implied).toBeCloseTo(4, 12);
    expect(
      tokenVote(
        actual(0.0029, mixed),
        entry({ cacheWrite5m: 2.5, cacheWrite1h: 4 }),
        { ...base, provider: "anthropic" }
      )
    ).toEqual({ contradicted: false });
    expect(
      tokenVote(
        actual(0.0029, { ...mixed, cacheWrite1hInputTokens: 301 }),
        entry({}),
        base
      )
    ).toEqual({});
  });

  it("reads a cached rate above input as a fee or a wrong rate", () => {
    expect(tokenVote(actual(0.01, usage), entry({}), base)).toEqual({
      contradicted: true,
    });
  });

  describe("a per-unit rate", () => {
    const row = {
      kind: "perUnit" as const,
      unit: "seconds",
      units: (payload: Record<string, unknown>) =>
        payload.duration as number | undefined,
      select: [
        {
          name: "resolution",
          required: true,
          pick: (payload: Record<string, unknown>) =>
            payload.resolution as string | undefined,
        },
      ],
      rates: { "720p": 0.09 },
      source: {},
    };
    const payload = { duration: 5, resolution: "720p" };

    it("reads a charge below a known extra as a wrong rate", () => {
      expect(
        unitVote(actual(0.01, {}), { ...row, extra: () => 0.05 }, payload, base)
      ).toEqual({ contradicted: true });
    });

    it("names a variant the table does not have", () => {
      const { vote } = unitVote(
        actual(0.25, {}),
        row,
        { ...payload, resolution: "4k" },
        base
      );
      expect(vote).toMatchObject({ field: 'rates["4k"]', current: null });
    });

    it.each([
      ["no stated charge", actual(null, {}), row, payload],
      ["no request body", actual(0.25, {}), row, null],
      [
        "no units",
        actual(0.25, {}),
        row,
        { resolution: "720p" } as Record<string, unknown>,
      ],
      [
        "a missing required selector",
        actual(0.25, {}),
        row,
        { duration: 5 } as Record<string, unknown>,
      ],
      [
        "an extra charge it cannot price",
        actual(0.25, {}),
        { ...row, extra: () => undefined },
        payload,
      ],
    ])("does not solve with %s", (_, stated, entry, body) => {
      expect(unitVote(stated, entry, body, base)).toEqual({});
    });
  });
});

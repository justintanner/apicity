import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { createOpenAi } from "@apicity/openai";
import { createPolymarket } from "@apicity/polymarket";
import { createXai } from "@apicity/xai";

import type { CatalogEntry } from "../../packages/cli/src/catalog";
import { describeEndpoint } from "../../packages/cli/src/discovery";
import type { CliWriter } from "../../packages/cli/src/envelope";
import { CliError } from "../../packages/cli/src/errors";
import {
  assertCallableEntry,
  runEndpoint,
  runMain,
  type EndpointOptions,
  type ProviderInstantiator,
} from "../../packages/cli/src/main";
import type { InstantiatedProvider } from "../../packages/cli/src/providers";

// AC-03: the invocation grammar. Every case here drives the real catalog and
// the real generated call-shape table against a fake provider tree, so what is
// under test is the binding — which flag reaches an argument, which reaches
// the request object, and which is refused — and never a network.

interface Call {
  method: string;
  args: unknown[];
}

interface Capture {
  writer: CliWriter;
  out: string[];
  err: string[];
}

function capture(): Capture {
  const out: string[] = [];
  const err: string[] = [];
  return {
    writer: { out: (text) => out.push(text), err: (text) => err.push(text) },
    out,
    err,
  };
}

/** A tree whose leaves record what they were called with and answer a stub. */
function tree(
  calls: Call[],
  shape: (leaf: (method: string) => unknown) => Record<string, unknown>
): InstantiatedProvider {
  const leaf =
    (method: string) =>
    (...args: unknown[]): Promise<unknown> => {
      calls.push({ method, args });
      return Promise.resolve({ ok: method });
    };
  return shape(leaf) as InstantiatedProvider;
}

/** EX-02: one dotPath, three methods, each a distinct leaf. */
function fakeOpenAi(calls: Call[]): InstantiatedProvider {
  return tree(calls, (leaf) => ({
    get: { v1: { files: leaf("GET") } },
    post: { v1: { files: leaf("POST") } },
    delete: { v1: { files: leaf("DELETE") } },
  }));
}

/** EX-03: `{taskId}` is a positional argument, confirmed by the shape table. */
function fakeKie(calls: Call[]): InstantiatedProvider {
  return tree(calls, (leaf) => ({
    get: { api: { v1: { jobs: { recordInfo: leaf("GET") } } } },
  }));
}

/** A field-bound row: `{bucket}` travels inside the request object. */
function fakeS3(calls: Call[]): InstantiatedProvider {
  return tree(calls, (leaf) => ({
    put: { buckets: { create: leaf("PUT") } },
  }));
}

/** An injected row: `{token}` is the credential the factory substitutes. */
function fakeTelegram(calls: Call[]): InstantiatedProvider {
  return tree(calls, (leaf) => ({ post: { sendMessage: leaf("POST") } }));
}

function instantiator(instance: InstantiatedProvider): ProviderInstantiator {
  return () => Promise.resolve(instance);
}

function options(
  instance: InstantiatedProvider,
  env: NodeJS.ProcessEnv,
  extra: EndpointOptions = {}
): EndpointOptions {
  return {
    env,
    stdoutIsTTY: false,
    instantiate: instantiator(instance),
    ...extra,
  };
}

// Every env below is sandboxed: `resolveCredentials` falls back to
// `$HOME/.config/apicity/.env`, and a developer machine that has one must not
// change what these tests prove.
const HOME = mkdtempSync(join(tmpdir(), "apicity-cli-home-"));

const OPENAI_ENV: NodeJS.ProcessEnv = { HOME, OPENAI_API_KEY: "sk-test" };
const S3_ENV: NodeJS.ProcessEnv = {
  HOME,
  S3_ACCESS_KEY_ID: "id",
  S3_SECRET_ACCESS_KEY: "secret",
};
const TELEGRAM_ENV: NodeJS.ProcessEnv = { HOME, TELEGRAM_BOT_KEY: "bot-test" };

function envelopeOf(capture: Capture): Record<string, unknown> {
  return JSON.parse(capture.out.join("\n")) as Record<string, unknown>;
}

function errorOf(capture: Capture): Record<string, unknown> {
  return JSON.parse(capture.err.join("\n")) as Record<string, unknown>;
}

describe("method selection (EX-02)", () => {
  it("calls the DELETE row through its own placeholder name", async () => {
    const calls: Call[] = [];
    const cap = capture();

    await runEndpoint(
      "openai",
      ["v1.files", "--method=DELETE", "--id=file_abc"],
      cap.writer,
      options(fakeOpenAi(calls), OPENAI_ENV)
    );

    expect(calls).toEqual([{ method: "DELETE", args: ["file_abc"] }]);
  });

  it("reports a method the pair does not carry", async () => {
    const calls: Call[] = [];
    const cap = capture();

    const exit = await runEndpoint(
      "openai",
      ["v1.files", "--method", "PATCH"],
      cap.writer,
      options(fakeOpenAi(calls), OPENAI_ENV)
    );

    expect(exit).toBe(2);
    expect(calls).toEqual([]);
    expect(String(errorOf(cap).hint)).toContain("GET");
  });

  it("reports an unknown dotPath with the discovery hint (EX-07)", async () => {
    const cap = capture();

    const exit = await runEndpoint(
      "openai",
      ["v1.nope"],
      cap.writer,
      options(fakeOpenAi([]), OPENAI_ENV)
    );

    expect(exit).toBe(2);
    expect(errorOf(cap).code).toBe("not_found");
    expect(String(errorOf(cap).hint)).toBe(
      "run: apicity commands --provider openai"
    );
  });
});

describe("field placeholders", () => {
  it("merges the flag over the body it is given alongside", async () => {
    const calls: Call[] = [];

    await runEndpoint(
      "s3",
      [
        "buckets.create",
        "--data",
        '{"bucket":"from-body","acl":"private"}',
        "--bucket",
        "from-flag",
      ],
      capture().writer,
      options(fakeS3(calls), S3_ENV)
    );

    expect(calls).toEqual([
      { method: "PUT", args: [{ bucket: "from-flag", acl: "private" }] },
    ]);
  });

  it("requires a field placeholder that was not supplied", async () => {
    const calls: Call[] = [];
    const cap = capture();

    const exit = await runEndpoint(
      "s3",
      ["buckets.create"],
      cap.writer,
      options(fakeS3(calls), S3_ENV)
    );

    expect(exit).toBe(1);
    expect(calls).toEqual([]);
    expect(errorOf(cap).hint).toBe(
      "--bucket is required (request field bucket)"
    );
  });
});

describe("injected placeholders", () => {
  it("refuses a flag for the credential the factory substitutes", async () => {
    const calls: Call[] = [];
    const cap = capture();

    const exit = await runEndpoint(
      "telegram",
      ["sendMessage", "--token", "12345:secret", "--data", '{"text":"hi"}'],
      cap.writer,
      options(fakeTelegram(calls), TELEGRAM_ENV)
    );

    expect(exit).toBe(1);
    expect(calls).toEqual([]);
    const envelope = errorOf(cap);
    expect(envelope.code).toBe("usage");
    expect(String(envelope.error)).toContain("{token}");
    // The refused value must not survive into the envelope either.
    expect(cap.err.join("\n")).not.toContain("12345:secret");
  });

  it("calls the same row with the credential left to the factory", async () => {
    const calls: Call[] = [];
    const cap = capture();

    const exit = await runEndpoint(
      "telegram",
      ["sendMessage", "--data", '{"chat_id":1,"text":"hi"}'],
      cap.writer,
      options(fakeTelegram(calls), TELEGRAM_ENV)
    );

    expect(exit).toBe(0);
    expect(calls).toEqual([
      { method: "POST", args: [{ chat_id: 1, text: "hi" }] },
    ]);
  });

  it("reports an unknown flag rather than forwarding it", async () => {
    const cap = capture();

    const exit = await runEndpoint(
      "telegram",
      ["sendMessage", "--nope", "1"],
      cap.writer,
      options(fakeTelegram([]), TELEGRAM_ENV)
    );

    expect(exit).toBe(1);
    expect(String(errorOf(cap).error)).toContain("--nope");
  });
});

describe("the three body sources", () => {
  const body = { chat_id: 1, text: "hi" };

  it("reads stdin for --data - through the injected reader", async () => {
    const calls: Call[] = [];
    let reads = 0;

    await runEndpoint(
      "telegram",
      ["sendMessage", "--data", "-"],
      capture().writer,
      options(fakeTelegram(calls), TELEGRAM_ENV, {
        readStdin: () => {
          reads++;
          return Promise.resolve(JSON.stringify(body));
        },
      })
    );

    expect(reads).toBe(1);
    expect(calls[0].args).toEqual([body]);
  });

  it("refuses --data together with --data-file", async () => {
    const cap = capture();

    const exit = await runEndpoint(
      "telegram",
      ["sendMessage", "--data", "{}", "--data-file", "req.json"],
      cap.writer,
      options(fakeTelegram([]), TELEGRAM_ENV)
    );

    expect(exit).toBe(1);
    expect(String(errorOf(cap).error)).toContain("only one of");
  });
});

describe("--help on the endpoint form", () => {
  it("needs no credential and calls nothing", async () => {
    const calls: Call[] = [];
    const cap = capture();

    await runEndpoint(
      "kie",
      ["api.v1.jobs.recordInfo", "--help", "--json"],
      cap.writer,
      options(fakeKie(calls), { HOME })
    );

    expect(calls).toEqual([]);
    const description = envelopeOf(cap).data as Record<string, unknown>;
    expect(description.method).toBe("GET");
    expect(description.paid).toBe(false);
  });
});

describe("the provider form without a dotPath", () => {
  it("reports a flag with no endpoint as usage", async () => {
    const cap = capture();

    const exit = await runEndpoint(
      "openligadb",
      ["--taskId", "x"],
      cap.writer,
      {
        env: { HOME },
        stdoutIsTTY: false,
      }
    );

    expect(exit).toBe(1);
    expect(String(errorOf(cap).error)).toContain("--taskId");
  });
});

describe("WebSocket endpoint refusal", () => {
  const wsEntry: CatalogEntry = {
    provider: "alibaba",
    dotPath: "apiWs.v1.inference",
    method: "WS",
    fullUrl: "wss://dashscope.aliyuncs.com/api-ws/v1/inference",
    docsUrl: "https://www.alibabacloud.com/help/en/model-studio/",
    pathParams: [],
    requestParams: [],
    paid: true,
    gated: true,
    gate: "cli",
    billing: "metered",
    configured: false,
  };

  it("raises a usage CliError with exit 1, message, and hint for a WS entry", () => {
    try {
      assertCallableEntry(wsEntry);
      expect.unreachable("expected a usage CliError");
    } catch (err) {
      expect(err).toBeInstanceOf(CliError);
      const cliErr = err as CliError;
      expect(cliErr.code).toBe("usage");
      expect(cliErr.exit).toBe(1);
      expect(cliErr.message).toBe(
        "alibaba apiWs.v1.inference is a WebSocket endpoint; the CLI does not open sessions"
      );
      expect(cliErr.hint).toBe(
        "run: apicity describe alibaba apiWs.v1.inference for the message schema, then open the session from code"
      );
    }
  });

  it("refuses a synthetic WS entry in runEndpoint before reading body or resolving credentials", async () => {
    const cap = capture();
    let touchedStdin = false;
    let touchedCredentials = false;
    let touchedInstantiate = false;

    const exit = await runEndpoint(
      "alibaba",
      [
        "apiWs.v1.inference",
        "--data",
        "-",
        "--op-vault",
        "Apicity",
        "--op-token",
        "tok",
      ],
      cap.writer,
      {
        catalog: [wsEntry],
        // An op:// reference plus --op-vault guarantees resolveCredentials would
        // invoke injectSecrets/listItemTitles if it were reached.
        env: {
          HOME,
          DASHSCOPE_API_KEY: "op://Apicity/DASHSCOPE_API_KEY/password",
        },
        stdoutIsTTY: false,
        readStdin: () => {
          touchedStdin = true;
          return Promise.resolve("{}");
        },
        readSecret: () => {
          touchedCredentials = true;
          return Promise.reject(new Error("resolveCredentials must not run"));
        },
        listItemTitles: () => {
          touchedCredentials = true;
          return Promise.reject(new Error("resolveCredentials must not run"));
        },
        injectSecrets: () => {
          touchedCredentials = true;
          return Promise.reject(new Error("resolveCredentials must not run"));
        },
        instantiate: () => {
          touchedInstantiate = true;
          return Promise.reject(new Error("instantiate must not run"));
        },
      }
    );

    expect(exit).toBe(1);
    expect(cap.out).toEqual([]);
    expect(touchedStdin).toBe(false);
    expect(touchedCredentials).toBe(false);
    expect(touchedInstantiate).toBe(false);
    expect(errorOf(cap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "alibaba apiWs.v1.inference is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe alibaba apiWs.v1.inference for the message schema, then open the session from code",
    });
  });

  it("calls POST on a POST+WS dotPath without --method and refuses --method WS", async () => {
    const postEntry: CatalogEntry = {
      ...wsEntry,
      provider: "xai",
      dotPath: "v1.stt",
      method: "POST",
      fullUrl: "https://api.x.ai/v1/stt",
    };
    const socketEntry: CatalogEntry = {
      ...postEntry,
      method: "WS",
      fullUrl: "wss://api.x.ai/v1/stt",
    };
    const calls: Call[] = [];
    const fakeXai = tree(calls, (leaf) => ({
      post: { v1: { stt: leaf("POST") } },
    }));

    const okCap = capture();
    const okExit = await runEndpoint(
      "xai",
      ["v1.stt", "--data", '{"model":"grok"}'],
      okCap.writer,
      {
        catalog: [postEntry, socketEntry],
        env: { HOME, XAI_API_KEY: "xai-test" },
        stdoutIsTTY: false,
        instantiate: instantiator(fakeXai),
      }
    );
    expect(okExit).toBe(0);
    expect(calls).toEqual([{ method: "POST", args: [{ model: "grok" }] }]);

    const wsCap = capture();
    const wsExit = await runEndpoint(
      "xai",
      ["v1.stt", "--method", "WS"],
      wsCap.writer,
      {
        catalog: [postEntry, socketEntry],
        env: { HOME },
        stdoutIsTTY: false,
      }
    );
    expect(wsExit).toBe(1);
    expect(errorOf(wsCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "xai v1.stt is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe xai v1.stt for the message schema, then open the session from code",
    });
  });

  it("describes the real alibaba apiWs.v1.inference row and refuses CLI invocation end to end", async () => {
    const descCap = capture();
    const descExit = await runMain(
      ["describe", "alibaba", "apiWs.v1.inference"],
      descCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(descExit).toBe(0);
    expect(descCap.err).toEqual([]);
    const described = JSON.parse(descCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
        schema?: Record<string, unknown>;
      };
    };
    expect(described.ok).toBe(true);
    expect(described.data).toMatchObject({
      provider: "alibaba",
      dotPath: "apiWs.v1.inference",
      method: "WS",
      fullUrl: "wss://dashscope.aliyuncs.com/api-ws/v1/inference",
    });
    expect(JSON.stringify(described.data.schema)).toContain("fun-asr-realtime");
    expect(JSON.stringify(described.data.schema)).toContain(
      "qwen-audio-3.1-asr-flash-message"
    );
    expect(JSON.stringify(described.data.schema)).toContain(
      "qwen-audio-4-asr-streaming"
    );
    expect(JSON.stringify(described.data.schema)).toContain(
      "speaker_diarization_enabled"
    );
    expect(JSON.stringify(described.data.schema)).toContain("run-task");

    const callCap = capture();
    const callExit = await runMain(
      ["alibaba", "apiWs.v1.inference", "--data", "{}"],
      callCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(callExit).toBe(1);
    expect(callCap.out).toEqual([]);
    expect(errorOf(callCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "alibaba apiWs.v1.inference is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe alibaba apiWs.v1.inference for the message schema, then open the session from code",
    });
  });

  it("describes the real alibaba apiWs.v1.realtime row and refuses CLI invocation end to end", async () => {
    const descCap = capture();
    const descExit = await runMain(
      ["describe", "alibaba", "apiWs.v1.realtime"],
      descCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(descExit).toBe(0);
    expect(descCap.err).toEqual([]);
    const described = JSON.parse(descCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
        schema?: Record<string, unknown>;
      };
    };
    expect(described.ok).toBe(true);
    expect(described.data).toMatchObject({
      provider: "alibaba",
      dotPath: "apiWs.v1.realtime",
      method: "WS",
      fullUrl: "wss://dashscope.aliyuncs.com/api-ws/v1/realtime",
    });
    expect(JSON.stringify(described.data.schema)).toContain(
      "qwen-audio-3.0-realtime-plus"
    );

    const callCap = capture();
    const callExit = await runMain(
      [
        "alibaba",
        "apiWs.v1.realtime",
        "--data",
        '{"model":"qwen-audio-3.0-realtime-plus"}',
      ],
      callCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(callExit).toBe(1);
    expect(callCap.out).toEqual([]);
    expect(errorOf(callCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "alibaba apiWs.v1.realtime is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe alibaba apiWs.v1.realtime for the message schema, then open the session from code",
    });
  });

  it("describes the real alibaba apiWs.v1.live row and refuses CLI invocation end to end", async () => {
    const descCap = capture();
    const descExit = await runMain(
      ["describe", "alibaba", "apiWs.v1.live"],
      descCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(descExit).toBe(0);
    expect(descCap.err).toEqual([]);
    const described = JSON.parse(descCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
        schema?: Record<string, unknown>;
      };
    };
    expect(described.ok).toBe(true);
    expect(described.data).toMatchObject({
      provider: "alibaba",
      dotPath: "apiWs.v1.live",
      method: "WS",
      fullUrl:
        "wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/live",
    });
    expect(JSON.stringify(described.data.schema)).toContain(
      "qwen-audio-4-live"
    );

    const callCap = capture();
    const callExit = await runMain(
      ["alibaba", "apiWs.v1.live", "--data", '{"model":"qwen-audio-4-live"}'],
      callCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(callExit).toBe(1);
    expect(callCap.out).toEqual([]);
    expect(errorOf(callCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "alibaba apiWs.v1.live is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe alibaba apiWs.v1.live for the message schema, then open the session from code",
    });
  });

  it("describes the real xai v1.stt POST and WS sibling rows and refuses --method WS end to end", async () => {
    const postDescCap = capture();
    const postDescExit = await runMain(
      ["describe", "xai", "v1.stt"],
      postDescCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(postDescExit).toBe(0);
    expect(postDescCap.err).toEqual([]);
    const postDescribed = JSON.parse(postDescCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
      };
    };
    expect(postDescribed.ok).toBe(true);
    expect(postDescribed.data).toMatchObject({
      provider: "xai",
      dotPath: "v1.stt",
      method: "POST",
      fullUrl: "https://api.x.ai/v1/stt",
    });

    const wsDescCap = capture();
    const wsDescExit = await runMain(
      ["describe", "xai", "v1.stt", "--method", "WS"],
      wsDescCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(wsDescExit).toBe(0);
    expect(wsDescCap.err).toEqual([]);
    const wsDescribed = JSON.parse(wsDescCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
        schema?: Record<string, unknown>;
      };
    };
    expect(wsDescribed.ok).toBe(true);
    expect(wsDescribed.data).toMatchObject({
      provider: "xai",
      dotPath: "v1.stt",
      method: "WS",
      fullUrl: "wss://api.x.ai/v1/stt",
    });
    expect(JSON.stringify(wsDescribed.data.schema)).toContain(
      "grok-voice-transcribe-2.0"
    );
    expect(JSON.stringify(wsDescribed.data.schema)).toContain(
      "interim_results"
    );

    const callCap = capture();
    const callExit = await runMain(
      ["xai", "v1.stt", "--method", "WS", "--data", "{}"],
      callCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(callExit).toBe(1);
    expect(callCap.out).toEqual([]);
    expect(errorOf(callCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "xai v1.stt is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe xai v1.stt for the message schema, then open the session from code",
    });
  });

  it("describes the real fal microsoft.maiTranscribe2Streaming.realtime WS row and refuses CLI invocation end to end", async () => {
    const descCap = capture();
    const descExit = await runMain(
      ["describe", "fal", "microsoft.maiTranscribe2Streaming.realtime"],
      descCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(descExit).toBe(0);
    expect(descCap.err).toEqual([]);
    const described = JSON.parse(descCap.out.join("\n")) as {
      ok: boolean;
      data: {
        provider: string;
        dotPath: string;
        method: string;
        fullUrl: string;
        schema?: Record<string, unknown>;
      };
    };
    expect(described.ok).toBe(true);
    expect(described.data).toMatchObject({
      provider: "fal",
      dotPath: "microsoft.maiTranscribe2Streaming.realtime",
      method: "WS",
      fullUrl: "wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime",
    });
    expect(JSON.stringify(described.data.schema)).toContain(
      "input_audio_buffer.append"
    );
    expect(JSON.stringify(described.data.schema)).toContain("session.update");

    const callCap = capture();
    const callExit = await runMain(
      [
        "fal",
        "microsoft.maiTranscribe2Streaming.realtime",
        "--data",
        '{"type":"input_audio_buffer.commit"}',
      ],
      callCap.writer,
      { stdoutIsTTY: false, env: { HOME } }
    );
    expect(callExit).toBe(1);
    expect(callCap.out).toEqual([]);
    expect(errorOf(callCap)).toEqual({
      ok: false,
      code: "usage",
      error:
        "fal microsoft.maiTranscribe2Streaming.realtime is a WebSocket endpoint; the CLI does not open sessions",
      hint: "run: apicity describe fal microsoft.maiTranscribe2Streaming.realtime for the message schema, then open the session from code",
    });
  });
});

interface OverloadedRowCase {
  provider: "openai" | "polymarket" | "xai";
  method: "GET" | "POST";
  dotPath: string;
  plainFlag: string;
  legacyFlag: string;
  sampleId: string;
  baseFlags?: string[];
  defaultData?: string;
  byIdData?: string;
  expectedDefaultUrl: string;
  expectedByIdUrl: string;
}

const OVERLOADED_ROWS: readonly OverloadedRowCase[] = [
  {
    provider: "openai",
    method: "POST",
    dotPath: "v1.chat.completions",
    plainFlag: "id",
    legacyFlag: "reqOrId",
    sampleId: "chatcmpl_123",
    defaultData:
      '{"model":"gpt-4o","messages":[{"role":"user","content":"hi"}]}',
    byIdData: '{"metadata":{"k":"v"}}',
    expectedDefaultUrl: "https://api.openai.com/v1/chat/completions",
    expectedByIdUrl: "https://api.openai.com/v1/chat/completions/chatcmpl_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.batches",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "batch_123",
    expectedDefaultUrl: "https://api.openai.com/v1/batches",
    expectedByIdUrl: "https://api.openai.com/v1/batches/batch_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.chat.completions",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "chatcmpl_123",
    expectedDefaultUrl: "https://api.openai.com/v1/chat/completions",
    expectedByIdUrl: "https://api.openai.com/v1/chat/completions/chatcmpl_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.files",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "file_123",
    expectedDefaultUrl: "https://api.openai.com/v1/files",
    expectedByIdUrl: "https://api.openai.com/v1/files/file_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.fineTuning.jobs",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "ftjob_123",
    expectedDefaultUrl: "https://api.openai.com/v1/fine_tuning/jobs",
    expectedByIdUrl: "https://api.openai.com/v1/fine_tuning/jobs/ftjob_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.organization.projects",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "proj_123",
    expectedDefaultUrl: "https://api.openai.com/v1/organization/projects",
    expectedByIdUrl: "https://api.openai.com/v1/organization/projects/proj_123",
  },
  {
    provider: "openai",
    method: "GET",
    dotPath: "v1.vectorStores",
    plainFlag: "id",
    legacyFlag: "idOrOpts",
    sampleId: "vs_123",
    expectedDefaultUrl: "https://api.openai.com/v1/vector_stores",
    expectedByIdUrl: "https://api.openai.com/v1/vector_stores/vs_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "clob.markets",
    plainFlag: "conditionId",
    legacyFlag: "paramsOrConditionIdOrSignal",
    sampleId: "cond_123",
    expectedDefaultUrl: "https://clob.polymarket.com/markets",
    expectedByIdUrl: "https://clob.polymarket.com/markets/cond_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "gamma.comments",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "comment_123",
    expectedDefaultUrl: "https://gamma-api.polymarket.com/comments",
    expectedByIdUrl: "https://gamma-api.polymarket.com/comments/comment_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "gamma.events",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "event_123",
    expectedDefaultUrl: "https://gamma-api.polymarket.com/events",
    expectedByIdUrl: "https://gamma-api.polymarket.com/events/event_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "gamma.markets",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "market_123",
    expectedDefaultUrl: "https://gamma-api.polymarket.com/markets",
    expectedByIdUrl: "https://gamma-api.polymarket.com/markets/market_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "gamma.series",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "series_123",
    expectedDefaultUrl: "https://gamma-api.polymarket.com/series",
    expectedByIdUrl: "https://gamma-api.polymarket.com/series/series_123",
  },
  {
    provider: "polymarket",
    method: "GET",
    dotPath: "gamma.tags",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "tag_123",
    expectedDefaultUrl: "https://gamma-api.polymarket.com/tags",
    expectedByIdUrl: "https://gamma-api.polymarket.com/tags/tag_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.batches",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "batch_123",
    expectedDefaultUrl: "https://api.x.ai/v1/batches",
    expectedByIdUrl: "https://api.x.ai/v1/batches/batch_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "managementApi.v1.collections",
    plainFlag: "id",
    legacyFlag: "paramsOrIdOrSignal",
    sampleId: "col_123",
    expectedDefaultUrl: "https://management-api.x.ai/v1/collections",
    expectedByIdUrl: "https://management-api.x.ai/v1/collections/col_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "managementApi.v1.collections.documents",
    plainFlag: "fileId",
    legacyFlag: "paramsOrFileId",
    sampleId: "file_123",
    baseFlags: ["--collectionId", "col_1"],
    expectedDefaultUrl:
      "https://management-api.x.ai/v1/collections/col_1/documents",
    expectedByIdUrl:
      "https://management-api.x.ai/v1/collections/col_1/documents/file_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.customVoices",
    plainFlag: "voiceId",
    legacyFlag: "paramsOrVoiceIdOrSignal",
    sampleId: "voice_123",
    expectedDefaultUrl: "https://api.x.ai/v1/custom-voices",
    expectedByIdUrl: "https://api.x.ai/v1/custom-voices/voice_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.files",
    plainFlag: "fileId",
    legacyFlag: "paramsOrFileIdOrSignal",
    sampleId: "file_123",
    expectedDefaultUrl: "https://api.x.ai/v1/files",
    expectedByIdUrl: "https://api.x.ai/v1/files/file_123",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.imageGenerationModels",
    plainFlag: "modelId",
    legacyFlag: "modelIdOrSignal",
    sampleId: "grok-2-image",
    expectedDefaultUrl: "https://api.x.ai/v1/image-generation-models",
    expectedByIdUrl: "https://api.x.ai/v1/image-generation-models/grok-2-image",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.languageModels",
    plainFlag: "modelId",
    legacyFlag: "modelIdOrSignal",
    sampleId: "grok-4",
    expectedDefaultUrl: "https://api.x.ai/v1/language-models",
    expectedByIdUrl: "https://api.x.ai/v1/language-models/grok-4",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.models",
    plainFlag: "modelId",
    legacyFlag: "modelIdOrSignal",
    sampleId: "grok-4",
    expectedDefaultUrl: "https://api.x.ai/v1/models",
    expectedByIdUrl: "https://api.x.ai/v1/models/grok-4",
  },
  {
    provider: "xai",
    method: "GET",
    dotPath: "v1.videoGenerationModels",
    plainFlag: "modelId",
    legacyFlag: "modelIdOrSignal",
    sampleId: "grok-imagine-video",
    expectedDefaultUrl: "https://api.x.ai/v1/video-generation-models",
    expectedByIdUrl:
      "https://api.x.ai/v1/video-generation-models/grok-imagine-video",
  },
];

const OVERLOAD_ENV: Record<OverloadedRowCase["provider"], NodeJS.ProcessEnv> = {
  openai: OPENAI_ENV,
  polymarket: { HOME },
  xai: { HOME, XAI_API_KEY: "xai-test", XAI_MANAGEMENT_API_KEY: "xai-mgmt" },
};

function stubProvider(
  provider: OverloadedRowCase["provider"],
  recorded: Array<{ method: string; url: string }>
): InstantiatedProvider {
  const stubFetch: typeof fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    recorded.push({ method: (init?.method ?? "GET").toUpperCase(), url });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  if (provider === "openai") {
    return createOpenAi({
      apiKey: "sk-test",
      fetch: stubFetch,
    }) as unknown as InstantiatedProvider;
  }
  if (provider === "polymarket") {
    return createPolymarket({
      fetch: stubFetch,
    }) as unknown as InstantiatedProvider;
  }
  return createXai({
    apiKey: "xai-test",
    managementApiKey: "xai-mgmt",
    fetch: stubFetch,
  }) as unknown as InstantiatedProvider;
}

describe("overloaded collection/by-id rows (ac-c9kqo6)", () => {
  it("describes openai POST v1.chat.completions with the create URL and plain --id flag", async () => {
    const description = await describeEndpoint(
      "openai",
      "v1.chat.completions",
      { method: "POST", env: { HOME } }
    );
    expect(description.fullUrl).toBe(
      "https://api.openai.com/v1/chat/completions"
    );
    expect(description.pathParams).toEqual(["id"]);
  });

  it.each(OVERLOADED_ROWS)(
    "$provider $method $dotPath supports collection/create, plain --$plainFlag, and legacy --$legacyFlag",
    async (row) => {
      const recorded: Array<{ method: string; url: string }> = [];
      const instance = stubProvider(row.provider, recorded);
      const env = OVERLOAD_ENV[row.provider];
      const base = [
        row.dotPath,
        "--method",
        row.method,
        ...(row.baseFlags ?? []),
      ];

      // 1. Default (collection/create) form
      const defaultArgv = row.defaultData
        ? [...base, "--data", row.defaultData]
        : base;
      const defaultExit = await runEndpoint(
        row.provider,
        defaultArgv,
        capture().writer,
        options(instance, env)
      );
      expect(defaultExit).toBe(0);
      expect(recorded.at(-1)).toEqual({
        method: row.method,
        url: row.expectedDefaultUrl,
      });

      // 2. By-id form with plain flag
      const plainArgv = [
        ...base,
        `--${row.plainFlag}`,
        row.sampleId,
        ...(row.byIdData ? ["--data", row.byIdData] : []),
      ];
      const plainExit = await runEndpoint(
        row.provider,
        plainArgv,
        capture().writer,
        options(instance, env)
      );
      expect(plainExit).toBe(0);
      expect(recorded.at(-1)).toEqual({
        method: row.method,
        url: row.expectedByIdUrl,
      });

      // 3. By-id form with legacy internal overload alias
      const legacyArgv = [
        ...base,
        `--${row.legacyFlag}`,
        row.sampleId,
        ...(row.byIdData ? ["--data", row.byIdData] : []),
      ];
      const legacyExit = await runEndpoint(
        row.provider,
        legacyArgv,
        capture().writer,
        options(instance, env)
      );
      expect(legacyExit).toBe(0);
      expect(recorded.at(-1)).toEqual({
        method: row.method,
        url: row.expectedByIdUrl,
      });

      // 4. Unknown flag hint advertises the plain flag, never the legacy alias
      const errCap = capture();
      const errExit = await runEndpoint(
        row.provider,
        [...base, "--bogusFlag", "x"],
        errCap.writer,
        options(instance, env)
      );
      expect(errExit).toBe(1);
      const hint = String(errorOf(errCap).hint);
      expect(hint).toContain(`--${row.plainFlag}`);
      expect(hint).not.toContain(`--${row.legacyFlag}`);
    }
  );
});

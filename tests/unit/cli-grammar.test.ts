import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { CatalogEntry } from "../../packages/cli/src/catalog";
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

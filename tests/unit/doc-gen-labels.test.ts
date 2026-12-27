import { Project } from "ts-morph";
import type { Node } from "ts-morph";
import { beforeAll, describe, expect, it } from "vitest";
import { createAlibaba } from "@apicity/alibaba";
import { createAnthropic } from "@apicity/anthropic";
import { createB2 } from "@apicity/b2";
import { createBinance } from "@apicity/binance";
import { createDoltHub } from "@apicity/dolthub";
import { createDropbox } from "@apicity/dropbox";
import { createElevenLabs } from "@apicity/elevenlabs";
import { createEndless } from "@apicity/endless";
import { createFal } from "@apicity/fal";
import { createFireworks } from "@apicity/fireworks";
import { createFreeMediaUpload } from "@apicity/free-media-upload";
import { createGoogle } from "@apicity/google";
import { createGoogleFlow } from "@apicity/googleflow";
import { createKie } from "@apicity/kie";
import { createKimiCoding } from "@apicity/kimicoding";
import { createMeta } from "@apicity/meta";
import { createOmkar } from "@apicity/omkar";
import { createOpenAi } from "@apicity/openai";
import { createOpenF1 } from "@apicity/openf1";
import { createOpenLigaDB } from "@apicity/openligadb";
import { createPolymarket } from "@apicity/polymarket";
import { createMachGen } from "@apicity/machgen";
import { createQuo } from "@apicity/quo";
import { createS3 } from "@apicity/s3";
import { createSimpleFunctions } from "@apicity/simplefunctions";
import { createTelegram } from "@apicity/telegram";
import { createTheSportsDB } from "@apicity/thesportsdb";
import { createTiktokCreativeCenter } from "@apicity/tiktok-creative-center";
import { createNunchux } from "@apicity/nunchux";
import { createAgnes } from "@apicity/agnes";
import { createBach } from "@apicity/bach";
import { createFirecrawl } from "@apicity/firecrawl";
import { createFlow2Api } from "@apicity/flow2api";
import { createWaveSpeed } from "@apicity/wavespeed";
import { createX } from "@apicity/x";
import { createXai } from "@apicity/xai";
import { createYouTube } from "@apicity/youtube";
import { createZaiCoding } from "@apicity/zaicoding";
import {
  loadProject,
  walkAllEndpoints,
} from "../../scripts/lib/endpoint-walk.mjs";
import {
  renderApiReference,
  renderProviderReadme,
  stringArguments,
  takesNoArgument,
} from "../../scripts/doc-gen.mjs";

interface WalkedEndpoint {
  provider: string;
  file: string;
  dotPath: string;
  fullDotPath: string;
  method: string | null;
  fullUrl: string | null;
  /** The walked function node; synthetic test sites leave it out. */
  leafNode?: Node;
}

/** Follows a snippet's `provider.a.b.c` call path on a provider instance. */
function resolveCallPath(root: unknown, call: string): unknown {
  return call
    .split(".")
    .slice(1)
    .reduce<unknown>(
      (node, key) =>
        node === null || node === undefined
          ? undefined
          : (node as Record<string, unknown>)[key],
      root
    );
}

describe("takesNoArgument", () => {
  const source = new Project({
    useInMemoryFileSystem: true,
  }).createSourceFile(
    "leaves.ts",
    [
      "async function none() {}",
      "async function signalOnly(signal?: AbortSignal) {}",
      "async function signalOrUndefined(signal?: AbortSignal | undefined) {}",
      "async function untypedSignal(signal?) {}",
      "async function requiredSignal(signal: AbortSignal) {}",
      "async function request(req: { id: string }, signal?: AbortSignal) {}",
      "async function optionalRequest(req = {}, signal?: AbortSignal) {}",
      "async function overloaded(modelIdOrSignal?: string | AbortSignal) {}",
      "async function callOptions(opts?: { signal?: AbortSignal }) {}",
      "const arrow = async (signal?: AbortSignal) => {};",
      'const helperBuilt = jsonBody("POST", "/v1/things", ThingSchema);',
    ].join("\n")
  );
  const fn = (name: string) => ({
    leafNode: source.getFunctionOrThrow(name),
  });
  const initializer = (name: string) => ({
    leafNode: source
      .getVariableDeclarationOrThrow(name)
      .getInitializerOrThrow(),
  });

  it("is true for a leaf that declares nothing but an optional signal", () => {
    expect(takesNoArgument(fn("none"))).toBe(true);
    expect(takesNoArgument(fn("signalOnly"))).toBe(true);
    expect(takesNoArgument(fn("signalOrUndefined"))).toBe(true);
    expect(takesNoArgument(fn("untypedSignal"))).toBe(true);
    expect(takesNoArgument(initializer("arrow"))).toBe(true);
  });

  it("is false for a leaf that takes any other argument", () => {
    // A required signal must be passed. A union that merely includes the
    // signal is a real input (the `isSignalParam` rule of
    // scripts/gen-call-shapes.mjs), and so are a call-options object and an
    // optional request.
    expect(takesNoArgument(fn("requiredSignal"))).toBe(false);
    expect(takesNoArgument(fn("request"))).toBe(false);
    expect(takesNoArgument(fn("optionalRequest"))).toBe(false);
    expect(takesNoArgument(fn("overloaded"))).toBe(false);
    expect(takesNoArgument(fn("callOptions"))).toBe(false);
  });
});

describe("stringArguments", () => {
  const source = new Project({
    useInMemoryFileSystem: true,
  }).createSourceFile(
    "leaves.ts",
    [
      "async function taskLookup(taskId: string, signal?: AbortSignal) {}",
      "async function twoIds(accountId: string, jobID: string) {}",
      "async function plainId(id: string) {}",
      "async function none(signal?: AbortSignal) {}",
      "async function request(req: { id: string }, signal?: AbortSignal) {}",
      "async function idAndBody(id: string, req: { n: number }) {}",
      "async function optionalId(id?: string) {}",
      'async function defaultedId(id = "x") {}',
      "async function untypedId(id) {}",
      "async function restIds(...ids: string[]) {}",
      "async function idOrSignal(id: string | AbortSignal) {}",
      "async function requiredSignal(id: string, signal: AbortSignal) {}",
      "async function signalFirst(signal?: AbortSignal, id: string) {}",
      "const arrow = async (requestId: string, signal?: AbortSignal) => {};",
      'const helperBuilt = jsonBody("POST", "/v1/things", ThingSchema);',
    ].join("\n")
  );
  const fn = (name: string) => ({
    leafNode: source.getFunctionOrThrow(name),
  });

  it("is null for a leaf that takes anything but required strings", () => {
    expect(stringArguments(fn("none"))).toBeNull();
    expect(stringArguments(fn("request"))).toBeNull();
    expect(stringArguments(fn("idAndBody"))).toBeNull();
    expect(stringArguments(fn("optionalId"))).toBeNull();
    expect(stringArguments(fn("defaultedId"))).toBeNull();
    expect(stringArguments(fn("untypedId"))).toBeNull();
    expect(stringArguments(fn("restIds"))).toBeNull();
    expect(stringArguments(fn("idOrSignal"))).toBeNull();
    expect(stringArguments(fn("requiredSignal"))).toBeNull();
    expect(stringArguments(fn("signalFirst"))).toBeNull();
  });
});

describe("kie usage snippets name a callable path", () => {
  let kieReadme: string;

  beforeAll(async () => {
    const project = loadProject(["kie"]);
    const endpoints: WalkedEndpoint[] = [];
    for await (const ep of walkAllEndpoints(project)) {
      endpoints.push(ep as WalkedEndpoint);
    }
    kieReadme = renderApiReference("kie", endpoints).text;
  }, 120_000);

  it("prints the responses.ts leaves with their post segment", () => {
    for (const root of ["api", "codex", "grok", "openai", "xai"]) {
      expect(kieReadme).toContain(
        `<b><code>kie.post.${root}.v1.responses</code></b>`
      );
      expect(kieReadme).toContain(
        `const res = await kie.post.${root}.v1.responses({ /* ... */ });`
      );
    }
    expect(kieReadme).not.toMatch(
      /\bkie\.(api|codex|grok|openai|xai)\.v1\.responses\b/
    );
  });

  it("prints a bare call for the leaves that take no argument", () => {
    expect(kieReadme).toContain(
      "const res = await kie.get.openai.v1.models();"
    );
    expect(kieReadme).toContain("const res = await kie.get.xai.v1.models();");
    expect(kieReadme).toContain(
      "const res = await kie.get.api.v1.chat.credit();"
    );
    // An optional request (`req = {}`) is still an argument.
    expect(kieReadme).toContain(
      "const res = await kie.get.api.v1.models({ /* ... */ });"
    );
  });
});

describe("usage snippets name a callable path", () => {
  let falReadme: string;

  beforeAll(async () => {
    const project = loadProject(["fal"]);
    const endpoints: WalkedEndpoint[] = [];
    for await (const ep of walkAllEndpoints(project)) {
      endpoints.push(ep as WalkedEndpoint);
    }
    falReadme = renderApiReference("fal", endpoints).text;
  }, 120_000);

  const renderFalApiReference = (): string => falReadme;

  // The rendered snippet is copy-pasteable source. `ep.dotPath` is the display
  // label, which drops `run`/`stream`/`ws` segments, so every fal endpoint under
  // the `run` namespace rendered a path that does not compile — `FalProvider`
  // exposes only `run`, with no top-level `alibaba` (ac-5xsd5z).
  it("restores the run namespace for fal endpoints", () => {
    const readme = renderFalApiReference();
    expect(readme).toContain(
      "const res = await fal.run.alibaba.wan3p0.textToVideo({ /* ... */ });"
    );
    expect(readme).not.toContain(
      "const res = await fal.alibaba.wan3p0.textToVideo({ /* ... */ });"
    );
  });

  it("leaves the collapsed label in the summary heading", () => {
    // Only the snippet is corrected; the heading stays collapsed.
    expect(renderFalApiReference()).toContain(
      "<b><code>fal.alibaba.wan3p0.textToVideo</code></b>"
    );
  });

  it("never renders a bare fal.<vendor> snippet", () => {
    const snippets = [
      ...renderFalApiReference().matchAll(/const res = await (fal\.[\w.]+)\(/g),
    ].map((match) => match[1]);
    expect(snippets.length).toBeGreaterThan(0);
    // Every fal call must enter through a real top-level `FalProvider` key.
    // A vendor segment in first position is the ac-5xsd5z defect: those live
    // under `run`, never on the provider root.
    const VENDOR_SEGMENTS = new Set([
      "alibaba",
      "blackforestlabs",
      "bytedance",
      "falAi",
      "google",
      "minimax",
      "wan",
      "xai",
    ]);
    const offenders = snippets.filter((call) =>
      VENDOR_SEGMENTS.has(call.split(".")[1])
    );
    expect(offenders).toEqual([]);
  });

  it("does not double a namespace the label already carries", () => {
    // `post.stream.v1.serverless.logs.stream` already names `stream`; the
    // restoration must not prepend a second one.
    expect(renderFalApiReference()).not.toContain("fal.stream.post.stream.");
  });
});

// One real factory per provider that ships a generated README. `cost` has no
// endpoint surface. Options differ by provider; the cast only satisfies the
// constructors. Nothing in this describe calls an endpoint.
const PROVIDER_FACTORIES = {
  alibaba: createAlibaba,
  anthropic: createAnthropic,
  b2: createB2,
  binance: createBinance,
  dolthub: createDoltHub,
  dropbox: createDropbox,
  elevenlabs: createElevenLabs,
  endless: createEndless,
  fal: createFal,
  fireworks: createFireworks,
  "free-media-upload": createFreeMediaUpload,
  google: createGoogle,
  googleflow: createGoogleFlow,
  kie: createKie,
  kimicoding: createKimiCoding,
  meta: createMeta,
  omkar: createOmkar,
  openai: createOpenAi,
  openf1: createOpenF1,
  openligadb: createOpenLigaDB,
  polymarket: createPolymarket,
  machgen: createMachGen,
  quo: createQuo,
  s3: createS3,
  simplefunctions: createSimpleFunctions,
  telegram: createTelegram,
  thesportsdb: createTheSportsDB,
  "tiktok-creative-center": createTiktokCreativeCenter,
  wavespeed: createWaveSpeed,
  nunchux: createNunchux,
  agnes: createAgnes,
  bach: createBach,
  firecrawl: createFirecrawl,
  flow2api: createFlow2Api,
  x: createX,
  xai: createXai,
  youtube: createYouTube,
  zaicoding: createZaiCoding,
} as const;

const SNIPPET_PROBE_OPTS = {
  apiKey: "doc-gen-snippet-probe",
  token: "doc-gen-snippet-probe",
  botToken: "123456:doc-gen-snippet-probe",
  accessToken: "doc-gen-snippet-probe",
  accessKeyId: "AKIAPROBE",
  secretAccessKey: "doc-gen-snippet-probe",
  region: "us-east-1",
  endpoint: "https://example.invalid",
  bucket: "probe",
};

type ProviderName = keyof typeof PROVIDER_FACTORIES;

function providerInstance(provider: ProviderName): unknown {
  const factory = PROVIDER_FACTORIES[provider] as (
    opts: typeof SNIPPET_PROBE_OPTS
  ) => unknown;
  return factory(SNIPPET_PROBE_OPTS);
}

describe("usage snippets name a function on every provider factory", () => {
  let rendered: Map<string, string>;

  beforeAll(async () => {
    const project = loadProject();
    const byProvider = new Map<string, WalkedEndpoint[]>();
    for await (const ep of walkAllEndpoints(project)) {
      const endpoint = ep as WalkedEndpoint;
      const list = byProvider.get(endpoint.provider) ?? [];
      list.push(endpoint);
      byProvider.set(endpoint.provider, list);
    }
    rendered = new Map(
      [...byProvider.entries()].map(([provider, endpoints]) => [
        provider,
        renderApiReference(provider, endpoints).text,
      ])
    );
  }, 300_000);

  it("restores the verb on a verb-only factory and the leaf on a namespace", () => {
    const openai = rendered.get("openai") ?? "";
    expect(openai).toContain("<b><code>openai.v1.audio.speech</code></b>");
    expect(openai).toContain(
      "const res = await openai.post.v1.audio.speech({ /* ... */ });"
    );
    expect(openai).not.toContain(
      "const res = await openai.v1.audio.speech({ /* ... */ });"
    );

    const fireworks = rendered.get("fireworks") ?? "";
    expect(fireworks).toContain(
      "const res = await fireworks.inference.v1.accounts.apiKeys.delete("
    );
    const youtube = rendered.get("youtube") ?? "";
    expect(youtube).toContain(
      "const res = await youtube.transcripts.get({ /* ... */ });"
    );
    const fal = rendered.get("fal") ?? "";
    expect(fal).toContain(
      "const res = await fal.v1.serverless.logs.stream({ /* ... */ });"
    );
    const falWsBlock = fal.match(
      /<details>\n<summary><code>WS<\/code> <b><code>fal\.microsoft\.maiTranscribe2Streaming\.realtime<\/code><\/b><\/summary>[\s\S]*?<\/details>/
    )?.[0];
    expect(falWsBlock).toBeDefined();
    expect(falWsBlock).toContain(
      "<code>WS wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime</code>"
    );
    expect(falWsBlock).toContain("Cost tier: <code>expensive</code>");
    expect(falWsBlock).toContain(
      "const res = await fal.ws.microsoft.maiTranscribe2Streaming.realtime({ /* ... */ });"
    );

    const xai = rendered.get("xai") ?? "";
    const xaiWsBlock = xai.match(
      /<details>\n<summary><code>WS<\/code> <b><code>xai\.v1\.stt<\/code><\/b><\/summary>[\s\S]*?<\/details>/
    )?.[0];
    expect(xaiWsBlock).toBeDefined();
    expect(xaiWsBlock).toContain("<code>WS wss://api.x.ai/v1/stt</code>");
    expect(xaiWsBlock).toContain("Cost tier: <code>expensive</code>");
    expect(xaiWsBlock).toContain(
      "const res = await xai.ws.v1.stt({ /* ... */ });"
    );

    const elevenlabs = rendered.get("elevenlabs") ?? "";
    const elevenlabsWsBlock = elevenlabs.match(
      /<details>\n<summary><code>WS<\/code> <b><code>elevenlabs\.v1\.speechToText\.realtime<\/code><\/b><\/summary>[\s\S]*?<\/details>/
    )?.[0];
    expect(elevenlabsWsBlock).toBeDefined();
    expect(elevenlabsWsBlock).toContain(
      "<code>WS wss://api.elevenlabs.io/v1/speech-to-text/realtime</code>"
    );
    expect(elevenlabsWsBlock).toContain("Cost tier: <code>expensive</code>");
    expect(elevenlabsWsBlock).toContain(
      "const res = await elevenlabs.ws.v1.speechToText.realtime({ /* ... */ });"
    );
  });
});

/** The code block of a README's `## Middleware` section, if it has one. */
function middlewareSample(readme: string): string | undefined {
  return /^## Middleware\n\n```typescript\n([\s\S]*?)^```$/m.exec(readme)?.[1];
}

describe("Middleware samples name a function on their provider", () => {
  // The sample is copy-pasteable source, so its package must export
  // `withRetry` and the call it wraps must be a function on the factory.
  // Before ac-dghndy the generic `get.v1.models` was not one on nine
  // providers, and five providers had no `withRetry` to import. The section
  // does not depend on endpoints, so each README renders without a walk.
  it("imports withRetry from its package and wraps a function", async () => {
    const misses: string[] = [];
    let samples = 0;
    for (const provider of Object.keys(PROVIDER_FACTORIES) as ProviderName[]) {
      const { readme } = await renderProviderReadme(provider, new Map());
      const sample = middlewareSample(readme);
      if (sample === undefined) {
        if (readme.includes("## Middleware")) {
          misses.push(`${provider}: unparsed Middleware section`);
        }
        continue;
      }
      samples += 1;
      const imported = /^import \{ (\w+), withRetry \} from "([^"]+)";$/m.exec(
        sample
      );
      const client = /^const (\w+) = (\w+)\(/m.exec(sample);
      const wrapped = /^const \w+ = withRetry\(((\w+)\.[\w.]+), /m.exec(sample);
      if (!imported || !client || !wrapped) {
        misses.push(`${provider}: unparsed Middleware sample`);
        continue;
      }
      const [, factory, pkg] = imported;
      const mod = (await import(pkg)) as Record<string, unknown>;
      if (mod[factory] !== PROVIDER_FACTORIES[provider]) {
        misses.push(`${provider}: ${pkg} exports no ${factory}`);
      }
      if (typeof mod.withRetry !== "function") {
        misses.push(`${provider}: ${pkg} exports no withRetry`);
      }
      if (client[2] !== factory || wrapped[2] !== client[1]) {
        misses.push(`${provider}: ${wrapped[1]} is not on ${client[1]}`);
      }
      const resolved = resolveCallPath(providerInstance(provider), wrapped[1]);
      if (typeof resolved !== "function") {
        misses.push(`${provider}: ${typeof resolved} ${wrapped[1]}`);
      }
    }
    expect(samples).toBeGreaterThan(0);
    expect(misses).toEqual([]);
  });
});

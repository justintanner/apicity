// Map provider name (matches column 1 of scripts/endpoint-docs.tsv) to the
// metadata needed to instantiate it: which env var holds the credential, what
// option key the factory expects, and the dynamic-import specifier.
//
// Keeping factory imports dynamic means a missing provider package doesn't
// crash the server — that provider just gets skipped.

import { loadCostHelpers } from "./cost.js";
import type { PayGateReplayStore } from "./paygate-ledger.js";

export interface ProviderSpec {
  envVar: string;
  optionKey:
    | "apiKey"
    | "apiToken"
    | "accessKeyId"
    | "accessToken"
    | "botToken"
    | "oauthToken";
  importPath: string;
  factoryName: string;
  // Secret-backed env vars (beyond `envVar`) this provider needs resolved.
  // Used by providers like polymarket whose factory takes a credential bundle
  // rather than a single `optionKey` value.
  extraEnvVars?: string[];
  // Existing factory settings resolved only when explicitly given as op://
  // references. Not required credentials or vault-convention item names.
  settingsEnvVars?: string[];
}

// Polymarket's CLOB trading factory takes a secret-backed credential bundle,
// not a single key. Public settings such as POLYMARKET_SIGNATURE_TYPE must be
// supplied separately through the environment or an env file.
export const POLYMARKET_ENV_VARS = [
  "POLYMARKET_CLOB_API_KEY",
  "POLYMARKET_CLOB_API_SECRET",
  "POLYMARKET_CLOB_API_PASSPHRASE",
  "POLYMARKET_ADDRESS",
  "POLYMARKET_PRIVATE_KEY",
  "POLYMARKET_FUNDER_ADDRESS",
];

export const S3_ENV_VARS = ["S3_SECRET_ACCESS_KEY"];
export const B2_ENV_VARS = ["B2_SECRET_ACCESS_KEY", "B2_REGION"];

const POLYMARKET_SIGNATURE_TYPES = ["0", "1", "2", "3"] as const;

export function polymarketOptionsFromEnv(
  env: NodeJS.ProcessEnv = process.env
): Record<string, unknown> {
  const signatureType = env.POLYMARKET_SIGNATURE_TYPE;
  const hasCredentials = POLYMARKET_ENV_VARS.some(
    (envVar) => env[envVar] !== undefined && env[envVar] !== ""
  );

  if (!signatureType) {
    if (hasCredentials) {
      throw new Error(
        "POLYMARKET_SIGNATURE_TYPE is required when Polymarket credentials " +
          "are configured."
      );
    }
  } else if (
    !POLYMARKET_SIGNATURE_TYPES.includes(
      signatureType as (typeof POLYMARKET_SIGNATURE_TYPES)[number]
    )
  ) {
    throw new Error("POLYMARKET_SIGNATURE_TYPE must be one of 0, 1, 2, or 3.");
  }

  return {
    clobApiKey: env.POLYMARKET_CLOB_API_KEY,
    clobApiSecret: env.POLYMARKET_CLOB_API_SECRET,
    clobApiPassphrase: env.POLYMARKET_CLOB_API_PASSPHRASE,
    clobAddress: env.POLYMARKET_ADDRESS,
    clobPrivateKey: env.POLYMARKET_PRIVATE_KEY,
    clobFunderAddress: env.POLYMARKET_FUNDER_ADDRESS,
    clobSignatureType: signatureType ? Number(signatureType) : undefined,
  };
}

let providersWithPaidEndpointsPromise: Promise<Set<string>> | undefined;

async function providerHasPaidEndpoint(name: string): Promise<boolean> {
  providersWithPaidEndpointsPromise ??= loadCostHelpers().then(
    ({ PAID_ENDPOINTS }) =>
      new Set(PAID_ENDPOINTS.map((entry) => entry.key.provider))
  );
  return (await providersWithPaidEndpointsPromise).has(name);
}

export const PROVIDERS: Record<string, ProviderSpec> = {
  openai: {
    envVar: "OPENAI_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/openai",
    factoryName: "createOpenAi",
  },
  xai: {
    envVar: "XAI_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/xai",
    factoryName: "createXai",
  },
  anthropic: {
    envVar: "ANTHROPIC_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/anthropic",
    factoryName: "createAnthropic",
  },
  fireworks: {
    envVar: "FIREWORKS_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/fireworks",
    factoryName: "createFireworks",
  },
  fal: {
    envVar: "FAL_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/fal",
    factoryName: "createFal",
  },
  google: {
    envVar: "GOOGLE_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/google",
    factoryName: "createGoogle",
  },
  googleflow: {
    envVar: "GOOGLE_FLOW_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/googleflow",
    factoryName: "createGoogleFlow",
  },
  dolthub: {
    envVar: "DOLTHUB_API_KEY",
    optionKey: "apiToken",
    importPath: "@apicity/dolthub",
    factoryName: "createDoltHub",
  },
  dropbox: {
    envVar: "DROPBOX_OAUTH_TOKEN",
    optionKey: "oauthToken",
    importPath: "@apicity/dropbox",
    factoryName: "createDropbox",
  },
  simplefunctions: {
    envVar: "SIMPLEFUNCTIONS_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/simplefunctions",
    factoryName: "createSimpleFunctions",
  },
  kie: {
    envVar: "KIE_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/kie",
    factoryName: "createKie",
  },
  kimicoding: {
    envVar: "KIMI_CODING_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/kimicoding",
    factoryName: "createKimiCoding",
  },
  alibaba: {
    envVar: "DASHSCOPE_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/alibaba",
    factoryName: "createAlibaba",
  },
  zaicoding: {
    envVar: "ZAI_CODING_PLAN_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/zaicoding",
    factoryName: "createZaiCoding",
  },
  binance: {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/binance",
    factoryName: "createBinance",
  },
  openligadb: {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/openligadb",
    factoryName: "createOpenLigaDB",
  },
  openf1: {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/openf1",
    factoryName: "createOpenF1",
  },
  endless: {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/endless",
    factoryName: "createEndless",
  },
  "tiktok-creative-center": {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/tiktok-creative-center",
    factoryName: "createTiktokCreativeCenter",
  },
  elevenlabs: {
    envVar: "ELEVENLABS_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/elevenlabs",
    factoryName: "createElevenLabs",
  },
  s3: {
    envVar: "S3_ACCESS_KEY_ID",
    optionKey: "accessKeyId",
    importPath: "@apicity/s3",
    factoryName: "createS3",
    extraEnvVars: S3_ENV_VARS,
    settingsEnvVars: ["S3_REGION", "S3_ENDPOINT"],
  },
  b2: {
    envVar: "B2_ACCESS_KEY_ID",
    optionKey: "accessKeyId",
    importPath: "@apicity/b2",
    factoryName: "createB2",
    extraEnvVars: B2_ENV_VARS,
    settingsEnvVars: ["B2_ENDPOINT"],
  },
  x: {
    envVar: "X_ACCESS_TOKEN",
    optionKey: "accessToken",
    importPath: "@apicity/x",
    factoryName: "createX",
  },
  meta: {
    envVar: "IG_ACCESS_TOKEN",
    optionKey: "accessToken",
    importPath: "@apicity/meta",
    factoryName: "createMeta",
  },
  // Public Gamma/Data/CLOB market-data endpoints need no credential; the CLOB
  // trading/account endpoints use the bundle in `extraEnvVars`, resolved from
  // the secret store and passed to the factory in `instantiateProvider`.
  polymarket: {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/polymarket",
    factoryName: "createPolymarket",
    extraEnvVars: POLYMARKET_ENV_VARS,
    settingsEnvVars: ["POLYMARKET_SIGNATURE_TYPE"],
  },
  // free needs no credential — handled specially in registry.ts
  "free-media-upload": {
    envVar: "",
    optionKey: "apiKey",
    importPath: "@apicity/free-media-upload",
    factoryName: "createFreeMediaUpload",
  },
  youtube: {
    envVar: "YOUTUBE_ACCESS_TOKEN",
    optionKey: "accessToken",
    importPath: "@apicity/youtube",
    factoryName: "createYouTube",
  },
  telegram: {
    envVar: "TELEGRAM_BOT_KEY",
    optionKey: "botToken",
    importPath: "@apicity/telegram",
    factoryName: "createTelegram",
  },
  machgen: {
    envVar: "MACHGEN_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/machgen",
    factoryName: "createMachGen",
  },
  quo: {
    envVar: "QUO_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/quo",
    factoryName: "createQuo",
  },
  omkar: {
    envVar: "OMKAR_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/omkar",
    factoryName: "createOmkar",
  },
  nunchux: {
    envVar: "NUNCHUX_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/nunchux",
    factoryName: "createNunchux",
  },
  wavespeed: {
    envVar: "WAVESPEED_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/wavespeed",
    factoryName: "createWaveSpeed",
  },
  agnes: {
    envVar: "AGNES_AI_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/agnes",
    factoryName: "createAgnes",
  },
  bach: {
    envVar: "BACH_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/bach",
    factoryName: "createBach",
  },
  firecrawl: {
    envVar: "FIRECRAWL_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/firecrawl",
    factoryName: "createFirecrawl",
  },
  // A self-hosted server with no fixed host: FLOW2API_BASE_URL names its
  // origin (passed as `baseURL` in `instantiateProvider`; `--base-url` wins).
  flow2api: {
    envVar: "FLOW2API_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/flow2api",
    factoryName: "createFlow2Api",
    settingsEnvVars: ["FLOW2API_BASE_URL"],
  },
  thesportsdb: {
    envVar: "THESPORTSDB_API_KEY",
    optionKey: "apiKey",
    importPath: "@apicity/thesportsdb",
    factoryName: "createTheSportsDB",
  },
};

/**
 * Providers whose factory answers without a credential even though
 * `ProviderSpec.envVar` names one: their keyless endpoints keep working and
 * the rest fail at call time with the provider's own error.
 * `instantiateProvider` exempts exactly these three.
 */
const CREDENTIAL_OPTIONAL = new Set([
  "youtube",
  "simplefunctions",
  "thesportsdb",
]);

/**
 * Does this provider build without any of its variables? True for the three
 * above and for every provider whose `envVar` is empty: polymarket, whose
 * public market data needs none of its trading bundle, and the six that
 * read no credential at all. `isProviderConfigured` and the vault convention
 * both ask this, so discovery and the call path agree (ac-rdvquu).
 */
export function isCredentialOptional(name: string): boolean {
  const spec = PROVIDERS[name];
  if (!spec) return false;
  return spec.envVar === "" || CREDENTIAL_OPTIONAL.has(name);
}

export type InstantiatedProvider = Record<string, unknown>;

/**
 * Factory options the caller passes through from `--base-url` / `--timeout`.
 *
 * They are merged only when given: factory support is not uniform (plan F-5 —
 * four factories read a base URL, six read a timeout), and a factory that
 * reads neither rejects or ignores the option on its own terms, which is the
 * message the caller should see rather than one this layer invents.
 */
export interface ProviderOverrides {
  baseURL?: string;
  timeout?: number;
  fetch?: typeof globalThis.fetch;
  replayStore?: PayGateReplayStore;
}

/**
 * Merge the overrides into one factory's options object.
 *
 * `baseURL` is the spelling every factory that reads one uses, except
 * zaicoding's `baseUrl` (F-5). Passing the name the addressed factory declares
 * is what makes `--base-url` reach it instead of being dropped in silence.
 */
function withOverrides(
  name: string,
  opts: Record<string, unknown>,
  overrides?: ProviderOverrides
): Record<string, unknown> {
  if (!overrides) return opts;
  if (overrides.baseURL !== undefined) {
    opts[name === "zaicoding" ? "baseUrl" : "baseURL"] = overrides.baseURL;
  }
  if (overrides.timeout !== undefined) opts.timeout = overrides.timeout;
  if (overrides.fetch !== undefined) opts.fetch = overrides.fetch;
  return opts;
}

export async function instantiateProvider(
  name: string,
  spec: ProviderSpec,
  paygateSecret?: string,
  overrides?: ProviderOverrides
): Promise<InstantiatedProvider | null> {
  const polymarketOptions =
    name === "polymarket" ? polymarketOptionsFromEnv() : undefined;
  const mod = (await import(spec.importPath)) as Record<string, unknown>;
  const factory = mod[spec.factoryName];
  if (typeof factory !== "function") {
    throw new Error(
      `Expected ${spec.importPath} to export function "${spec.factoryName}"`
    );
  }
  if (name === "free-media-upload") {
    // The only factory that takes no credential at all; it still reads
    // `timeout`, so it is called bare unless an override was given.
    if (!overrides) return (factory as () => InstantiatedProvider)();
    return (factory as (opts: Record<string, unknown>) => InstantiatedProvider)(
      withOverrides(name, {}, overrides)
    );
  }
  if (name === "polymarket") {
    // Always instantiate: read-only market data works with no creds, and the
    // trading endpoints pick up the wallet/credential bundle when present.
    return (factory as (opts: Record<string, unknown>) => InstantiatedProvider)(
      withOverrides(
        name,
        { ...(polymarketOptions as Record<string, unknown>) },
        overrides
      )
    );
  }
  if (name === "s3") {
    const accessKeyId = process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
    if (!accessKeyId || !secretAccessKey) return null;
    return (factory as (opts: Record<string, unknown>) => InstantiatedProvider)(
      withOverrides(
        name,
        {
          accessKeyId,
          secretAccessKey,
          region: process.env.S3_REGION ?? "us-east-1",
          endpoint: process.env.S3_ENDPOINT,
        },
        overrides
      )
    );
  }
  if (name === "b2") {
    const accessKeyId = process.env.B2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.B2_SECRET_ACCESS_KEY;
    const region = process.env.B2_REGION;
    if (!accessKeyId || !secretAccessKey || !region) return null;
    return (factory as (opts: Record<string, unknown>) => InstantiatedProvider)(
      withOverrides(
        name,
        {
          accessKeyId,
          secretAccessKey,
          region,
          endpoint: process.env.B2_ENDPOINT,
        },
        overrides
      )
    );
  }
  const credential = spec.envVar ? process.env[spec.envVar] : undefined;
  if (!credential && spec.envVar && !CREDENTIAL_OPTIONAL.has(name)) {
    return null;
  }
  const opts: Record<string, unknown> = {};
  if (credential) opts[spec.optionKey] = credential;
  if (name === "google" && process.env.GOOGLE_OAUTH_TOKEN) {
    opts.oauthToken = process.env.GOOGLE_OAUTH_TOKEN;
  }
  // Flow2API is self-hosted; without the setting the factory falls back to
  // upstream's default origin, http://localhost:8000.
  if (name === "flow2api" && process.env.FLOW2API_BASE_URL) {
    opts.baseURL = process.env.FLOW2API_BASE_URL;
  }
  // The CLI is the code client: it holds the shared secret to *verify* OTPs,
  // but never mints them. The secret arms the gate; without one, paid
  // endpoints dispatch like free ones. Once armed, a human mints an OTP
  // out-of-band and the caller passes it as `--otp <token>`, so the AI cannot
  // self-approve.
  if (paygateSecret && (await providerHasPaidEndpoint(name))) {
    opts.paygate = overrides?.replayStore
      ? { secret: paygateSecret, replayStore: overrides.replayStore }
      : { secret: paygateSecret };
  }
  return (factory as (opts: Record<string, unknown>) => InstantiatedProvider)(
    withOverrides(name, opts, overrides)
  );
}

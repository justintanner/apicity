const COST_PACKAGE: string = "@apicity/cost";

export interface CostPaidEndpointEntry {
  key: {
    provider: string;
    method: string;
    dotPath: string;
  };
}

export interface FrontierHelperEndpoint {
  provider: string;
  dotPath: string;
  modelId?: string;
  adapter?: string;
  note?: string;
  transport?: "http" | "websocket";
}

export interface FrontierHelperEntry {
  rank: number;
  model: string;
  creator: string;
  score: number;
  /** Elo boards only. */
  elo?: number;
  endpoints: FrontierHelperEndpoint[];
}

export interface FrontierHelperMetric {
  key: "elo" | "wer" | "index";
  label: string;
  unit?: "%";
  higherIsBetter: boolean;
}

export interface FrontierHelperType {
  type: string;
  name: string;
  aliases: readonly string[];
  leaderboardId: string;
  sourceUrl: string;
  capturedOn: string;
  methodology: string;
  derived: boolean;
  metric: FrontierHelperMetric;
}

export type FrontierHelperPrice =
  | { unit: "dynamic" }
  | {
      unit: string;
      min: number;
      max: number;
      asOf: string;
      url: string;
    }
  | null;

export interface FrontierHelperRow {
  type: string;
  rank: number;
  model: string;
  creator: string;
  score: number;
  /** Elo boards only. */
  elo?: number;
  provider: string;
  dotPath: string;
  modelId?: string;
  adapter?: string;
  note?: string;
  transport?: "http" | "websocket";
  price: FrontierHelperPrice;
}

export interface CostHelperUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheWriteInputTokens?: number;
  cacheWrite1hInputTokens?: number;
  reasoningTokens?: number;
  audioInputTokens?: number;
  imageInputTokens?: number;
  cacheReadAudioInputTokens?: number;
  cacheReadImageInputTokens?: number;
  audioOutputTokens?: number;
  imageOutputTokens?: number;
  characters?: number;
  seconds?: number;
  images?: number;
  billableUnits?: number;
  credits?: number;
}

export type CostHelperBasis = "stated" | "derived" | "usage-only" | "none";

export interface CostHelperActual {
  model: string | null;
  usage: CostHelperUsage;
  statedUsd: number | null;
  statedListUsd: number | null;
  usd: number | null;
  basis: CostHelperBasis;
  settled: boolean;
  uncoveredCharge?: string;
  serviceTier?: string;
}

export interface CostHelperEstimate {
  usd: number;
  source?: string;
  warnings?: string[];
  status?: string;
}

export type CostHelperVerdict =
  | "match"
  | "over"
  | "under"
  | "no-estimate"
  | "no-actual"
  | "free";

export interface CostHelperComparison {
  estimateUsd: number | null;
  ratio: number | null;
  verdict: CostHelperVerdict;
}

export interface CostHelperTokenPricing {
  kind: "tokens";
  rate: {
    input: number;
    output: number;
    cacheRead?: number;
    cacheWrite5m?: number;
    cacheWrite1h?: number;
    cacheWrite?: number;
  };
  longContext?: unknown;
  modalityRates?: unknown;
  source: { asOf?: string };
}

export interface CostHelperHints {
  durationSeconds?: number;
}

export interface CostHelperUnitPricing {
  kind: "perUnit";
  unit: string;
  units: (
    payload: Record<string, unknown>,
    hints?: CostHelperHints
  ) => number | undefined;
  select: ReadonlyArray<{
    pick: (
      payload: Record<string, unknown>,
      hints?: CostHelperHints
    ) => string | undefined;
    required?: boolean;
  }>;
  rates: Record<string, number>;
  extra?: (
    payload: Record<string, unknown>,
    hints?: CostHelperHints
  ) => number | undefined;
  warn?: (
    payload: Record<string, unknown>,
    hints?: CostHelperHints
  ) => string[];
  source: { asOf?: string };
}

export type CostHelperPricing = CostHelperTokenPricing | CostHelperUnitPricing;

/** What `@apicity/cost` says one endpoint's call costs. */
export interface CostHelperBilling {
  kind: string;
  unit?: string;
  reason?: string;
}

export interface CostHelperBillingPolicy {
  match: { provider: string; method?: string; dotPath?: string };
  billing: CostHelperBilling;
}

export interface CostHelpers {
  PAID_ENDPOINTS: CostPaidEndpointEntry[];
  isPaidEndpoint: (
    provider: string,
    method: string,
    dotPath: string
  ) => boolean;
  dispatchGated: <T>(
    provider: string,
    method: string,
    dotPath: string,
    payload: unknown,
    approval: { otp: string } | undefined,
    dispatch: () => Promise<T>,
    config?: {
      secret: string;
      replayStore?: { has(jti: string): boolean; add(jti: string): void };
      now?: () => number;
    }
  ) => Promise<T>;
  canonicalHash: (value: unknown) => `sha256:${string}`;
  verifyGrant: (input: {
    token: string;
    secret: string;
    provider: string;
    nowSeconds?: number;
  }) =>
    | {
        ok: true;
        payload: {
          v: 1;
          jti: string;
          provider: string;
          iat: number;
          exp: number;
        };
      }
    | { ok: false; code: string; message: string };
  grantDirectory: (env?: NodeJS.ProcessEnv) => string;
  grantFileName: (provider: string) => string;
  ENDPOINT_BILLING: readonly CostHelperBillingPolicy[];
  endpointBilling: (
    provider: string,
    method: string,
    dotPath: string
  ) => CostHelperBilling;
  frontier: (
    type: string,
    options?: { provider?: string }
  ) => FrontierHelperRow[];
  formatFrontierPrice: (price: FrontierHelperPrice) => string;
  formatFrontierScore: (score: number, metric: FrontierHelperMetric) => string;
  FRONTIER_TYPES: FrontierHelperType[];
  /**
   * Snapshots, including models with an empty endpoint list.
   * `frontier()` returns mapped rows only, so the type table and the
   * unmapped footer read this.
   */
  FRONTIER: Record<string, { entries: FrontierHelperEntry[] }>;
}

export interface CostActualHelpers {
  extractActual: (exchange: object) => CostHelperActual;
  mergeActuals: (parts: readonly CostHelperActual[]) => CostHelperActual;
  compareCost: (
    estimate: CostHelperEstimate | null,
    actual: CostHelperActual,
    options?: { tolerance?: number }
  ) => CostHelperComparison;
  estimateEndpoint: (request: {
    endpoint?: string;
    baseURL?: string;
    provider: string;
    method: string;
    dotPath: string;
    payload?: Record<string, unknown>;
  }) => CostHelperEstimate;
  endpointBilling: (
    provider: string,
    method: string,
    dotPath: string
  ) => { kind: string };
  PRICING: Record<string, Record<string, CostHelperPricing | undefined>>;
  PRICING_AS_OF: string;
  ENDPOINT_PRICING_KEYS: Readonly<Record<string, string>>;
}

let costHelpersPromise: Promise<CostHelpers> | undefined;

export function loadCostHelpers(): Promise<CostHelpers> {
  costHelpersPromise ??= import(COST_PACKAGE).then((mod) => {
    const exports = mod as Record<string, unknown>;
    const paidEndpoints = exports.PAID_ENDPOINTS;
    const isPaidEndpoint = exports.isPaidEndpoint;
    const dispatchGated = exports.dispatchGated;
    const canonicalHash = exports.canonicalHash;
    const verifyGrant = exports.verifyGrant;
    const grantDirectory = exports.grantDirectory;
    const grantFileName = exports.grantFileName;
    const billingPolicies = exports.ENDPOINT_BILLING;
    const endpointBilling = exports.endpointBilling;
    const frontier = exports.frontier;
    const formatFrontierPrice = exports.formatFrontierPrice;
    const formatFrontierScore = exports.formatFrontierScore;
    const frontierTypes = exports.FRONTIER_TYPES;
    const frontierData = exports.FRONTIER;

    if (!Array.isArray(paidEndpoints)) {
      throw new Error(
        "Expected @apicity/cost to export PAID_ENDPOINTS as an array"
      );
    }
    if (typeof isPaidEndpoint !== "function") {
      throw new Error(
        "Expected @apicity/cost to export isPaidEndpoint as a function"
      );
    }
    if (typeof dispatchGated !== "function") {
      throw new Error(
        "Expected @apicity/cost to export dispatchGated as a function"
      );
    }
    if (typeof canonicalHash !== "function") {
      throw new Error(
        "Expected @apicity/cost to export canonicalHash as a function"
      );
    }
    if (typeof verifyGrant !== "function") {
      throw new Error(
        "Expected @apicity/cost to export verifyGrant as a function"
      );
    }
    if (typeof grantDirectory !== "function") {
      throw new Error(
        "Expected @apicity/cost to export grantDirectory as a function"
      );
    }
    if (typeof grantFileName !== "function") {
      throw new Error(
        "Expected @apicity/cost to export grantFileName as a function"
      );
    }
    if (!Array.isArray(billingPolicies)) {
      throw new Error(
        "Expected @apicity/cost to export ENDPOINT_BILLING as an array"
      );
    }
    if (typeof endpointBilling !== "function") {
      throw new Error(
        "Expected @apicity/cost to export endpointBilling as a function"
      );
    }
    if (typeof frontier !== "function") {
      throw new Error(
        "Expected @apicity/cost to export frontier as a function"
      );
    }
    if (typeof formatFrontierPrice !== "function") {
      throw new Error(
        "Expected @apicity/cost to export formatFrontierPrice as a function"
      );
    }
    if (typeof formatFrontierScore !== "function") {
      throw new Error(
        "Expected @apicity/cost to export formatFrontierScore as a function"
      );
    }
    if (!Array.isArray(frontierTypes)) {
      throw new Error(
        "Expected @apicity/cost to export FRONTIER_TYPES as an array"
      );
    }
    if (
      frontierData === null ||
      typeof frontierData !== "object" ||
      Array.isArray(frontierData)
    ) {
      throw new Error("Expected @apicity/cost to export FRONTIER as an object");
    }

    return {
      PAID_ENDPOINTS: paidEndpoints as CostPaidEndpointEntry[],
      isPaidEndpoint: isPaidEndpoint as CostHelpers["isPaidEndpoint"],
      dispatchGated: dispatchGated as CostHelpers["dispatchGated"],
      canonicalHash: canonicalHash as CostHelpers["canonicalHash"],
      verifyGrant: verifyGrant as CostHelpers["verifyGrant"],
      grantDirectory: grantDirectory as CostHelpers["grantDirectory"],
      grantFileName: grantFileName as CostHelpers["grantFileName"],
      ENDPOINT_BILLING: billingPolicies as CostHelpers["ENDPOINT_BILLING"],
      endpointBilling: endpointBilling as CostHelpers["endpointBilling"],
      frontier: frontier as CostHelpers["frontier"],
      formatFrontierPrice:
        formatFrontierPrice as CostHelpers["formatFrontierPrice"],
      formatFrontierScore:
        formatFrontierScore as CostHelpers["formatFrontierScore"],
      FRONTIER_TYPES: frontierTypes as CostHelpers["FRONTIER_TYPES"],
      FRONTIER: frontierData as CostHelpers["FRONTIER"],
    };
  });

  return costHelpersPromise;
}

let costActualHelpersPromise: Promise<CostActualHelpers> | undefined;

/**
 * What `har cost` needs, loaded apart from `loadCostHelpers` so that a report's
 * exports can never stop the paygate and discovery paths from loading.
 */
export function loadCostActualHelpers(): Promise<CostActualHelpers> {
  costActualHelpersPromise ??= import(COST_PACKAGE).then((mod) => {
    const exports = mod as Record<string, unknown>;
    for (const name of [
      "extractActual",
      "mergeActuals",
      "compareCost",
      "estimateEndpoint",
      "endpointBilling",
    ]) {
      if (typeof exports[name] !== "function") {
        throw new Error(
          `Expected @apicity/cost to export ${name} as a function`
        );
      }
    }
    for (const name of ["PRICING", "ENDPOINT_PRICING_KEYS"]) {
      const value = exports[name];
      if (value === null || typeof value !== "object") {
        throw new Error(
          `Expected @apicity/cost to export ${name} as an object`
        );
      }
    }
    if (typeof exports.PRICING_AS_OF !== "string") {
      throw new Error(
        "Expected @apicity/cost to export PRICING_AS_OF as a string"
      );
    }
    return exports as unknown as CostActualHelpers;
  });

  return costActualHelpersPromise;
}

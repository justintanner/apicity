import { CALL_SHAPES, callShapeKey, type CallShape } from "./call-shapes.js";
import {
  loadCostHelpers,
  type CostHelperBilling,
  type CostHelpers,
} from "./cost.js";
import {
  isProviderConfigured,
  readCredentialSources,
  type CredentialFlags,
  type CredentialSources,
} from "./credentials.js";
import { CliError } from "./errors.js";
import { loadTsv, type EndpointTsvRow } from "./registry.js";

/** Where the pay gate is enforced for an endpoint on an armed host. */
export type GateKind = "sdk" | "cli" | "none";

/**
 * One endpoint as `apicity commands` reports it. The CLI distinguishes URL
 * arguments, properties of the request object and arguments from `--data`.
 * Placeholders the provider fills or derives appear in none of the lists.
 */
export interface CatalogEntry {
  provider: string;
  dotPath: string;
  method: string;
  fullUrl: string;
  docsUrl: string;
  /** Positional arguments, in URL order. */
  pathParams: string[];
  /** Request-object properties that fill a URL placeholder. */
  requestParams: string[];
  /**
   * Arguments no URL placeholder names, each read from the `--data` property
   * of that name. Present only on a row that has one.
   */
  dataParams?: string[];
  /**
   * Say so before calling: the call bills, starts a charge that accrues, has
   * a charge nobody has priced, or sits behind the operator's pay gate.
   * `billing` and `gate` say which.
   */
  paid: boolean;
  /**
   * Once the operator arms the gate, calling this row requires an OTP.
   * Derived as equal to `paid`; `gate`, never `paid` or `gated`, decides how a
   * call binds its arguments.
   */
  gated: boolean;
  /** Where the gate is enforced (`"sdk"`, `"cli"`, or `"none"`). */
  gate: GateKind;
  /** Why the SDK gates a call the provider documents as free. */
  gateReason?: string;
  /** The kind of the reviewed billing record `@apicity/cost` holds. */
  billing: string;
  configured: boolean;
}

/**
 * The billing kinds that cost nothing at the call: a documented free call, a
 * poll billed on the submit it follows, and a flat plan with no marginal USD.
 * Every other kind reads as paid, and so does one this list has never heard
 * of: a new kind must be shown as billed until someone decides otherwise.
 */
const UNBILLED_KINDS: ReadonlySet<string> = new Set([
  "free",
  "followup",
  "subscription",
]);

export function isBilledKind(kind: string): boolean {
  return !UNBILLED_KINDS.has(kind);
}

/**
 * One lookup per row, without `endpointBilling`'s scan of every policy: the
 * catalog is built on each invocation, and 1,931 scans of 1,964 policies cost
 * about 45 ms where this index costs 3. An exact record is the most specific
 * one, so it is the answer `endpointBilling` gives; a row without one falls
 * back to that function, which fails closed.
 */
export function billingLookup(
  helpers: Pick<CostHelpers, "ENDPOINT_BILLING" | "endpointBilling">
): (provider: string, method: string, dotPath: string) => CostHelperBilling {
  const exact = new Map<string, CostHelperBilling>();
  for (const policy of helpers.ENDPOINT_BILLING) {
    const { provider, method, dotPath } = policy.match;
    if (method === undefined || dotPath === undefined) continue;
    const key = `${provider} ${method} ${dotPath}`;
    if (!exact.has(key)) exact.set(key, policy.billing);
  }
  return (provider, method, dotPath) =>
    exact.get(`${provider} ${method} ${dotPath}`) ??
    helpers.endpointBilling(provider, method, dotPath);
}

export interface LoadCatalogOptions {
  env?: NodeJS.ProcessEnv;
  /**
   * The credential flags on the command line. With `env` they locate the env
   * file whose literals and references count as configured.
   */
  flags?: CredentialFlags;
  /** Already-read sources, so a caller that needs them too reads them once. */
  sources?: CredentialSources;
}

/**
 * Every endpoint in `scripts/endpoint-docs.tsv`, in tsv order.
 *
 * This function imports no provider module and spawns nothing. It reads the
 * tsv, the generated call-shape table, the cost package and the env file,
 * which is what keeps `commands` and `providers` inside their timing budget:
 * loading 28 provider factories to list endpoint names would dominate the
 * command.
 */
export async function loadCatalog(
  options: LoadCatalogOptions = {}
): Promise<CatalogEntry[]> {
  const env = options.env ?? process.env;
  const sources = options.sources ?? readCredentialSources(env, options.flags);
  const rows = await loadTsv();
  const helpers = await loadCostHelpers();
  const billingFor = billingLookup(helpers);
  const configuredByProvider = new Map<string, boolean>();

  return rows.map((row) => {
    let configured = configuredByProvider.get(row.provider);
    if (configured === undefined) {
      configured = isProviderConfigured(row.provider, env, sources);
      configuredByProvider.set(row.provider, configured);
    }
    const shape = callShapeFor(row);
    const inRegistry = helpers.isPaidEndpoint(
      row.provider,
      row.method,
      row.dotPath
    );
    const { kind: billing, reason } = billingFor(
      row.provider,
      row.method,
      row.dotPath
    );
    const paid = inRegistry || isBilledKind(billing);
    const gated = paid;
    const gate: GateKind = inRegistry ? "sdk" : paid ? "cli" : "none";
    return {
      provider: row.provider,
      dotPath: row.dotPath,
      method: row.method,
      fullUrl: row.fullUrl,
      docsUrl: row.docsUrl,
      pathParams: shape ? shape.positional.map((p) => p.param) : [],
      requestParams: shape ? shape.fields.map((f) => f.property) : [],
      ...(shape?.arguments
        ? { dataParams: shape.arguments.map((a) => a.param) }
        : {}),
      paid,
      gated,
      gate,
      ...(inRegistry && billing === "free" ? { gateReason: reason } : {}),
      billing,
      configured,
    };
  });
}

/** The generated call shape for one row, or undefined when it has no placeholder. */
export function callShapeFor(row: EndpointTsvRow): CallShape | undefined {
  return CALL_SHAPES[callShapeKey(row.provider, row.method, row.dotPath)];
}

/**
 * Every entry at one `provider` + `dotPath`. Up to six methods can share a
 * dotPath (`v1.chat.completions` is GET, POST and DELETE), which is why
 * selection is two steps.
 */
export function findEntries(
  catalog: CatalogEntry[],
  provider: string,
  dotPath: string
): CatalogEntry[] {
  return catalog.filter(
    (entry) => entry.provider === provider && entry.dotPath === dotPath
  );
}

// Paths whose only method deletes something, although their name does not say
// so.
const UNSAID_DELETES = new Set([
  "fal v1.models.requests.payloads",
  "fireworks inference.v1.accounts.apiKeys",
  "simplefunctions api.dashboard2.marketWatch.panels",
  "simplefunctions api.portfolio.secrets",
  "simplefunctions api.thesis.positions",
  "simplefunctions api.thesis.strategies",
]);

/** Refuse to call one of those paths without `--method DELETE`. */
export function assertDeleteIsNamed(
  entry: CatalogEntry,
  method?: string
): void {
  const name = `${entry.provider} ${entry.dotPath}`;
  if (method !== undefined || !UNSAID_DELETES.has(name)) return;
  throw new CliError("ambiguous", `${name} only deletes`, {
    hint: "to do that, pass --method DELETE",
    meta: { methods: [entry.method] },
  });
}

/**
 * Narrow a dotPath's entries to the one to call.
 *
 * No `(provider, dotPath, method)` triple repeats in the tsv, so `--method`
 * always resolves an ambiguity; without it, a `WS` entry is chosen only when
 * the dotPath has no other entry (so adding a `WS` row beside an HTTP row does
 * not make an existing command ambiguous), while two HTTP methods remain
 * `ambiguous` rather than a silent pick.
 */
export function selectEntry(
  entries: CatalogEntry[],
  method?: string
): CatalogEntry {
  if (entries.length === 0) {
    throw new CliError("not_found", "no such endpoint", {
      hint: "run: apicity commands --provider <provider>",
    });
  }

  if (method !== undefined) {
    const wanted = method.toUpperCase();
    const match = entries.find((entry) => entry.method === wanted);
    if (!match) {
      throw new CliError(
        "not_found",
        `no ${wanted} endpoint at ${entries[0].provider} ${entries[0].dotPath}`,
        {
          hint: `available: ${entries.map((e) => e.method).join(", ")}`,
          meta: { methods: entries.map((e) => e.method) },
        }
      );
    }
    return match;
  }

  const nonWs = entries.filter((entry) => entry.method !== "WS");
  const candidates = nonWs.length > 0 ? nonWs : entries;

  if (candidates.length > 1) {
    throw new CliError(
      "ambiguous",
      `${entries[0].provider} ${entries[0].dotPath} has ${entries.length} methods`,
      {
        hint: `pass --method: ${entries.map((e) => e.method).join(", ")}`,
        meta: { methods: entries.map((e) => e.method) },
      }
    );
  }

  return candidates[0];
}

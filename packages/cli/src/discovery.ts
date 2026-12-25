import {
  callShapeFor,
  findEntries,
  loadCatalog,
  selectEntry,
  type CatalogEntry,
  type GateKind,
} from "./catalog.js";
import type { CallShape } from "./call-shapes.js";
import {
  loadCostHelpers,
  type FrontierHelperEntry,
  type FrontierHelperMetric,
  type FrontierHelperPrice,
} from "./cost.js";
import { createWriter, type CliWriter } from "./envelope.js";
import {
  isProviderConfigured,
  providerEnvVars,
  readCredentialSources,
  type CredentialFlags,
} from "./credentials.js";
import { CliError } from "./errors.js";
import { errorMessage, isRecord } from "./internal.js";
import {
  PROVIDERS,
  type InstantiatedProvider,
  type ProviderSpec,
} from "./providers.js";
import {
  ownsMethodLeaf,
  resolveEndpointFn,
  type EndpointFn,
} from "./registry.js";
import { zodToJsonSchema, type JsonSchema } from "./schema.js";

/**
 * How `describe` reaches a provider's endpoint functions.
 *
 * It is a parameter rather than a direct import so the seam is observable:
 * `commands` and `providers` must answer without loading a single provider
 * package, and a test can prove that by counting calls to this.
 */
export type ProviderLoader = (name: string) => Promise<InstantiatedProvider>;

/**
 * A stand-in credential for `describe`. The factory needs *a* key to build its
 * endpoint tree; the resulting provider is read for `.schema` and `.example`
 * and never used to make a request.
 */
const PLACEHOLDER_CREDENTIAL = "describe-placeholder";

/**
 * Build a provider purely to read its endpoint metadata.
 *
 * Deliberately not `instantiateProvider`: that one answers null when a
 * credential is missing, which would make `apicity describe` depend on the
 * caller's environment. Describing an endpoint is a documentation lookup and
 * must work with nothing configured.
 */
export async function instantiateForIntrospection(
  name: string,
  spec: ProviderSpec | undefined = PROVIDERS[name]
): Promise<InstantiatedProvider> {
  if (!spec) {
    throw new CliError("not_found", `unknown provider: ${name}`, {
      hint: "run: apicity providers",
    });
  }

  // A provider package that is not installed (or not built, in a workspace
  // checkout) is a setup problem, not a crash: say which package and how to
  // get it rather than letting ERR_MODULE_NOT_FOUND reach the top level.
  let mod: Record<string, unknown>;
  try {
    mod = (await import(spec.importPath)) as Record<string, unknown>;
  } catch (cause) {
    throw new CliError(
      "setup_incomplete",
      `could not load ${spec.importPath}`,
      {
        hint: `install ${spec.importPath}, or run: pnpm run build`,
        cause,
      }
    );
  }
  const factory = mod[spec.factoryName];
  if (typeof factory !== "function") {
    throw new CliError(
      "setup_incomplete",
      `${spec.importPath} does not export ${spec.factoryName}`
    );
  }
  const build = factory as (
    opts?: Record<string, unknown>
  ) => InstantiatedProvider;

  // A factory that throws while building — validating a credential bundle it
  // was handed a placeholder for, say — is a describe failure to report, not
  // a crash: `runMain` converts only `CliError`, so anything else would reach
  // `bin.ts` as `[apicity] fatal:` with a stack. Every build call sits inside
  // this one `try`, so the robustness comes from the wrapper rather than from
  // the special-case list below staying complete as providers are added.
  try {
    if (name === "free-media-upload") return build();
    // Polymarket validates its credential bundle on construction and needs
    // none of it to expose the tree, so it is built bare.
    if (name === "polymarket") return build({});
    if (name === "s3" || name === "b2") {
      return build({
        accessKeyId: PLACEHOLDER_CREDENTIAL,
        secretAccessKey: PLACEHOLDER_CREDENTIAL,
        region: "us-east-1",
      });
    }
    if (spec.envVar === "") return build({});
    return build({ [spec.optionKey]: PLACEHOLDER_CREDENTIAL });
  } catch (cause) {
    if (cause instanceof CliError) throw cause;
    throw new CliError(
      "api",
      `${spec.factoryName} from ${spec.importPath} threw while building ` +
        `${name} for introspection: ${errorMessage(cause)}`,
      {
        hint:
          "the factory rejected describe's placeholder credential; " +
          "report this against @apicity/cli",
        cause,
      }
    );
  }
}

const defaultLoader: ProviderLoader = (name) =>
  instantiateForIntrospection(name);

export interface DiscoveryOptions {
  env?: NodeJS.ProcessEnv;
  loadProvider?: ProviderLoader;
  /**
   * `--env-file`, `--op-vault` and `--op-token`, as the command line gave
   * them: `configured` counts what they point at, exactly as a call would.
   */
  flags?: CredentialFlags;
}

/**
 * The three inputs of the one output rule (D-5), which a discovery command
 * reads exactly as every other command does: `--json` or a stdout that is not
 * a terminal selects the success envelope, `--quiet` the data alone, and a
 * terminal without either the human rendering.
 */
interface OutputOptions {
  json?: boolean;
  quiet?: boolean;
  /** Injected so a test can drive both halves of the output rule (D-5). */
  stdoutIsTTY?: boolean;
}

/**
 * Print one discovery result through the writer every command shares.
 *
 * The machine forms come from `createWriter`, so the envelope, `--quiet` and
 * `--json --quiet` are byte-for-byte what a call prints for the same data.
 * Only the terminal form is discovery's own: the table or text block that
 * `human` renders, built only when it is printed.
 */
function respond(
  writer: CliWriter,
  options: OutputOptions,
  data: unknown,
  human: () => string
): number {
  const out = createWriter({
    json: options.json,
    quiet: options.quiet,
    stdoutIsTTY: options.stdoutIsTTY,
    stdout: (text) => writer.out(text),
    stderr: (text) => writer.err(text),
  });
  if (out.machine || options.quiet) return out.success(data);
  out.text(human());
  return 0;
}

// ---------------------------------------------------------------------------
// commands
// ---------------------------------------------------------------------------

export interface CommandsOptions extends DiscoveryOptions, OutputOptions {
  provider?: string;
}

export async function runCommands(
  writer: CliWriter,
  options: CommandsOptions = {}
): Promise<number> {
  const catalog = await loadCatalog({
    env: options.env,
    flags: options.flags,
  });
  const entries =
    options.provider === undefined
      ? catalog
      : catalog.filter((entry) => entry.provider === options.provider);

  if (options.provider !== undefined && entries.length === 0) {
    throw new CliError(
      "not_found",
      `no endpoints for provider: ${options.provider}`,
      { hint: "run: apicity providers" }
    );
  }

  return respond(writer, options, entries, () => commandsTable(entries));
}

function commandsTable(entries: CatalogEntry[]): string {
  const rows = entries.map((entry) => [
    entry.provider,
    entry.method,
    entry.dotPath,
    formatParams(entry),
    entry.paid ? "yes" : "no",
    entry.billing,
    entry.gated ? "yes" : "no",
    entry.configured ? "yes" : "no",
  ]);
  const header = [
    "provider",
    "method",
    "dotPath",
    "params",
    "paid",
    "billing",
    "gated",
    "configured",
  ];
  return renderTable([header, ...rows]);
}

/** Positional arguments as `<name>`, request properties as bare names. */
function formatParams(entry: CatalogEntry): string {
  return [
    ...entry.pathParams.map((name) => `<${name}>`),
    ...entry.requestParams,
    ...(entry.dataParams ?? []),
  ].join(" ");
}

function renderTable(rows: string[][]): string {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, i) => {
      widths[i] = Math.max(widths[i] ?? 0, cell.length);
    });
  }
  return rows
    .map((row) =>
      row
        .map((cell, i) =>
          i === row.length - 1 ? cell : cell.padEnd(widths[i])
        )
        .join("  ")
        .trimEnd()
    )
    .join("\n");
}

// ---------------------------------------------------------------------------
// describe
// ---------------------------------------------------------------------------

export interface DescribeOptions extends DiscoveryOptions, OutputOptions {
  method?: string;
}

export interface EndpointDescription extends CatalogEntry {
  callShape?: CallShape;
  schema?: JsonSchema;
  example?: unknown;
}

export async function describeEndpoint(
  provider: string,
  dotPath: string,
  options: DescribeOptions = {}
): Promise<EndpointDescription> {
  const catalog = await loadCatalog({
    env: options.env,
    flags: options.flags,
  });
  const entry = selectEntry(
    findEntries(catalog, provider, dotPath),
    options.method
  );

  const loadProvider = options.loadProvider ?? defaultLoader;
  const instance = await loadProvider(provider);
  const fn = resolveEndpointFn(instance, entry.method, entry.dotPath, {
    skipMethodLeaf: ownsMethodLeaf(catalog, entry),
  });

  const description: EndpointDescription = {
    ...entry,
    callShape: callShapeFor(entry),
  };
  if (fn) {
    const endpoint = fn as EndpointFn;
    if (endpoint.schema !== undefined) {
      description.schema = zodToJsonSchema(endpoint.schema);
    }
    if (endpoint.example !== undefined) {
      description.example = exampleForShape(
        description.callShape,
        endpoint.example
      );
    }
  }
  return description;
}

/**
 * The example as this row accepts it. An example payload is the recorded
 * request, so on a row with declared arguments and no request object it can
 * carry keys the endpoint sets itself (x media status sends
 * `command=STATUS`): those are dropped, because passing them is refused.
 */
function exampleForShape(
  shape: CallShape | undefined,
  example: unknown
): unknown {
  if (!shape?.arguments || shape.body !== "none") return example;
  if (!isRecord(example) || !isRecord(example.payload)) return example;
  const accepted = new Set([
    ...shape.arguments.flatMap((a) =>
      a.alias ? [a.param, a.alias] : [a.param]
    ),
    ...shape.fields.map((f) => f.property),
  ]);
  return {
    ...example,
    payload: Object.fromEntries(
      Object.entries(example.payload).filter(([key]) => accepted.has(key))
    ),
  };
}

export async function runDescribe(
  writer: CliWriter,
  provider: string,
  dotPath: string,
  options: DescribeOptions = {}
): Promise<number> {
  const description = await describeEndpoint(provider, dotPath, options);
  return respond(writer, options, description, () => describeText(description));
}

function describeGateText(gate: GateKind): string {
  if (gate === "cli") {
    return "cli (armed: an OTP for the request, or a grant for the provider)";
  }
  if (gate === "sdk") {
    return "sdk (armed: an OTP for the request; no grant covers it)";
  }
  return "none";
}

function describeText(description: EndpointDescription): string {
  const pathParamsText =
    description.callShape && description.callShape.positional.length > 0
      ? description.callShape.positional
          .map((p) => (p.optional ? `${p.param} (optional)` : p.param))
          .join(", ")
      : description.pathParams.join(", ") || "(none)";
  const lines = [
    `${description.provider} ${description.dotPath}`,
    "",
    `method:        ${description.method}`,
    `url:           ${description.fullUrl}`,
    `docs:          ${description.docsUrl}`,
    `pathParams:    ${pathParamsText}`,
    `requestParams: ${description.requestParams.join(", ") || "(none)"}`,
    ...(description.dataParams
      ? [`dataParams:    ${description.dataParams.join(", ")}`]
      : []),
    ...(description.callShape?.arguments ?? []).flatMap((arg) => {
      const slots = arg.type === "file" ? [""] : (arg.files ?? []);
      return slots.map(
        (suffix) => `file:          ${arg.param}${suffix} = {"$file":"<path>"}`
      );
    }),
    ...(description.callShape?.body === "none" && !description.dataParams
      ? ["body:          none"]
      : []),
    `paid:          ${description.paid ? "yes" : "no"}`,
    `billing:       ${description.billing}`,
    `gated:         ${description.gated ? "yes" : "no"}`,
    `gate:          ${describeGateText(description.gate)}`,
  ];
  if (description.gateReason !== undefined) {
    lines.push(`gateReason:    ${description.gateReason}`);
  }
  if (description.schema !== undefined) {
    lines.push("", "schema:", JSON.stringify(description.schema, null, 2));
  }
  if (description.example !== undefined) {
    lines.push("", "example:", JSON.stringify(description.example, null, 2));
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// providers
// ---------------------------------------------------------------------------

export interface ProviderSummary {
  provider: string;
  /** Env var names only, never a value. */
  envVars: string[];
  configured: boolean;
  endpoints: number;
}

export async function listProviders(
  options: DiscoveryOptions = {}
): Promise<ProviderSummary[]> {
  const env = options.env ?? process.env;
  // Read once for the whole command; offline, like the rest of discovery.
  const sources = readCredentialSources(env, options.flags);
  const catalog = await loadCatalog({ env, sources });
  const counts = new Map<string, number>();
  for (const entry of catalog) {
    counts.set(entry.provider, (counts.get(entry.provider) ?? 0) + 1);
  }

  return Object.keys(PROVIDERS).map((provider) => ({
    provider,
    envVars: providerEnvVars(provider),
    configured: isProviderConfigured(provider, env, sources),
    endpoints: counts.get(provider) ?? 0,
  }));
}

export async function runProviders(
  writer: CliWriter,
  options: DiscoveryOptions & OutputOptions = {}
): Promise<number> {
  const summaries = await listProviders(options);
  return respond(writer, options, summaries, () => providersTable(summaries));
}

function providersTable(summaries: ProviderSummary[]): string {
  const rows = summaries.map((summary) => [
    summary.provider,
    String(summary.endpoints),
    summary.configured ? "yes" : "no",
    summary.envVars.join(" ") || "(none)",
  ]);
  return renderTable([["provider", "endpoints", "configured", "env"], ...rows]);
}

// ---------------------------------------------------------------------------
// frontier
// ---------------------------------------------------------------------------

export interface FrontierCommandOptions
  extends DiscoveryOptions, OutputOptions {
  /** A type code, long name, or alias. Absent lists every type. */
  type?: string;
  provider?: string;
}

interface FrontierTypeSummary {
  type: string;
  name: string;
  leaderboard: string;
  captured: string;
  models: string;
  metric: FrontierHelperMetric;
}

/**
 * One `apicity frontier <type>` row. `score` is in the board's `metric`
 * (`elo`, `wer` or `index`); `elo` repeats it on an Elo board only.
 */
interface FrontierDetailRow {
  rank: number;
  model: string;
  score: number;
  metric: FrontierHelperMetric["key"];
  elo?: number;
  provider: string;
  dotPath: string;
  modelId: string;
  adapter?: string;
  transport?: "http" | "websocket";
  note?: string;
  price: FrontierHelperPrice;
  configured: boolean;
}

function mappedCount(entries: readonly FrontierHelperEntry[]): number {
  return entries.filter((entry) => entry.endpoints.length > 0).length;
}

/**
 * `apicity frontier` and `apicity frontier <type>`.
 *
 * The registry comes from `@apicity/cost` through `loadCostHelpers`, the
 * same offline import `commands` already pays for. No provider package is
 * loaded. `configured` uses the credential sources `commands` uses.
 */
export async function runFrontier(
  writer: CliWriter,
  options: FrontierCommandOptions = {}
): Promise<number> {
  const helpers = await loadCostHelpers();
  const env = options.env ?? process.env;
  const sources = readCredentialSources(env, options.flags);

  if (options.type === undefined) {
    const summaries: FrontierTypeSummary[] = helpers.FRONTIER_TYPES.map(
      (info) => {
        const entries = helpers.FRONTIER[info.type]?.entries ?? [];
        return {
          type: info.type,
          name: info.name,
          leaderboard: info.derived ? "derived" : info.leaderboardId,
          captured: info.capturedOn === "" ? "-" : info.capturedOn,
          models: `${mappedCount(entries)}/${entries.length}`,
          metric: info.metric,
        };
      }
    );
    return respond(writer, options, summaries, () =>
      frontierTypesTable(summaries)
    );
  }

  const info = helpers.FRONTIER_TYPES.find(
    (item) =>
      item.type === options.type ||
      item.name === options.type ||
      item.aliases.includes(options.type ?? "")
  );
  if (info === undefined) {
    const codes = helpers.FRONTIER_TYPES.map((item) => item.type).join(", ");
    throw new CliError("not_found", `unknown frontier type: ${options.type}`, {
      hint: `types: ${codes}`,
    });
  }

  const flat = helpers.frontier(info.type, { provider: options.provider });
  if (options.provider !== undefined && flat.length === 0) {
    throw new CliError(
      "not_found",
      `no ${info.type} frontier rows for provider: ${options.provider}`,
      { hint: `run: apicity frontier ${info.type}` }
    );
  }

  const configuredByProvider = new Map<string, boolean>();
  const rows: FrontierDetailRow[] = flat.map((row) => {
    let configured = configuredByProvider.get(row.provider);
    if (configured === undefined) {
      configured = isProviderConfigured(row.provider, env, sources);
      configuredByProvider.set(row.provider, configured);
    }
    const detail: FrontierDetailRow = {
      rank: row.rank,
      model: row.model,
      score: row.score,
      metric: info.metric.key,
      ...(row.elo !== undefined ? { elo: row.elo } : {}),
      provider: row.provider,
      dotPath: row.dotPath,
      modelId: row.modelId ?? "-",
      price: row.price,
      configured,
    };
    if (row.adapter !== undefined) detail.adapter = row.adapter;
    if (row.transport !== undefined) detail.transport = row.transport;
    if (row.note !== undefined) detail.note = row.note;
    return detail;
  });

  const entries = helpers.FRONTIER[info.type]?.entries ?? [];
  const unmapped = entries
    .filter((entry) => entry.endpoints.length === 0)
    .map((entry) => entry.model);

  return respond(writer, options, rows, () => {
    const table = frontierRowsTable(
      rows,
      info.metric,
      helpers.formatFrontierScore,
      helpers.formatFrontierPrice
    );
    const lines = [table];
    if (entries.length === 0) lines.push("no data yet");
    if (unmapped.length > 0) {
      lines.push(`not yet in apicity: ${unmapped.join(", ")}`);
    }
    const notes = [
      ...new Set(
        rows
          .filter((row) => row.note !== undefined)
          .map((row) => `${row.model}: ${row.note}`)
      ),
    ];
    lines.push(...notes);
    return lines.join("\n");
  });
}

function frontierTypesTable(summaries: FrontierTypeSummary[]): string {
  const rows = summaries.map((summary) => [
    summary.type,
    summary.name,
    summary.leaderboard,
    summary.captured,
    summary.models,
    summary.metric.label.toLowerCase(),
  ]);
  return renderTable([
    ["type", "name", "leaderboard", "captured", "models", "metric"],
    ...rows,
  ]);
}

/**
 * The rows of one type. Column 3 is the board's metric (`elo`, `wer (%)` or
 * `index`) with each score formatted the way docs/frontier.md prints it.
 */
function frontierRowsTable(
  rows: FrontierDetailRow[],
  metric: FrontierHelperMetric,
  formatScore: (score: number, metric: FrontierHelperMetric) => string,
  formatPrice: (price: FrontierHelperPrice) => string
): string {
  const body = rows.map((row) => [
    String(row.rank),
    row.model,
    formatScore(row.score, metric),
    row.provider,
    row.transport === "websocket" ? `${row.dotPath} (websocket)` : row.dotPath,
    row.adapter ? `${row.modelId} (${row.adapter})` : row.modelId,
    formatPrice(row.price),
    row.configured ? "yes" : "no",
  ]);
  return renderTable([
    [
      "rank",
      "model",
      metric.label.toLowerCase(),
      "provider",
      "dotPath",
      "modelId",
      "price",
      "configured",
    ],
    ...body,
  ]);
}

import { readFileSync } from "node:fs";
import type { CallShape, CallShapeArgument } from "./call-shapes.js";
import { CliError } from "./errors.js";
import { errorMessage, isRecord } from "./internal.js";

/**
 * Every flag the CLI itself owns, on any command.
 *
 * Endpoint flags are not here: they are derived per row from its call shape
 * (`parseEndpointFlags`), so a provider that ships a `--json` path parameter
 * tomorrow does not collide with the global table.
 */
export interface GlobalFlags {
  json: boolean;
  quiet: boolean;
  verbose: boolean;
  help: boolean;
  version: boolean;
  outputDir?: string;
  envFile?: string;
  opVault?: string;
  opToken?: string;
  paygateSecretFile?: string;
  baseUrl?: string;
  timeout?: string;
  method?: string;
  otp?: string;
  data?: string;
  dataFile?: string;
  captureHar?: string;
}

type BooleanFlag = "json" | "quiet" | "verbose" | "help" | "version";
type ValueFlag = Exclude<keyof GlobalFlags, BooleanFlag>;

const BOOLEAN_FLAGS: Record<string, BooleanFlag> = {
  "--json": "json",
  "--quiet": "quiet",
  "--verbose": "verbose",
  "--help": "help",
  "-h": "help",
  "--version": "version",
};

const VALUE_FLAGS: Record<string, ValueFlag> = {
  "--output-dir": "outputDir",
  "--env-file": "envFile",
  "--op-vault": "opVault",
  "--op-token": "opToken",
  // Both spellings are accepted, on every command.
  "--op-service-token": "opToken",
  "--paygate-secret-file": "paygateSecretFile",
  "--base-url": "baseUrl",
  "--timeout": "timeout",
  "--method": "method",
  "--otp": "otp",
  "--data": "data",
  "--data-file": "dataFile",
};

/** Every global flag name, for help text and error messages. */
export const GLOBAL_FLAGS: readonly string[] = [
  "--capture-har",
  ...Object.keys(BOOLEAN_FLAGS),
  ...Object.keys(VALUE_FLAGS),
];

export interface ParsedGlobalFlags {
  flags: GlobalFlags;
  /** Everything the global table did not claim, in order. */
  rest: string[];
}

/**
 * Pull the global flags out of an argv tail, wherever they appear.
 *
 * Unknown `--x` tokens are left in `rest` rather than rejected here: on the
 * endpoint form they are the row's own parameters, and only the call shape
 * knows which of those exist. `rest` therefore still carries flags, and the
 * caller hands it to `parseEndpointFlags`.
 */
export function parseGlobalFlags(argv: string[]): ParsedGlobalFlags {
  const flags: GlobalFlags = {
    json: false,
    quiet: false,
    verbose: false,
    help: false,
    version: false,
  };
  const rest: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    const booleanFlag = BOOLEAN_FLAGS[arg];
    if (booleanFlag) {
      flags[booleanFlag] = true;
      continue;
    }

    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (name === "--capture-har") {
      const next = argv[i + 1];
      const mode =
        eq !== -1
          ? arg.slice(eq + 1)
          : next === "all" || next === "failures"
            ? argv[++i]
            : "all";
      if (mode !== "all" && mode !== "failures") {
        throw new CliError("usage", "--capture-har takes all or failures");
      }
      flags.captureHar = mode;
      continue;
    }
    const valueFlag = VALUE_FLAGS[name];
    if (!valueFlag) {
      rest.push(arg);
      continue;
    }

    if (eq !== -1) {
      flags[valueFlag] = arg.slice(eq + 1);
      continue;
    }

    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      throw new CliError("usage", `${name} needs a value`, {
        hint: `pass ${name} <value> or ${name}=<value>`,
      });
    }
    flags[valueFlag] = next;
    i++;
  }

  return { flags, rest };
}

export interface EndpointFlagValues {
  /** Positional argument values, keyed by the endpoint's parameter name. */
  positional: Record<string, string>;
  /** Request-object values, keyed by the property that carries them. */
  fields: Record<string, string>;
}

type FlagBinding =
  | {
      kind: "positional";
      param: string;
      placeholder: string;
      /** Legacy overload flag alias: accepted, omitted from usage hints. */
      legacy?: boolean;
    }
  | { kind: "field"; property: string; placeholder: string }
  | { kind: "argument"; argument: CallShapeArgument }
  | { kind: "substituted"; placeholder: string };

/**
 * Read one endpoint's own flags against its generated call shape.
 *
 * The shape decides the whole grammar: a `positional` placeholder is a flag
 * passed as an argument, a `field` placeholder is a flag merged into the
 * request object, and an `injected` or `derived` placeholder is not a flag at
 * all — the factory substitutes the credential or the endpoint computes it, so
 * naming it is a usage error rather than a silently ignored token.
 */
export function parseEndpointFlags(
  argv: string[],
  shape?: CallShape
): EndpointFlagValues {
  const bindings = flagBindings(shape);
  const values: EndpointFlagValues = { positional: {}, fields: {} };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      throw new CliError("usage", `unexpected argument: ${arg}`, {
        hint: "pass every value as --<parameter> <value>",
      });
    }

    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const binding = bindings.get(name);
    if (!binding) {
      throw new CliError("usage", `unknown flag: ${name}`, {
        hint: knownFlagsHint(bindings, shape),
      });
    }
    if (binding.kind === "argument" && binding.argument.type !== "string") {
      const { param, type } = binding.argument;
      throw new CliError(
        "usage",
        `${name} is not a flag: ${param} is ${describeArgumentType(type)}`,
        { hint: `pass "${param}" inside --data` }
      );
    }
    if (binding.kind === "substituted") {
      throw new CliError(
        "usage",
        `${name} is not a flag: {${binding.placeholder}} is supplied by the provider`,
        { hint: `drop ${name} — the factory fills it from the credential` }
      );
    }

    let value: string;
    if (eq !== -1) {
      value = arg.slice(eq + 1);
    } else {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        throw new CliError("usage", `${name} needs a value`, {
          hint: `pass ${name} <value> or ${name}=<value>`,
        });
      }
      value = next;
      i++;
    }

    if (binding.kind === "positional") values.positional[binding.param] = value;
    else if (binding.kind === "field") values.fields[binding.property] = value;
    // Keep the spelling until the flag has overridden the same key in
    // --data. Normalization can then detect conflicting aliases across both.
    else values.fields[name.slice(2)] = value;
  }

  requireAll(shape, values);
  return values;
}

function flagBindings(shape?: CallShape): Map<string, FlagBinding> {
  const bindings = new Map<string, FlagBinding>();
  if (!shape) return bindings;

  for (const positional of shape.positional) {
    const binding: FlagBinding = {
      kind: "positional",
      param: positional.param,
      placeholder: positional.placeholder,
    };
    // The placeholder is the documented name; the parameter name is accepted
    // as an alias because the URL spells `{vector_store_id}` where the
    // endpoint declares `vectorStoreId`. Overloaded endpoints also carry the
    // previous internal name in `alias` so existing callers keep working.
    bindings.set(`--${positional.placeholder}`, binding);
    bindings.set(`--${positional.param}`, binding);
    if (
      positional.alias &&
      positional.alias !== positional.placeholder &&
      positional.alias !== positional.param
    ) {
      bindings.set(`--${positional.alias}`, { ...binding, legacy: true });
    }
  }

  for (const field of shape.fields) {
    const binding: FlagBinding = {
      kind: "field",
      property: field.property,
      placeholder: field.placeholder,
    };
    bindings.set(`--${field.placeholder}`, binding);
    bindings.set(`--${field.property}`, binding);
  }

  // A string argument is a flag like a request field: the value is the string
  // as typed. Every other argument type needs JSON, so it is --data only.
  for (const argument of shape.arguments ?? []) {
    const binding: FlagBinding = { kind: "argument", argument };
    bindings.set(`--${argument.param}`, binding);
    if (argument.alias) bindings.set(`--${argument.alias}`, binding);
  }

  for (const placeholder of [...shape.injected, ...shape.derived]) {
    bindings.set(`--${placeholder}`, { kind: "substituted", placeholder });
  }

  return bindings;
}

/**
 * Only the positional placeholders are settled here. A request field can also
 * arrive inside `--data`, so `requireRequestFields` checks those against the
 * merged request object instead.
 */
function requireAll(
  shape: CallShape | undefined,
  values: EndpointFlagValues
): void {
  if (!shape) return;

  for (const positional of shape.positional) {
    if (positional.optional) continue;
    if (values.positional[positional.param] !== undefined) continue;
    const flag = `--${positional.placeholder}`;
    throw new CliError("usage", `missing required flag: ${flag}`, {
      hint: `${flag} is required (path parameter {${positional.placeholder}})`,
    });
  }
}

/**
 * Every request-field placeholder has to be filled, but not necessarily by a
 * flag: `--bucket x` and `--data '{"bucket":"x"}'` are the same request, so
 * this runs on the merged object rather than on the parsed flags.
 */
export function requireRequestFields(
  shape: CallShape | undefined,
  request: unknown
): void {
  if (!shape) return;
  const object =
    typeof request === "object" && request !== null && !Array.isArray(request)
      ? (request as Record<string, unknown>)
      : undefined;

  for (const field of shape.fields) {
    if (object?.[field.property] !== undefined) continue;
    const flag = `--${field.placeholder}`;
    throw new CliError("usage", `missing required flag: ${flag}`, {
      hint: `${flag} is required (request field ${field.property})`,
    });
  }
}

function knownFlagsHint(
  bindings: Map<string, FlagBinding>,
  shape?: CallShape
): string {
  const callable = [...bindings.entries()]
    .filter(
      ([, binding]) =>
        binding.kind !== "substituted" &&
        !(binding.kind === "argument" && binding.argument.type !== "string") &&
        !(binding.kind === "positional" && binding.legacy)
    )
    .map(([flag]) => flag);
  if (callable.length === 0) {
    if (shape?.body === "none" && !shape.arguments)
      return "this endpoint takes no parameter flags or request body";
    return "this endpoint takes no parameter flags; pass the request with --data";
  }
  const listed = [...new Set(callable)].join(", ");
  if (shape?.body === "none") {
    const data = shape.arguments?.map(({ param }) => param).join(", ");
    return data
      ? `this endpoint takes ${listed}. Accepted keys in --data are ${data}`
      : `this endpoint takes ${listed} and no request body`;
  }
  return (
    `this endpoint takes: ${listed}; ` +
    "pass any other request field in --data"
  );
}

function describeArgumentType(type: CallShapeArgument["type"]): string {
  if (type === "string[]") return "a list of strings";
  if (type === "json") return "a JSON value";
  if (type === "file") return "a file";
  return `a ${type}`;
}

function matchesArgumentType(
  type: CallShapeArgument["type"],
  value: unknown
): boolean {
  if (type === "string") return typeof value === "string";
  if (type === "number") return typeof value === "number";
  if (type === "boolean") return typeof value === "boolean";
  if (type === "file") return value instanceof Blob;
  if (type === "string[]") {
    return (
      Array.isArray(value) && value.every((item) => typeof item === "string")
    );
  }
  return true;
}

export interface NormalizeRequestOptions {
  /** CLI parsing checks local file references before binding actual Blobs. */
  allowFileReferences?: boolean;
  /** Appended to the refusal of a body the endpoint cannot take. */
  noBodyHint?: string;
  /** Positional values given by flag: they decide which parameter is next. */
  positional?: Record<string, string>;
}

/**
 * Settle the merged request against the endpoint's declared arguments.
 *
 * An endpoint that takes no request object refuses a body instead of passing
 * it into the next parameter (the AbortSignal). An endpoint with declared
 * arguments accepts each one under its name or its snake_case alias, and the
 * result always carries the name: `--mediaId 1`, `--data '{"mediaId":"1"}'`
 * and `--data '{"media_id":"1"}'` are one request, and hash as one.
 *
 * A `--data` value that is not a JSON object keeps the meaning it always had:
 * it is the next function argument after the positionals given by flag. That
 * is the first declared argument (`--data '"123"'` on x media status), or a
 * string for an optional positional that no flag filled (`--data '"gpt-5"'`
 * on openai `v1.models`). With no such parameter left it is refused.
 */
export function normalizeRequest(
  shape: CallShape | undefined,
  request: unknown,
  options: NormalizeRequestOptions = {}
): unknown {
  if (!shape) return request;
  const declared = shape.arguments ?? [];
  if (declared.length === 0) {
    if (shape.body !== "none" || request === undefined) return request;
    const openPositional = shape.positional.some(
      (entry) =>
        entry.optional && options.positional?.[entry.param] === undefined
    );
    if (typeof request === "string" && openPositional) return request;
    throw new CliError(
      "usage",
      `${shape.provider} ${shape.dotPath} (${shape.method}) takes no request body`,
      { hint: options.noBodyHint ?? "drop --data and --data-file" }
    );
  }

  // The generator emits the arguments in declaration order.
  const first = declared[0];
  const out: Record<string, unknown> =
    request === undefined
      ? {}
      : isRecord(request)
        ? { ...request }
        : { [first.param]: request };

  for (const argument of declared) {
    const { param, alias } = argument;
    if (alias !== undefined && Object.hasOwn(out, alias)) {
      if (
        Object.hasOwn(out, param) &&
        JSON.stringify(out[param]) !== JSON.stringify(out[alias])
      ) {
        throw new CliError(
          "usage",
          `both "${param}" and "${alias}" were given`,
          { hint: "choose one spelling for this argument" }
        );
      }
      out[param] = out[alias];
      delete out[alias];
    }
    const value = Object.hasOwn(out, param) ? out[param] : undefined;
    if (value === undefined) {
      if (argument.optional) continue;
      const flag = argument.type === "string" ? `--${param} <value>, or ` : "";
      throw new CliError("usage", `missing required argument: ${param}`, {
        hint: `pass ${flag}"${param}" inside --data`,
      });
    }
    if (argument.type === "file" && options.allowFileReferences) continue;
    if (!matchesArgumentType(argument.type, value)) {
      throw new CliError(
        "usage",
        `"${param}" must be ${describeArgumentType(argument.type)}`,
        {
          hint:
            argument.type === "string"
              ? `quote the value in --data '{"${param}":"..."}' to preserve digits above 2^53`
              : `see: apicity describe ${shape.provider} ${shape.dotPath}`,
        }
      );
    }
  }

  const known = new Set([
    ...declared.map((a) => a.param),
    ...shape.fields.map((f) => f.property),
  ]);
  const unknown = Object.keys(out).filter((key) => !known.has(key));
  if (unknown.length > 0) {
    throw new CliError(
      "usage",
      `unknown request field: ${unknown.join(", ")}`,
      { hint: `this endpoint takes: ${[...known].join(", ")}` }
    );
  }
  return out;
}

/** Reads the request body from stdin. The only stdin read in the program. */
export type StdinReader = () => Promise<string>;

export interface BodySources {
  data?: string;
  dataFile?: string;
}

/**
 * Resolve the request body from `--data <json>`, `--data-file <path>` or
 * `--data -` (stdin).
 *
 * Every failure here is a usage error: the caller mistyped the request, and
 * the parser's own message is the most useful hint we can give.
 */
export async function resolveRequestBody(
  sources: BodySources,
  readStdin: StdinReader = readProcessStdin
): Promise<unknown> {
  if (sources.data !== undefined && sources.dataFile !== undefined) {
    throw new CliError("usage", "pass only one of --data and --data-file", {
      hint: "use --data - to read the body from stdin",
    });
  }

  const text = await readBodyText(sources, readStdin);
  if (text === undefined) return undefined;
  if (text.trim() === "") {
    throw new CliError("usage", "the request body is empty", {
      hint: "pass a JSON object to --data, --data-file or stdin",
    });
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new CliError("usage", "the request body is not valid JSON", {
      hint: errorMessage(cause),
      cause,
    });
  }
}

async function readBodyText(
  sources: BodySources,
  readStdin: StdinReader
): Promise<string | undefined> {
  if (sources.data === "-") return readStdin();
  if (sources.data !== undefined) return sources.data;
  if (sources.dataFile === undefined) return undefined;
  if (sources.dataFile === "-") return readStdin();
  try {
    return readFileSync(sources.dataFile, "utf8");
  } catch (cause) {
    throw new CliError(
      "usage",
      `--data-file ${sources.dataFile} could not be read`,
      { hint: errorMessage(cause), cause }
    );
  }
}

async function readProcessStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

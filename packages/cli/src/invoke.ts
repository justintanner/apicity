import { normalizeRequest } from "./args.js";
import type { CallShape } from "./call-shapes.js";
import { callShapeFor, type CatalogEntry } from "./catalog.js";
import { CliError } from "./errors.js";
import { isRecord } from "./internal.js";
import type { InstantiatedProvider } from "./providers.js";
import { resolveEndpoint, type ResolveOptions } from "./registry.js";

export interface BindArgumentsOptions {
  entry: CatalogEntry;
  shape?: CallShape;
  /** Positional values keyed by parameter name, from `parseEndpointFlags`. */
  positional: Record<string, string>;
  body?: unknown;
  otp?: string;
}

/**
 * Turn one parsed invocation into the argument list its endpoint function
 * takes.
 *
 * Positional placeholders lead, in URL order. An absent optional one is
 * skipped rather than passed as `undefined`, because the endpoint's own
 * overload then reads the body from that slot — openai's `v1.files` GET is
 * `files(idOrOpts?, signal?)`, so `apicity openai v1.files --method GET
 * --data '{"purpose":"…"}'` must call `files(body)` (plan F-7).
 *
 * An SDK-gated row (`gate: "sdk"`) always ends with the approval argument,
 * present or not. Its provider package checks it when armed; `gate: "cli"`
 * rows are checked by the CLI before calling the provider function with its
 * ordinary arguments.
 */
export function bindArguments(options: BindArgumentsOptions): unknown[] {
  // The same refusals as the CLI path, for every caller of this function: a
  // body the endpoint cannot take is never dropped and never bound into the
  // parameter after the last positional, which is the AbortSignal.
  const shape = options.shape ?? callShapeFor(options.entry);
  const body = normalizeRequest(
    shape,
    isEmptyBody(options.body) ? undefined : options.body,
    { positional: options.positional }
  );
  if (shape?.arguments && shape.arguments.length > 0) {
    return bindDeclared(shape, options.positional, body);
  }

  const args: unknown[] = [];

  for (const positional of shape?.positional ?? []) {
    const value = options.positional[positional.param];
    if (value === undefined) continue;
    args.push(value);
  }

  if (options.entry.gate === "sdk") {
    args.push(body ?? {});
    args.push(options.otp === undefined ? undefined : { otp: options.otp });
    return args;
  }

  if (body !== undefined) args.push(body);
  return args;
}

/**
 * Bind an endpoint that declares arguments. Such a row takes no request
 * object. The generator verifies that URL positionals come first. Each
 * subsequent argument goes to its declared index. Omit trailing optionals.
 */
function bindDeclared(
  shape: CallShape,
  positional: Record<string, string>,
  body: unknown
): unknown[] {
  const declared = shape.arguments ?? [];
  const values = isRecord(body) ? body : {};
  const slots: unknown[] = shape.positional.map(
    (entry) => positional[entry.param]
  );
  for (const argument of declared) {
    slots[argument.index] = values[argument.param];
  }

  while (slots.length > 0 && slots[slots.length - 1] === undefined) slots.pop();
  return slots;
}

/**
 * Call the endpoint the catalog row names, buffering a streamed result.
 *
 * The catalog-resolution test walks every row against its provider tree.
 * A provider that renames a namespace between releases can still land here,
 * where "the tree has no function at this path" is more useful than
 * `fn is not a function`.
 */
export async function callEndpoint(
  instance: InstantiatedProvider,
  entry: CatalogEntry,
  args: unknown[],
  options: ResolveOptions = {}
): Promise<unknown> {
  const resolved = resolveEndpoint(
    instance,
    entry.method,
    entry.dotPath,
    options
  );
  if (resolved.fn === null && resolved.reason === "ambiguous") {
    throw new CliError(
      "api",
      `\`${entry.dotPath}\` for \`${entry.method}\` resolves under ` +
        `${resolved.roots.join(", ")}; refusing to pick one`,
      { hint: `run: apicity commands --provider ${entry.provider}` }
    );
  }
  const fn = resolved.fn;
  if (!fn) {
    throw new CliError(
      "api",
      `the provider tree has no function at \`${entry.dotPath}\` ` +
        `for \`${entry.method}\``,
      { hint: `run: apicity commands --provider ${entry.provider}` }
    );
  }
  return maybeBuffer(await fn(...args));
}

/**
 * Collect an async-iterable result into an array (REQ-004). This is parity
 * with the server this CLI replaced, not a streaming mode: the CLI prints one
 * document, so a streamed response is buffered and then printed whole.
 */
export async function maybeBuffer(value: unknown): Promise<unknown> {
  if (
    value !== null &&
    typeof value === "object" &&
    Symbol.asyncIterator in (value as object)
  ) {
    const buffered: unknown[] = [];
    for await (const chunk of value as AsyncIterable<unknown>) {
      buffered.push(chunk);
    }
    return buffered;
  }
  return value;
}

/**
 * Merge the request-field flags over the parsed body, so `--bucket x` and
 * `--data '{"bucket":"x"}'` produce the same request object.
 */
export function mergeRequestFields(
  body: unknown,
  fields: Record<string, string>
): unknown {
  if (Object.keys(fields).length === 0) return body;
  if (body === undefined) return { ...fields };
  if (!isRecord(body)) {
    throw new CliError("usage", "request-field flags need a JSON object body", {
      hint: "pass the fields inside --data, or drop the object body",
    });
  }
  return { ...body, ...fields };
}

function isEmptyBody(body: unknown): boolean {
  if (body === undefined) return true;
  return isRecord(body) && Object.keys(body).length === 0;
}

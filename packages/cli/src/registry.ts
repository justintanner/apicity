import { readFile } from "node:fs/promises";
import {
  PROVIDERS,
  instantiateProvider,
  type InstantiatedProvider,
} from "./providers.js";

// Endpoint registry: the tsv-backed bulk resolver behind the CLI's tests and
// its hand-run diagnostic. Read this before adding to the exported surface.
//
// What the CLI itself uses. `apicity describe` and `apicity <provider>
// <dotPath>` go through `loadCatalog()` (catalog.ts: the tsv plus the
// generated call-shape table, importing no provider module) and then
// `resolveEndpointFn()` (discovery.ts, invoke.ts) on exactly one row.
//
// What `buildRegistry()` is now. The bulk resolver: it instantiates every
// wanted provider and resolves every tsv row at once. Its only readers are
// tests/unit/cli-registry.test.ts, tests/unit/zod-compatibility.test.ts and
// packages/cli/scripts/diag.mjs. It is not on the CLI's own path and must not
// be put back on it.
//
// Retention rule (the "reader rule"). A member of this module's exported
// surface is kept only while at least one file outside this module reads it;
// a member with no reader is deleted rather than documented. @apicity/cli has
// never been published to npm, so there is no external consumer to break and
// no semver promise on this surface.
//
// History. Until September 2026 this module was the entry point of the MCP
// server; its tool names and eager per-row JSON Schema conversion were retired
// with it.
export interface EndpointTsvRow {
  provider: string;
  dotPath: string;
  method: string; // GET | POST | PUT | DELETE | PATCH | HEAD
  fullUrl: string;
  docsUrl: string;
}

export interface EndpointExample {
  source: string;
  payload: unknown;
}

export interface EndpointFn {
  (...args: unknown[]): Promise<unknown> | unknown;
  schema?: unknown;
  example?: EndpointExample;
}

export interface Endpoint extends EndpointTsvRow {
  schema: unknown;
}

const PATH_PARAM_RE = /\{(\w+)\}/g;

export async function loadTsv(): Promise<EndpointTsvRow[]> {
  // Only source runs read the checkout directly. A built CLI must use the
  // catalog staged by scripts/dist.mjs, even when run inside another checkout.
  const moduleUrl = new URL(import.meta.url);
  const catalog = moduleUrl.pathname.endsWith(".ts")
    ? "../../../scripts/endpoint-docs.tsv"
    : "../endpoint-docs.tsv";
  const tsv = await readFile(new URL(catalog, moduleUrl), "utf8");
  const lines = tsv.split("\n").filter((l) => l.trim().length > 0);
  const [header, ...rows] = lines;
  const cols = header.split("\t");
  return rows.map((line) => {
    const fields = line.split("\t");
    const obj: Record<string, string> = {};
    for (let i = 0; i < cols.length; i++) obj[cols[i]] = fields[i] ?? "";
    return obj as unknown as EndpointTsvRow;
  });
}

export interface BuildRegistryOptions {
  /** If set, only these provider names are loaded. Defaults to all with env vars. */
  enabledProviders?: string[];
  /** Shared HMAC secret used to verify OTPs for paid endpoints. */
  paygateSecret?: string;
}

export async function buildRegistry(
  opts: BuildRegistryOptions = {}
): Promise<Endpoint[]> {
  const rows = await loadTsv();
  const wanted = new Set(opts.enabledProviders ?? Object.keys(PROVIDERS));
  const instances = new Map<string, InstantiatedProvider>();

  for (const [name, spec] of Object.entries(PROVIDERS)) {
    if (!wanted.has(name)) continue;
    try {
      const inst = await instantiateProvider(name, spec, opts.paygateSecret);
      if (inst) instances.set(name, inst);
    } catch (err) {
      console.error(
        `[apicity] failed to load provider "${name}":`,
        (err as Error).message
      );
    }
  }

  const endpoints: Endpoint[] = [];
  for (const row of rows) {
    const inst = instances.get(row.provider);
    if (!inst) continue;
    const resolved = resolveEndpointFn(inst, row.method, row.dotPath, {
      skipMethodLeaf: ownsMethodLeaf(rows, row),
    });
    if (!resolved) continue;
    endpoints.push({
      ...row,
      schema: (resolved as EndpointFn).schema,
    });
  }
  return endpoints;
}

// Walk a dotPath through a provider tree. Each segment must land on either an
// object or a callable namespace (functions can carry sub-properties via
// `Object.assign`). Returns the function at the end of the path, or null.
function walkPath(root: unknown, segments: string[]): EndpointFn | null {
  let cur: unknown = root;
  for (const segment of segments) {
    if (cur === null || cur === undefined) return null;
    const t = typeof cur;
    if (t !== "object" && t !== "function") return null;
    cur = (cur as Record<string, unknown>)[segment];
  }
  return typeof cur === "function" ? (cur as EndpointFn) : null;
}

const HTTP_KEYS = new Set(["post", "get", "put", "delete", "patch", "head"]);

/** How a catalog row reached its function, or why it did not. */
export type EndpointResolution =
  | { fn: EndpointFn; via: "path" }
  | { fn: EndpointFn; via: "sub-provider"; root: string }
  | { fn: null; reason: "not-found" }
  | { fn: null; reason: "ambiguous"; roots: string[] };

export interface ResolveOptions {
  /**
   * Skip the method-leaf fallback: another catalog row owns the function at
   * `<dotPath>.<method>`, so it is not this row's. See `ownsMethodLeaf`.
   */
  skipMethodLeaf?: boolean;
}

/**
 * True when the catalog holds a row at `<dotPath>.<method>` for the same
 * provider and method. That row reaches the method-named leaf by its own
 * path, so the row at `<dotPath>` must not fall back to it: elevenlabs
 * `get...ragIndex` is `{ overview, get }`, and `get` there is the document
 * endpoint of the `...ragIndex.get` row, not the overview.
 */
export function ownsMethodLeaf(
  rows: ReadonlyArray<Pick<EndpointTsvRow, "provider" | "method" | "dotPath">>,
  row: Pick<EndpointTsvRow, "provider" | "method" | "dotPath">
): boolean {
  const leaf = `${row.dotPath}.${row.method.toLowerCase()}`;
  return rows.some(
    (other) =>
      other.provider === row.provider &&
      other.method === row.method &&
      other.dotPath === leaf
  );
}

/**
 * Try the catalog path first. Some sub-providers sit at a root key missing
 * from their dot paths (KIE's `suno` tree serves `api.v1.generate`).
 * In that case accept only a unique function across the root keys.
 */
export function resolveEndpoint(
  provider: InstantiatedProvider,
  method: string,
  dotPath: string,
  options: ResolveOptions = {}
): EndpointResolution {
  const direct = resolveByPath(provider, method, dotPath, options);
  if (direct) return { fn: direct, via: "path" };
  const m = method.toLowerCase();
  const segs = dotPath.split(".");
  const root = provider as Record<string, unknown>;
  const found = new Map<EndpointFn, string[]>();
  for (const key of Object.keys(root).sort()) {
    if (HTTP_KEYS.has(key)) continue;
    const sub = root[key];
    if (!sub || typeof sub !== "object") continue;
    const subMethod = (sub as Record<string, unknown>)[m];
    if (!subMethod) continue;
    const fn = walkPath(subMethod, segs);
    if (fn) found.set(fn, [...(found.get(fn) ?? []), key]);
  }
  if (found.size === 1) {
    const [[fn, keys]] = [...found.entries()];
    return { fn, via: "sub-provider", root: keys[0] };
  }
  if (found.size > 1)
    return {
      fn: null,
      reason: "ambiguous",
      roots: [...found.values()].flat().sort(),
    };
  return { fn: null, reason: "not-found" };
}

export function resolveEndpointFn(
  provider: InstantiatedProvider,
  method: string,
  dotPath: string,
  options: ResolveOptions = {}
): EndpointFn | null {
  return resolveEndpoint(provider, method, dotPath, options).fn;
}

// Providers don't all share the same shape: most expose a `post`/`get`/...
// namespace at the root, but `fal` nests POSTs under `.run.*` as well, `free`
// has no method namespace at all, and `kie` re-exports endpoints under
// per-sub-provider roots (`claude`, `veo`, `suno`, `chat`).
function resolveByPath(
  provider: InstantiatedProvider,
  method: string,
  dotPath: string,
  options: ResolveOptions
): EndpointFn | null {
  const m = method.toLowerCase();
  const segs = dotPath.split(".");
  const root = provider as Record<string, unknown>;
  const candidates: Array<unknown> = [
    root[m], // standard: provider.post.<dotPath>
    (root[m] as Record<string, unknown> | undefined)?.run, // fal: provider.post.run.<dotPath>
    root, // free: provider.<dotPath>
  ];
  // kie style A: first segment of dotPath is a sub-provider ("claude", "veo",
  // ...) that has its own method namespace. Try provider.<sub>.<method>.<rest>.
  if (segs.length > 1) {
    const sub = root[segs[0]];
    if (sub && typeof sub === "object") {
      const subMethod = (sub as Record<string, unknown>)[m];
      if (subMethod) {
        const fn = walkPath(subMethod, segs.slice(1));
        if (fn) return fn;
      }
    }
  }
  for (const c of candidates) {
    const fn = options.skipMethodLeaf
      ? walkPath(c, segs)
      : walkPathOrMethodLeaf(c, segs, m);
    if (fn) return fn;
  }
  // kie style B: sub-provider key is one of the URL path segments rather than
  // the leading segment (e.g. dotPath `api.v1.veo.generate` lives at
  // `provider.veo.post.api.v1.veo.generate`). Try every top-level non-method
  // key as a candidate sub-provider root.
  for (const key of Object.keys(root)) {
    if (HTTP_KEYS.has(key)) continue;
    if (!segs.includes(key)) continue;
    const sub = root[key];
    if (!sub || typeof sub !== "object") continue;
    const subMethod = (sub as Record<string, unknown>)[m];
    if (!subMethod) continue;
    const fn = walkPath(subMethod, segs);
    if (fn) return fn;
  }
  return null;
}

function walkPathOrMethodLeaf(
  root: unknown,
  segments: string[],
  method: string
): EndpointFn | null {
  let cur: unknown = root;
  for (const segment of segments) {
    if (cur === null || cur === undefined) return null;
    const t = typeof cur;
    if (t !== "object" && t !== "function") return null;
    cur = (cur as Record<string, unknown>)[segment];
  }
  if (typeof cur === "function") return cur as EndpointFn;
  if (cur === null || cur === undefined) return null;
  const t = typeof cur;
  if (t !== "object" && t !== "function") return null;
  const methodLeaf = (cur as Record<string, unknown>)[method];
  return typeof methodLeaf === "function" ? (methodLeaf as EndpointFn) : null;
}

// `{query}` is not a path segment: across every provider it is the placeholder
// for the query string that the endpoint function builds internally from its
// request object (`const query = buildQuery({...}); `...${query}``). Treating it
// as a path param used to make the call `fn(queryString, body)` instead of
// `fn(req, signal)`, which dropped all filters and routed the body into the
// AbortSignal slot (`signal.addEventListener is not a function`). Skip it so the
// request fields are exposed at the top level and passed straight through as the
// request object.
const RESERVED_QUERY_PARAM = "query";

export function extractPathParams(url: string): string[] {
  const out: string[] = [];
  for (const match of url.matchAll(PATH_PARAM_RE)) {
    if (match[1] === RESERVED_QUERY_PARAM) continue;
    out.push(match[1]);
  }
  return out;
}

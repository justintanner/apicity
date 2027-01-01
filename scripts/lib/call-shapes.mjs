/**
 * Pure classifier behind `packages/cli/src/call-shapes.ts`.
 *
 * The CLI never guesses how a `{placeholder}` in an endpoint's URL binds to its
 * function signature. A catalog URL alone cannot tell whether an input is a
 * separate argument or part of the request. Some are a leading positional
 * argument (`fn(taskId, req)`), some are a property of the request object
 * (`fn({ bucket, key })`), and some are a credential the factory substitutes
 * and a caller must never be asked for (`telegram` `{token}`).
 *
 * This module holds the rules and nothing else: no filesystem, no ts-morph, no
 * provider import. `scripts/gen-call-shapes.mjs` feeds it the signature facts
 * it reads off each endpoint's leaf, and the unit tests exercise it directly.
 */

/**
 * Placeholders the provider factory fills from its own credential. They are
 * neither a flag nor a request property: exposing one would ask a caller to
 * re-type a secret the factory already holds.
 */
export const INJECTED_PLACEHOLDERS = {
  telegram: ["token"],
  thesportsdb: ["apiKey"],
};

/**
 * Providers whose endpoint source is vendored from another provider, so the
 * walker resolves their leaves under the donor's name. `b2` re-exports the
 * `s3` signing/transport/schema source verbatim and is deliberately excluded
 * from the endpoint walk (it is docs-only in the tsv), so its 38
 * placeholder-carrying rows have no leaf of their own to read.
 */
export const PROVIDER_SOURCE_ALIASES = {
  b2: {
    donor: "s3",
    why: "b2 vendors the s3 S3-compatible source; identical dotPaths and signatures.",
  },
};

/**
 * Per-row rulings for placeholders and parameters the rules cannot reach, keyed
 * `provider\tmethod\tdotPath`. Every entry carries a `why` so the next reader
 * can check it against the leaf instead of trusting it.
 *
 * `placeholders` maps a placeholder name to its ruling:
 *   `{ kind: "field", property }` | `{ kind: "positional", param, optional }`
 *   | `{ kind: "injected" }` | `{ kind: "derived" }`
 */
export const OVERRIDES = {
  // --- the walker's synthesized `{param}` -----------------------------------
  // `scripts/endpoint-map.mjs` writes `{param}` for a URL segment it cannot
  // name (a non-literal interpolation). The placeholder therefore carries no
  // information at all, and each of these rows says what the leaf actually
  // interpolates there. A repeated `{param}` takes an array: one ruling per
  // occurrence, in URL order.
  "fal\tDELETE\tv1.models.requests.payloads": {
    why: "Synthesized {param}; the leaf interpolates params.request_id.",
    placeholders: { param: { kind: "field", property: "request_id" } },
  },
  "fal\tPOST\tv1.serverless.files.uploadLocal": {
    why: "Synthesized {param}; the leaf interpolates params.target_path.",
    placeholders: { param: { kind: "field", property: "target_path" } },
  },
  "fal\tPOST\tv1.serverless.files.uploadUrl": {
    why: "Synthesized {param}; the leaf interpolates params.file.",
    placeholders: { param: { kind: "field", property: "file" } },
  },
  "fireworks\tGET\tinference.v1.accounts.supervisedFineTuningJobs": {
    why: "Synthesized {param} twice: req.accountId then req.jobId.",
    placeholders: {
      param: [
        { kind: "field", property: "accountId" },
        { kind: "field", property: "jobId" },
      ],
    },
  },
  "fireworks\tDELETE\tinference.v1.accounts.supervisedFineTuningJobs": {
    why: "Synthesized {param} twice: req.accountId then req.jobId.",
    placeholders: {
      param: [
        { kind: "field", property: "accountId" },
        { kind: "field", property: "jobId" },
      ],
    },
  },
  "fireworks\tPOST\tinference.v1.accounts.supervisedFineTuningJobs.resume": {
    why: "Synthesized {param} twice: req.accountId then req.jobId.",
    placeholders: {
      param: [
        { kind: "field", property: "accountId" },
        { kind: "field", property: "jobId" },
      ],
    },
  },
  "s3\tGET\tbuckets.listDirectory": {
    why: "Synthesized {param} is the s3express-control host's region segment, taken from the factory's region option, not from the caller.",
    placeholders: { param: { kind: "derived" } },
  },
  "s3\tGET\tbuckets.createSession": {
    why: "Both synthesized {param} segments form the s3express zonal host, derived by s3ExpressZonalBase from req.bucket and the factory's region option; only {bucket} is a caller input.",
    placeholders: { param: { kind: "derived" } },
  },
  "s3\tPUT\tobjects.rename": {
    why: "Both synthesized {param} segments form the s3express zonal host, derived by s3ExpressZonalBase from req.bucket and the factory's region option; only {bucket} and {key} are caller inputs.",
    placeholders: { param: { kind: "derived" } },
  },
  "s3\tPOST\tobjectLambda.writeGetObjectResponse": {
    why: "The object-lambda host is `${req.requestRoute}.s3-object-lambda.${opts.region}`: the first synthesized {param} is a request field, the second the factory's region option.",
    placeholders: {
      param: [{ kind: "field", property: "requestRoute" }, { kind: "derived" }],
    },
  },
  "alibaba\tWS\tapiWs.v1.live": {
    why: "{WorkspaceId} is the first label of the workspace host, taken from the factory's baseURL option, not from the caller.",
    placeholders: { WorkspaceId: { kind: "derived" } },
  },

  // --- placeholders named after a local, not a request property -------------
  "dolthub\tGET\tapi.v2.operations.get": {
    why: "The URL comment names the local `operationId`; the leaf reads req.id.",
    placeholders: { operationId: { kind: "field", property: "id" } },
  },
  "dolthub\tGET\tv1alpha1.sql.read": {
    why: "The URL comment names the local `refPath`, built as `/${req.ref}` when req.ref is set; the caller supplies `ref`.",
    placeholders: { refPath: { kind: "field", property: "ref" } },
  },
  "google\tPOST\tv1.projects.locations.publishers.google.models.generateContent":
    {
      why: "The regional host prefix `{region}` is derived by resolveLocationBaseURL from the `location` path parameter.",
      placeholders: { region: { kind: "derived" } },
    },
  "google\tPOST\tv1.projects.locations.publishers.google.models.predictLongRunning":
    {
      why: "The regional host prefix `{region}` is derived by resolveLocationBaseURL from the `location` path parameter.",
      placeholders: { region: { kind: "derived" } },
    },
  "google\tPOST\tv1.projects.locations.publishers.google.models.fetchPredictOperation":
    {
      why: "The regional host prefix `{region}` is derived by resolveLocationBaseURL from the `location` path parameter.",
      placeholders: { region: { kind: "derived" } },
    },
  // --- parameters that are not a URL placeholder ----------------------------
  // `parameters` maps a parameter name to its ruling:
  //   `{ kind: "argument", type, files? }` | `{ kind: "unexposed" }`
  "anthropic\tPOST\tv1.skills.create": {
    why: "files is AnthropicSkillFile[]: each item is { path, data: Blob }.",
    parameters: {
      files: { kind: "argument", type: "json", files: ["[].data"] },
    },
  },
  "anthropic\tPOST\tv1.skills.versions.create": {
    why: "files is AnthropicSkillFile[]: each item is { path, data: Blob }.",
    parameters: {
      files: { kind: "argument", type: "json", files: ["[].data"] },
    },
  },
  "fal\tPOST\tv1.serverless.logs.stream": {
    why: "The optional second parameter is the label-filter array sent as the POST body; the CLI does not expose it yet.",
    parameters: { body: { kind: "unexposed" } },
  },
  "fireworks\tPOST\tinference.v1.accounts.deployedModels.create": {
    why: "The optional options object carries query flags (replaceMergedAddon); the CLI does not expose it yet.",
    parameters: { options: { kind: "unexposed" } },
  },
  "fireworks\tPOST\tinference.v1.accounts.deployments.create": {
    why: "The optional options object carries query flags (deploymentId, validateOnly, ...); the CLI does not expose it yet.",
    parameters: { options: { kind: "unexposed" } },
  },
  "fireworks\tPATCH\tinference.v1.accounts.evaluators.update": {
    why: "The optional options object carries a query flag (prepareCodeUpload); the CLI does not expose it yet.",
    parameters: { options: { kind: "unexposed" } },
  },
  "fireworks\tPOST\tinference.v1.accounts.users.create": {
    why: "The optional options object carries a query field (userId); the CLI does not expose it yet.",
    parameters: { options: { kind: "unexposed" } },
  },
};

/** `{query}` is the query string the endpoint builds itself, never an input. */
export const RESERVED_QUERY_PLACEHOLDER = "query";

/**
 * Overload parameter names fold two or more calling conventions into one
 * TypeScript parameter (`idOrOpts`, `reqOrId`, `modelIdOrSignal`,
 * `paramsOrIdOrSignal`). They are internal implementation names and must never
 * appear as a URL placeholder or public CLI flag.
 */
export const INTERNAL_OVERLOAD_NAME_RE = /Or[A-Z]/;

const NON_ID_OVERLOAD_PARTS = new Set([
  "req",
  "request",
  "opts",
  "options",
  "params",
  "query",
  "signal",
  "body",
  "input",
]);

export function isInternalOverloadName(name) {
  return INTERNAL_OVERLOAD_NAME_RE.test(String(name ?? ""));
}

/**
 * Derive the plain public flag name from an overloaded parameter name
 * (`idOrOpts` → `id`, `reqOrId` → `id`, `modelIdOrSignal` → `modelId`,
 * `paramsOrConditionIdOrSignal` → `conditionId`). Returns `null` when the name
 * does not isolate a single non-internal identifier so the generator refuses
 * rather than guessing.
 */
export function plainOverloadParamName(paramName) {
  if (!paramName) return null;
  if (!isInternalOverloadName(paramName)) return paramName;
  const parts = String(paramName)
    .split(/Or(?=[A-Z])/)
    .map((part) => part[0].toLowerCase() + part.slice(1))
    .filter((part) => !NON_ID_OVERLOAD_PARTS.has(part));
  if (parts.length !== 1) return null;
  const candidate = parts[0];
  return isInternalOverloadName(candidate) ? null : candidate;
}

const PLACEHOLDER_RE = /\{(\w+)\}/g;

/**
 * Every non-`{query}` placeholder occurrence in a URL, in order. A name repeats
 * only where `endpoint-map` synthesized `{param}` for two different segments,
 * which is why occurrences and not names are the unit of classification.
 */
export function placeholderOccurrences(fullUrl) {
  const out = [];
  for (const match of String(fullUrl ?? "").matchAll(PLACEHOLDER_RE)) {
    if (match[1] === RESERVED_QUERY_PLACEHOLDER) continue;
    out.push(match[1]);
  }
  return out;
}

/** Every non-`{query}` placeholder in a URL, in order, without duplicates. */
export function urlPlaceholders(fullUrl) {
  return [...new Set(placeholderOccurrences(fullUrl))];
}

/** `vector_store_id` → `vectorStoreId`. The one spelling shift providers make. */
export function toCamelCase(name) {
  return name.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

/** Either spelling of a name matches the other: `{vector_store_id}` is `vectorStoreId`. */
function sameName(a, b) {
  if (a === b) return true;
  return toCamelCase(a) === toCamelCase(b);
}

export function callShapeKey(provider, method, dotPath) {
  return `${provider}\t${method}\t${dotPath}`;
}

/**
 * Classify every placeholder of one endpoint.
 *
 * @param {object} row
 * @param {string} row.provider
 * @param {string} row.method    Upstream HTTP method, as the tsv spells it.
 * @param {string} row.dotPath
 * @param {string} row.fullUrl
 * @param {Array<{name: string, optional: boolean, isRequestObject: boolean,
 *   isStringUnion?: boolean, properties?: string[]}>} row.params  The leaf's
 *   declared parameters, in order, with `signal` already dropped.
 *   `properties` is the resolved key set of a request-object parameter, and
 *   `isStringUnion` marks the `string | Request` parameter of an overloaded
 *   endpoint.
 * @param {{param: string, path?: string} | null} [row.stringOverload] When the
 *   endpoint overloads a parameter on `typeof x === "string"` to dispatch a
 *   by-id call from its collection/create URL, the declared parameter name and
 *   overload path.
 * @param {object} [row.override] The `OVERRIDES` entry for this row, if any.
 * @returns {{positional: object[], fields: object[], injected: string[],
 *   derived: string[], unresolved: string[]}}
 */
export function classifyPlaceholders({
  provider,
  method,
  dotPath,
  fullUrl,
  params = [],
  stringOverload = null,
  override,
}) {
  const positional = [];
  const fields = [];
  const injected = [];
  const derived = [];
  const unresolved = [];

  const injectedForProvider = INJECTED_PLACEHOLDERS[provider] ?? [];
  const ruled = override?.placeholders ?? {};
  const seenByName = new Map();
  const claimedParams = new Set();

  for (const placeholder of placeholderOccurrences(fullUrl)) {
    const occurrence = seenByName.get(placeholder) ?? 0;
    seenByName.set(placeholder, occurrence + 1);

    if (isInternalOverloadName(placeholder)) {
      unresolved.push(placeholder);
      continue;
    }

    const ruling = rulingFor(ruled[placeholder], occurrence);
    if (ruling) {
      applyRuling(placeholder, ruling);
      continue;
    }
    // Without a per-occurrence ruling the rules below are name-based, so a
    // repeat would land in exactly the same bucket. Classify it once.
    if (occurrence > 0) continue;

    if (injectedForProvider.includes(placeholder)) {
      injected.push(placeholder);
      continue;
    }

    const param = params.find(
      (p) =>
        !p.isRequestObject &&
        !p.isStringUnion &&
        !claimedParams.has(p.name) &&
        sameName(p.name, placeholder)
    );
    if (param) {
      claimedParams.add(param.name);
      pushPositional(placeholder, param.name, param.optional);
      continue;
    }

    const property = findProperty(params, placeholder);
    if (property) {
      fields.push({ placeholder, property });
      continue;
    }

    // An overloaded endpoint folds its two calling conventions into one
    // `string | Request` parameter and branches on `typeof x === "string"`.
    // The string arm is this placeholder, and it is always optional: calling
    // the endpoint with the request object instead omits it.
    const union = params.filter(
      (p) => p.isStringUnion && !claimedParams.has(p.name)
    );
    if (union.length === 1) {
      claimedParams.add(union[0].name);
      pushPositional(placeholder, union[0].name, true);
      continue;
    }

    unresolved.push(placeholder);
  }

  // An overloaded endpoint whose default URL is the collection/create URL
  // still accepts an optional string ID in its first unclaimed overload slot.
  if (stringOverload?.param && !claimedParams.has(stringOverload.param)) {
    const rawParam = stringOverload.param;
    const publicName =
      override?.overload?.placeholder ?? plainOverloadParamName(rawParam);
    if (!publicName || isInternalOverloadName(publicName)) {
      unresolved.push(rawParam);
    } else {
      claimedParams.add(rawParam);
      const entry = {
        placeholder: publicName,
        param: publicName,
        optional: true,
      };
      if (rawParam !== publicName) entry.alias = rawParam;
      positional.push(entry);
    }
  }

  // Never emit an internal overload name in any public field.
  for (const entry of positional) {
    if (
      isInternalOverloadName(entry.placeholder) ||
      isInternalOverloadName(entry.param)
    ) {
      unresolved.push(entry.param);
    }
  }
  for (const entry of fields) {
    if (
      isInternalOverloadName(entry.placeholder) ||
      isInternalOverloadName(entry.property)
    ) {
      unresolved.push(entry.property);
    }
  }

  return { positional, fields, injected, derived, unresolved };

  /** A repeated placeholder may carry one ruling per occurrence. */
  function rulingFor(entry, occurrence) {
    if (!entry) return null;
    return Array.isArray(entry) ? (entry[occurrence] ?? null) : entry;
  }

  function pushPositional(placeholder, param, optional) {
    if (isInternalOverloadName(param)) {
      const publicName = isInternalOverloadName(placeholder)
        ? plainOverloadParamName(param)
        : placeholder;
      if (!publicName) {
        unresolved.push(param);
        return;
      }
      const entry = {
        placeholder: publicName,
        param: publicName,
        optional: Boolean(optional),
      };
      if (param !== publicName) entry.alias = param;
      positional.push(entry);
      return;
    }
    const entry = { placeholder, param, optional: Boolean(optional) };
    if (param !== placeholder) entry.alias = placeholder;
    positional.push(entry);
  }

  function applyRuling(placeholder, ruling) {
    if (ruling.kind === "positional") {
      pushPositional(placeholder, ruling.param, ruling.optional);
      return;
    }
    if (ruling.kind === "field") {
      fields.push({ placeholder, property: ruling.property });
      return;
    }
    if (ruling.kind === "injected") {
      injected.push(placeholder);
      return;
    }
    if (ruling.kind === "derived") {
      derived.push(placeholder);
      return;
    }
    throw new Error(
      `Unknown override ruling "${ruling.kind}" for ${callShapeKey(provider, method, dotPath)}`
    );
  }
}

function findProperty(params, placeholder) {
  for (const param of params) {
    if (!param.isRequestObject || !param.properties) continue;
    const hit = param.properties.find((prop) => sameName(prop, placeholder));
    if (hit) return hit;
  }
  return null;
}

const KIE_WRAPPED_REQUEST =
  "The walker cannot follow Object.assign to the separate function declaration. It takes one request object.";

/**
 * Rows whose leaf the walker yields no readable signature for, keyed
 * `provider\tmethod\tdotPath`. Their arguments cannot be checked, so each one
 * is named here with the reason, and the list is exact: a row that gains a
 * readable leaf must leave it.
 */
export const UNWALKED_ROWS = {
  "binance\tGET\tpublic.coinMFutures.dapi.v1.ping":
    "The walker yields this leaf under another dotPath; it takes only a signal.",
  "kie\tPOST\tapi.fileBase64Upload": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.fileStreamUpload": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.fileUrlUpload": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.common.downloadUrl": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.flux.kontext.generate": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.gpt4oImage.downloadUrl": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.gpt4oImage.generate": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.jobs.createTask": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.omni.audio.create": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.omni.character.create": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.runway.extend": KIE_WRAPPED_REQUEST,
  "kie\tPOST\tapi.v1.runway.generate": KIE_WRAPPED_REQUEST,
};

/** `mediaId` → `media_id`. The other spelling a caller may type. */
export function toSnakeCase(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

const ARGUMENT_TYPES = new Set([
  "string",
  "number",
  "boolean",
  "string[]",
  "json",
  "file",
]);

/**
 * Account for every parameter of one endpoint that no URL placeholder binds.
 *
 * Each one must be the request object (at most one per endpoint), a declared
 * argument the CLI reads out of `--data`, or an optional parameter a ruling
 * marks `unexposed`. Anything else lands in `unresolved`: the generator then
 * refuses to write, so a function cannot take an input the catalog hides.
 *
 * @param {object} input
 * @param {Array<object>} [input.params]  Declared parameters, signal dropped.
 * @param {Array<{param: string, alias?: string, optional?: boolean}>} [input.positional]
 *   Placeholder positionals.
 * @param {object} [input.override]  The row's OVERRIDES entry, if any.
 * @returns {{arguments: object[], body: "none" | undefined,
 *   unresolved: Array<{param: string, reason: string}>}}
 */
export function classifyParameters({ params = [], positional = [], override }) {
  const args = [];
  const unresolved = [];
  const rulings = override?.parameters ?? {};
  // An overload flag such as --id uses its SDK parameter name (idOrOpts)
  // as the legacy alias. Match the actual signature, including that case.
  const bound = new Set(
    positional.map((entry) =>
      isInternalOverloadName(entry.alias) ? entry.alias : entry.param
    )
  );
  const requests = [];
  let positionalsArePrimitive = true;
  let seenUnbound = false;

  for (const name of Object.keys(rulings)) {
    if (!params.some((param) => param.name === name)) {
      unresolved.push({ param: name, reason: "stale-ruling" });
    }
  }

  for (const param of params) {
    if (param.afterSignal) {
      unresolved.push({ param: param.name, reason: "declared-after-signal" });
      continue;
    }
    if (bound.has(param.name)) {
      if (seenUnbound) {
        unresolved.push({
          param: param.name,
          reason: "positional-after-argument",
        });
      }
      if (param.kind !== "primitive") positionalsArePrimitive = false;
      continue;
    }
    seenUnbound = true;

    const ruling = rulings[param.name];
    if (ruling?.kind === "unexposed") {
      if (!param.optional) {
        unresolved.push({ param: param.name, reason: "unexposed-required" });
      }
      continue;
    }
    if (ruling?.kind === "argument") {
      if (!ARGUMENT_TYPES.has(ruling.type)) {
        unresolved.push({ param: param.name, reason: "unknown-argument-type" });
        continue;
      }
      args.push(argument(param, ruling.type, ruling.files));
      continue;
    }
    if (ruling) {
      unresolved.push({ param: param.name, reason: "unknown-ruling" });
      continue;
    }

    if (param.kind === "request" || param.kind === "named") {
      requests.push(param);
      continue;
    }
    if (param.kind === "primitive" && param.primitive) {
      args.push(argument(param, param.primitive));
      continue;
    }
    if (param.kind === "string[]") {
      args.push(argument(param, "string[]"));
      continue;
    }
    if (param.kind === "binary") {
      args.push(argument(param, "file"));
      continue;
    }
    unresolved.push({ param: param.name, reason: "unclassified-parameter" });
  }

  for (const extra of requests.slice(1)) {
    unresolved.push({ param: extra.name, reason: "second-request-object" });
  }
  // A row takes declared arguments or a request object, never both: nothing
  // says which properties of one --data object would go where.
  if (args.length > 0 && requests.length > 0) {
    unresolved.push({
      param: args[0].param,
      reason: "argument-with-request-object",
    });
  }
  if (args.length > 0 && positional.some((entry) => entry.optional)) {
    unresolved.push({
      param: args[0].param,
      reason: "argument-with-optional-positional",
    });
  }

  const body =
    requests.length === 0 && positionalsArePrimitive ? "none" : undefined;
  return { arguments: args, body, unresolved };

  function argument(param, type, files) {
    const entry = { param: param.name };
    const alias = toSnakeCase(param.name);
    if (alias !== param.name) entry.alias = alias;
    entry.index = param.position;
    entry.optional = Boolean(param.optional);
    entry.type = type;
    if (files) entry.files = files;
    return entry;
  }
}

/**
 * Classify a whole tsv.
 *
 * `lookup(row)` answers the leaf facts for one row, or `null` when no leaf
 * could be identified. A row whose leaf is missing, whose placeholders do not
 * all classify, or whose function takes a parameter nothing accounts for lands
 * in `unresolved` — the generator prints those and refuses to write rather
 * than guessing. A row gets a table entry only when it has something to bind
 * or to refuse: a placeholder, an argument, or no request object at all.
 *
 * @returns {{shapes: Map<string, object>, unresolved: object[]}}
 */
export function classifyAll(rows, lookup, unwalked = {}) {
  const shapes = new Map();
  const unresolved = [];
  const unwalkedSeen = new Set();

  for (const row of rows) {
    const placeholders = urlPlaceholders(row.fullUrl);
    const key = callShapeKey(row.provider, row.method, row.dotPath);
    const badUrlPlaceholders = placeholders.filter(isInternalOverloadName);
    if (badUrlPlaceholders.length > 0) {
      unresolved.push({
        key,
        reason: "internal-overload-placeholder",
        placeholders: badUrlPlaceholders,
      });
      continue;
    }

    // The CLI never opens a WebSocket session, so a WS row binds nothing.
    if (row.method === "WS" && placeholders.length === 0) continue;

    const leaf = lookup(row);
    const override = OVERRIDES[key];
    if (!leaf) {
      if (placeholders.length === 0 && unwalked[key]) {
        unwalkedSeen.add(key);
        continue;
      }
      unresolved.push({ key, reason: "no-leaf", placeholders });
      continue;
    }
    if (unwalked[key]) {
      unresolved.push({ key, reason: "stale-unwalked-row", placeholders });
      continue;
    }

    const shape = classifyPlaceholders({
      ...row,
      params: leaf.params,
      stringOverload: leaf.stringOverload ?? null,
      override,
    });
    if (shape.unresolved.length > 0) {
      unresolved.push({
        key,
        reason: "unclassified-placeholder",
        placeholders: shape.unresolved,
        params: leaf.params.map((p) => p.name),
      });
      continue;
    }

    const rest =
      row.method === "WS"
        ? { arguments: [], body: undefined, unresolved: [] }
        : classifyParameters({
            params: leaf.params,
            positional: shape.positional,
            override,
          });
    if (rest.unresolved.length > 0) {
      unresolved.push({
        key,
        reason: rest.unresolved.map((item) => item.reason).join(", "),
        placeholders,
        params: rest.unresolved.map((item) => item.param),
      });
      continue;
    }

    if (
      placeholders.length === 0 &&
      shape.positional.length === 0 &&
      rest.arguments.length === 0 &&
      rest.body === undefined
    ) {
      continue;
    }

    const entry = {
      provider: row.provider,
      method: row.method,
      dotPath: row.dotPath,
      positional: shape.positional,
      fields: shape.fields,
      injected: shape.injected,
      derived: shape.derived,
    };
    if (rest.arguments.length > 0) entry.arguments = rest.arguments;
    if (rest.body !== undefined) entry.body = rest.body;
    shapes.set(key, entry);
  }

  for (const key of Object.keys(unwalked)) {
    if (
      !unwalkedSeen.has(key) &&
      !unresolved.some((item) => item.key === key)
    ) {
      unresolved.push({ key, reason: "stale-unwalked-row", placeholders: [] });
    }
  }

  return { shapes, unresolved };
}

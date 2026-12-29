// What packages refuse by checks of their own, read from their source: each
// function here is quoted where a rule stands for it. `infer.mjs` learns the
// rest from the probes: a missing key, a missing request, a request that
// does not meet its schema.
//
// Keys are `provider METHOD dotPath`. `first` holds the rules a package looks
// at before the request's schema, `then` those after it. The vectors hold
// every rule against what the package did.

/** An error made by a package's own class for a request it does not send. */
function badRequest(name, message, body = null) {
  return { name, message, status: 400, body };
}

/** google.ts `assertValidProjectLocationModel` and its like. */
function vertexParameter(name, pattern, message) {
  return {
    cause: "badParameter",
    name,
    pattern,
    error: badRequest("GoogleError", `Google Vertex ${message}`),
  };
}

// `!project.trim()`
const VERTEX_PROJECT = vertexParameter(
  "project",
  "\\S",
  "project ID must not be empty"
);
const VERTEX_MODEL = vertexParameter(
  "model",
  "\\S",
  "model ID must not be empty"
);
const VERTEX_INTERACTION = vertexParameter(
  "id",
  "\\S",
  "interaction ID must not be empty"
);
// location.ts `VERTEX_LOCATION_RE`
const VERTEX_LOCATION = vertexParameter(
  "location",
  "^[a-z0-9-]+$",
  "location must be a non-empty region, multi-region or 'global' (e.g. 'us', 'us-central1')"
);

/** google.ts: what a model takes, which the schema does not know. */
const GOOGLE_MODEL_LIMITS = {
  cause: "rejected",
  check: "assertValidGenerateContentModelRequest",
  given: [{ parameter: "model" }, { field: [] }],
  error: badRequest("GoogleError", "{issue}"),
};

/** `ids.map(…)` in place of a missing `list`, whatever `ids` holds. */
function unmappable(ids, list) {
  const trips = (kinds, message) => ({
    cause: "oddField",
    fields: [[ids]],
    kinds,
    when: { path: [list], is: "absent" },
    error: { name: "TypeError", message },
  });
  return [
    trips(["null"], "Cannot read properties of null (reading 'map')"),
    trips(["object", "string", "scalar"], `${ids}.map is not a function`),
  ];
}

const REGIONAL = [VERTEX_PROJECT, VERTEX_LOCATION, VERTEX_MODEL];
const MODELS = "v1.projects.locations.publishers.google.models";
const GLOBAL = "v1.projects.locations.global";

/** simplefunctions.ts `createLocalError` */
function localError(status, error) {
  return {
    name: "SimpleFunctionsError",
    message: `SimpleFunctions API error ${status}: ${error}`,
    status,
    body: { error },
  };
}

/** simplefunctions.ts `requireApiKey` for part of a request. */
function lockedWithoutKey(what, when) {
  const error = `${what} requires a valid API key. Add header: Authorization: Bearer sf_live_xxx`;
  return { cause: "noCredential", when, error: localError(401, error) };
}

/** simplefunctions.ts `parseTicker` */
const TICKER = {
  first: [
    { cause: "invalid", name: "ticker", error: localError(400, "{issue}") },
  ],
};

const OWN_CHECKS = {
  // `for (const file of files)`
  "anthropic POST v1.skills.create": {
    then: [
      {
        cause: "noField",
        fields: [["files"]],
        error: { name: "TypeError", message: "files is not iterable" },
      },
    ],
  },
  // dolthub.ts reads `from_branch.database.owner`, and the same of `to_branch`.
  "dolthub POST api.v2.databases.pulls.create": {
    then: ["from_branch", "to_branch"].map((branch) => ({
      cause: "noField",
      fields: [[branch, "database"]],
      error: {
        name: "TypeError",
        message: "Cannot read properties of undefined (reading 'owner')",
      },
    })),
  },
  // fal.ts `refuseGetPayloads`: fal has no GET here; refuses and sends nothing.
  "fal GET v1.models.requests.payloads": {
    first: [
      {
        cause: "asked",
        error: {
          name: "FalError",
          message:
            "Nothing was sent: fal has no GET for a request's payloads. To erase " +
            "a request's stored input and output for good, call " +
            "v1.models.requests.payloads, which sends DELETE.",
          status: 405,
          body: null,
          extra: { type: "not_implemented" },
        },
      },
    ],
  },
  [`google POST ${MODELS}.generateContent`]: {
    first: REGIONAL,
    then: [GOOGLE_MODEL_LIMITS],
  },
  [`google POST ${MODELS}.predictLongRunning`]: { first: REGIONAL },
  [`google POST ${MODELS}.fetchPredictOperation`]: { first: REGIONAL },
  // google.ts parses first here, then `assertValidProjectGenerateContentRequest`.
  [`google POST ${GLOBAL}.publishers.google.models.generateContent`]: {
    then: [VERTEX_PROJECT, VERTEX_MODEL, GOOGLE_MODEL_LIMITS],
  },
  [`google POST ${GLOBAL}.interactions`]: { first: [VERTEX_PROJECT] },
  [`google GET ${GLOBAL}.interactions`]: {
    first: [VERTEX_PROJECT, VERTEX_INTERACTION],
  },
  // kie.ts `inferMimeType`
  "kie POST api.fileStreamUpload": {
    then: [
      {
        cause: "noMediaType",
        error: badRequest(
          "KieError",
          "Cannot determine MIME type for: {value}"
        ),
      },
    ],
  },
  "simplefunctions GET api.public.market": {
    then: [lockedWithoutKey("refresh=true", { path: ["refresh"] })],
  },
  // `if (parsed.model && parsed.model !== "cheap" && !apiKey)`
  "simplefunctions GET api.public.query": {
    then: [
      lockedWithoutKey("Custom model tier", { path: ["model"], not: "cheap" }),
    ],
  },
  // simplefunctions.ts `encodePath`
  "simplefunctions GET api.agent.world.path": {
    then: [
      {
        cause: "rejected",
        check: "encodePath",
        given: [{ field: ["path"] }],
        error: localError(400, "{issue}"),
      },
    ],
  },
  "simplefunctions GET data.v1.candles": TICKER,
  "simplefunctions GET data.v1.markets.retrieve": TICKER,
  "simplefunctions GET data.v1.orderbook": TICKER,
  "simplefunctions GET data.v1.trades": TICKER,
  // xai.ts `normalizeImageEditRequest`
  "xai POST v1.images.edits": {
    first: unmappable("image_file_ids", "images"),
  },
  // xai.ts `applyVideoGenerationDefaults`: the first of these issues, and
  // then `normalizeVideoGenerateRequest`.
  "xai POST v1.videos.generations": {
    then: [
      {
        cause: "rejected",
        check: "collectXaiVideoReferenceIssues",
        given: [{ field: [] }],
        error: badRequest("XaiError", "{issue}"),
      },
      ...unmappable("reference_image_file_ids", "reference_images"),
    ],
  },
  // xai.ts: `if (req.file === undefined && req.url === undefined)`
  "xai POST v1.stt": {
    then: [
      {
        cause: "noField",
        fields: [["file"], ["url"]],
        error: badRequest("XaiError", "Either file or url is required"),
      },
    ],
  },
  "zaicoding POST api.coding.paas.v4.chat.completions": {
    then: [
      {
        cause: "asked",
        when: { path: ["stream"] },
        error: {
          name: "ZaiCodingError",
          message:
            "Streaming is not supported by this client; set stream:false or omit it.",
        },
      },
    ],
  },
};

/** The rules for one endpoint: `{first, then}`, both lists. */
export function ownChecks({ provider, method, dotPath }) {
  const { first = [], then = [] } =
    OWN_CHECKS[`${provider} ${method} ${dotPath}`] ?? {};
  return { first, then };
}

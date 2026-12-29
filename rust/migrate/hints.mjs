// Hand-written request bindings for what `infer.mjs` cannot learn from the
// probes alone: a header sent only when a flag is set, a query built from a
// list of comparisons, a body no probe happened to explain.
//
// A hint is not trusted. `infer.mjs` rebuilds every probe request with the
// binding it returns and keeps it only when all of them match the oracle, so
// a wrong hint leaves the endpoint unbound exactly as before.
//
// `patch(binding, { endpoint, probes, raw })` gets inference's closest
// attempt (`null` when it had none) and returns the binding to verify, or
// `null` to decline.
//
// `response(rule)` edits the response rule in place, and `answer` is the whole
// rule of an endpoint whose result no canned answer explains, usually the
// name of a hand-written reader (`apicity-core`'s `readers`). Nothing in
// JavaScript checks these: the Rust vector runner does, against every
// recorded outcome.

function key(endpoint) {
  return `${endpoint.provider} ${endpoint.method} ${endpoint.dotPath}`;
}

function header(binding, name) {
  return (binding?.headers ?? []).find((slot) => slot.name === name);
}

/** Send header `name` only when the request field at `path` is truthy. */
function headerWhen(name, path) {
  return (binding) => {
    const slot = header(binding, name);
    if (!slot) return null;
    slot.when = { path };
    return binding;
  };
}

const KIE_RESPONSES = new Set([
  "kie POST api.v1.responses",
  "kie POST codex.v1.responses",
  "kie POST grok.v1.responses",
  "kie POST openai.v1.responses",
  "kie POST xai.v1.responses",
]);

/**
 * Replace header `name` with the JSON of the request, less `omit`, in ASCII.
 */
function headerJson(name, omit) {
  return (binding) => {
    const slot = header(binding, name);
    if (!slot) return null;
    delete slot.value;
    delete slot.path;
    const rest = omit.length > 0 ? { omit } : {};
    slot.json = { from: [], ...rest, escapes: true };
    return binding;
  };
}

/**
 * openf1.ts `buildQuery`: the listed fields in order, then one pair per
 * `filters` entry, then `csv=true` only for `csv === true`. Inference reads
 * the filter pairs and `csv` of the richest probe as constants and fields.
 */
function openF1Query(binding) {
  if (!binding) return null;
  binding.query = (binding.query ?? [])
    .filter((slot) => slot.path !== undefined && slot.name !== "csv")
    .map(({ name, path }) => ({
      name,
      path,
      array: "repeat",
      sendsNull: true,
    }));
  binding.query.push({ name: "filters", comparisons: ["filters"] });
  binding.query.push({
    name: "csv",
    value: "true",
    when: { path: ["csv"], equals: true },
  });
  return binding;
}

/** openf1.ts `makeTokenRequest`: a two-field form, both always set. */
function openF1Token(binding, { endpoint }) {
  return {
    method: "POST",
    url: endpoint.fullUrl,
    path: {},
    query: [],
    headers: [
      { name: "content-type", value: "application/x-www-form-urlencoded" },
    ],
    body: {
      kind: "form",
      fields: [
        { name: "username", path: ["username"], always: true },
        { name: "password", path: ["password"], always: true },
      ],
    },
  };
}

/** Read the answer as `ok` for the requests `when` holds for. */
function answersAs(ok, when) {
  return (rule) => {
    rule.cases = [...(rule.cases ?? []), { when, ok }];
  };
}

const SIMPLEFUNCTIONS_TEXT_FIRST = new Set([
  "simplefunctions GET api.agent.feed",
  "simplefunctions GET api.agent.world",
  "simplefunctions GET api.agent.world.delta",
  "simplefunctions GET api.agent.world.path",
]);

const DROPBOX_UPLOADS = new Set([
  "dropbox POST files.upload",
  "dropbox POST files.uploadSession.start",
  "dropbox POST files.uploadSession.appendV2",
  "dropbox POST files.uploadSession.finish",
]);

/** Path slots read from request fields of the same name. */
function fieldSlots(names, encode = "component") {
  return Object.fromEntries(
    names.map((name) => [name, { from: "field", path: [name], encode }])
  );
}

/** A JSON body written field by field: `[wireName, requestField]` pairs. */
function jsonFields(pairs) {
  return {
    kind: "json",
    fields: pairs.map(([name, field]) => ({ name, path: [field] })),
  };
}

/** A whole binding for a JSON request no probe explained. */
function jsonRequest(endpoint, { path, headers, body }) {
  return {
    method: endpoint.method,
    url: endpoint.fullUrl,
    path,
    query: [],
    headers,
    body,
  };
}

const BEARER_JSON = [
  { name: "authorization", value: "Bearer {credential}" },
  { name: "content-type", value: "application/json" },
];

const DOLTHUB_V2_BODIES = {
  // dolthub.ts: `{ owner: req.newOwner }`
  "dolthub POST api.v2.databases.forks.create": [["owner", "newOwner"]],
  // dolthub.ts: `{ from_branch: req.fromBranch, to_branch: req.toBranch, q: req.query }`
  "dolthub POST api.v2.databases.sql.write": [
    ["from_branch", "fromBranch"],
    ["to_branch", "toBranch"],
    ["q", "query"],
  ],
};

/** dolthub.ts `pulls.create`: `{ database: { owner, name }, branch_name }`. */
function dolthubBranch(name) {
  const field = (...path) => ({ name: path.at(-1), path: [name, ...path] });
  return {
    name,
    fields: [
      {
        name: "database",
        fields: [field("database", "owner"), field("database", "name")],
      },
      field("branch_name"),
    ],
  };
}

function dolthubPull(binding, { endpoint }) {
  return jsonRequest(endpoint, {
    path: fieldSlots(["owner", "database"]),
    headers: BEARER_JSON,
    body: {
      kind: "json",
      fields: [
        { name: "title", path: ["title"] },
        { name: "description", path: ["description"] },
        dolthubBranch("from_branch"),
        dolthubBranch("to_branch"),
      ],
    },
  });
}

function dolthubV2Body(binding, { endpoint }) {
  return jsonRequest(endpoint, {
    path: fieldSlots(["owner", "database"]),
    headers: BEARER_JSON,
    body: jsonFields(DOLTHUB_V2_BODIES[key(endpoint)]),
  });
}

/** dolthub.ts: `req.ref ? \`/${encodeURIComponent(req.ref)}\` : ""`. */
function dolthubSqlRead(binding) {
  if (!binding?.path?.refPath) return null;
  binding.path.refPath = {
    from: "field",
    path: ["ref"],
    encode: "component",
    prefix: "/",
  };
  binding.query = [
    { name: "q", path: ["query"], array: "text", sendsNull: true },
  ];
  // `baseURL` stands for the origin: "https://www.dolthub.com".
  binding.base = "https://www.dolthub.com".length;
  binding.baseMode = "concat";
  return binding;
}

const ELEVENLABS_ORDER_BODIES = new Set([
  "elevenlabs PATCH v1.productions.orders.update",
  "elevenlabs POST v1.productions.orders.items.upsert",
]);

/** productions.ts: `makeJsonRequest(method, path, { request: req }, signal)`. */
function elevenLabsOrderBody(binding, { endpoint }) {
  return jsonRequest(endpoint, {
    path: {
      orderId: { from: "positional", name: "orderId", encode: "component" },
    },
    headers: [
      { name: "content-type", value: "application/json" },
      { name: "xi-api-key", value: "{credential}" },
    ],
    body: { kind: "json", from: [], absent: "own", wrap: "request" },
  });
}

const FAL_STORAGE_INITIATE = new Set([
  "fal POST storage.upload.initiate",
  "fal POST storage.upload.initiateMultipart",
]);

/**
 * fal.ts `storageInitiateCall`: `storage_type = "fal-cdn-v3"` goes in the
 * query through `encodeURIComponent`, `lifecycle` in a header as JSON when
 * set, and the body is `{ file_name, content_type }`.
 */
function falStorageInitiate(binding) {
  const lifecycle = header(binding, "x-fal-object-lifecycle");
  if (!lifecycle) return null;
  delete lifecycle.value;
  lifecycle.json = { from: ["lifecycle"] };
  lifecycle.when = { path: ["lifecycle"] };
  binding.query = [
    {
      name: "storage_type",
      path: ["storage_type"],
      default: "fal-cdn-v3",
      array: "text",
      sendsNull: true,
    },
  ];
  binding.queryEncode = "component";
  binding.body = jsonFields([
    ["file_name", "file_name"],
    ["content_type", "content_type"],
  ]);
  return binding;
}

/** fal.ts `queue.submit`: a header for each option that is set. */
function falQueueSubmit(binding) {
  if (!binding) return null;
  const given = (name, field) => ({
    name,
    path: [field],
    when: { path: [field] },
  });
  binding.headers = [
    { name: "authorization", value: "Key {credential}" },
    { name: "content-type", value: "application/json" },
    given("x-fal-queue-priority", "priority"),
    { name: "x-fal-request-timeout", path: ["timeout"], sendsNull: true },
    { name: "x-fal-no-retry", value: "1", when: { path: ["no_retry"] } },
    given("x-fal-runner-hint", "runner_hint"),
    given("x-fal-store-io", "store_io"),
    given("x-fal-object-lifecycle-preference", "object_lifecycle_preference"),
  ];
  binding.query = [{ ...given("fal_webhook", "webhook"), array: "text" }];
  binding.queryRest = null;
  binding.queryEncode = "component";
  binding.body = { kind: "json", from: ["input"], when: { path: ["input"] } };
  return binding;
}

/** freeMediaUpload.ts: `form.append("time", req.time ?? "1h")`. */
function litterboxTime(binding) {
  const parts = binding?.body?.parts ?? [];
  const at = parts.findIndex((entry) => entry.name === "time");
  if (at === -1) return null;
  parts[at] = { name: "time", path: ["time"], default: "1h" };
  return binding;
}

/** google.ts: `parsed.email ? \`/assets/${encodePathSegment(parsed.email)}\` : "/assets"`. */
function googleFlowAssetEmail(binding) {
  if (!binding) return null;
  binding.append = [{ path: ["email"], encode: "segment" }];
  // A text or a file as it is, anything else as JSON.
  binding.body = { kind: "fetch", from: ["body"] };
  // `baseURL` stands for "https://api.useapi.net/v1/google-flow".
  binding.base = "https://api.useapi.net/v1/google-flow".length;
  binding.baseMode = "concat";
  return binding;
}

/** google.ts: `query ? \`/jobs/${query}\` : "/jobs"`: the router wants the slash. */
function googleFlowJobsSlash(binding) {
  if (!binding) return null;
  binding.querySlash = true;
  return binding;
}

/** thesportsdb.ts `flagQueryValue`: a boolean goes out as `1` or `0`. */
function sportsDbSeasonFlags(binding) {
  if (!binding) return null;
  binding.query = [
    { name: "id", path: ["idLeague"] },
    ...["poster", "badge", "description"].map((name) => ({
      name,
      path: [name],
      map: "flag",
    })),
  ];
  return binding;
}

/**
 * youtube.ts `videosList`: `buildQuery({ part: part.join(","), id, chart,
 * maxResults, pageToken })`.
 */
function youtubeVideosList(binding) {
  if (!binding) return null;
  binding.query = ["part", "id", "chart", "maxResults", "pageToken"].map(
    (name) => ({ name, path: [name], array: "csv" })
  );
  return binding;
}

const FIREWORKS_AUDIO = {
  "fireworks POST inference.v1.audio.transcriptions": "transcriptions",
  "fireworks POST inference.v1.audio.translations": "translations",
};
const FIREWORKS_AUDIO_BATCH = {
  "fireworks POST inference.v1.audio.batch.transcriptions": "transcriptions",
  "fireworks POST inference.v1.audio.batch.translations": "translations",
};

/**
 * fireworks.ts `getAudioBaseURL`: the audio host, or the turbo host for
 * `model === "whisper-v3-turbo"`. `baseURL` does not move either; the
 * `audioBaseURL` option that does is not carried.
 */
function fireworksAudio(binding, { endpoint }) {
  if (!binding) return null;
  const leaf = FIREWORKS_AUDIO[key(endpoint)];
  binding.url = `https://audio-prod.api.fireworks.ai/v1/audio/${leaf}`;
  binding.urlCases = [
    {
      when: { path: ["model"], equals: "whisper-v3-turbo" },
      url: `https://audio-turbo.api.fireworks.ai/v1/audio/${leaf}`,
    },
  ];
  return binding;
}

/** fireworks.ts: `audioBatchBaseURL` is a fixed host. */
function fireworksAudioBatch(binding, { endpoint }) {
  if (!binding) return null;
  const leaf = FIREWORKS_AUDIO_BATCH[key(endpoint)];
  binding.url = `https://audio-batch.api.fireworks.ai/v1/audio/${leaf}`;
  return binding;
}

/** `image_file_id: "f"` sent as `image: { file_id: "f" }`. */
function fileId(field, to) {
  return { field, to, key: "file_id" };
}

const XAI_RENAMES = {
  "xai POST v1.images.edits": [
    fileId("image_file_id", "image"),
    { ...fileId("image_file_ids", "images"), each: true },
  ],
  "xai POST v1.videos.generations": [
    fileId("image_file_id", "image"),
    fileId("last_frame_file_id", "last_frame"),
    fileId("video_file_id", "video"),
    { ...fileId("reference_image_file_ids", "reference_images"), each: true },
  ],
  "xai POST v1.videos.edits": [fileId("video_file_id", "video")],
  "xai POST v1.videos.extensions": [fileId("video_file_id", "video")],
};

/** xai.ts `applyVideoGenerationDefaults`, zod.ts `computeXaiVideoModeGroups`. */
const XAI_VIDEO_MODEL = [
  ...[
    { path: ["reference_images"], is: "filled" },
    { path: ["reference_image_file_ids"], is: "filled" },
    { path: ["reference_audios"], is: "filled" },
    { path: ["last_frame"], is: "given" },
    { path: ["last_frame_file_id"], is: "given" },
    { path: ["keyframes"], is: "filled" },
  ].map((when) => ({
    name: "model",
    value: "grok-imagine-video-1.5",
    when,
  })),
  { name: "model", value: "grok-imagine-video-1.5-preview" },
];

/** xai.ts `normalizeImageEditRequest`, `normalizeVideo*Request`. */
function xaiFileIds(binding, { endpoint }) {
  if (!binding) return null;
  binding.rename = XAI_RENAMES[key(endpoint)];
  binding.body = { kind: "json", from: [] };
  if (key(endpoint) === "xai POST v1.images.edits") {
    binding.references = ["image", "images"];
  }
  if (key(endpoint) === "xai POST v1.videos.generations") {
    binding.defaults = XAI_VIDEO_MODEL;
  }
  return binding;
}

/** gamma.ts `keysetCursorParams`: `next_cursor` is sent as `after_cursor`. */
function gammaKeyset(binding, { endpoint }) {
  return {
    method: "GET",
    url: endpoint.fullUrl.replace("{query}", ""),
    path: {},
    rename: [{ field: "next_cursor", to: "after_cursor" }],
    query: [],
    queryRest: { from: [], array: "repeat" },
    headers: binding?.headers ?? [],
    body: { kind: "none" },
  };
}

/**
 * simplefunctions.ts `makeAuthenticatedRawRequest`: `req.body`, or the other
 * fields of a request without one, handed to `fetch` as it is.
 */
function simpleFunctionsProxy(binding) {
  if (!binding) return null;
  binding.headers = [
    { name: "authorization", value: "Bearer {credential}" },
    { name: "content-type", value: "application/json", ifJson: true },
  ];
  binding.body = { kind: "fetch", from: ["body"], orSelf: { omit: ["query"] } };
  return binding;
}

/** freeMediaUpload.ts: a random bin when the request names none. */
function filebinPath(binding) {
  if (!binding?.path?.bin) return null;
  binding.path.bin = {
    from: "field",
    path: ["bin"],
    encode: "component",
    generate: "filebin-bin",
  };
  return binding;
}

/** fal.ts `files.list`: `/serverless/files/list/${escapePath(params.dir)}`. */
function falFilesList(binding) {
  if (!binding) return null;
  binding.append = [{ path: ["dir"], encode: "path" }];
  binding.query = [];
  return binding;
}

/** google.ts `LYRIA_INTERACTION_HEADERS`: only for a model of that family. */
function lyriaRevision(binding) {
  if (!binding) return null;
  binding.headers.push({
    name: "api-revision",
    value: "2026-05-20",
    when: { path: ["model"], prefix: "lyria-" },
  });
  return binding;
}

/** kie.ts `omniAudioCreate`: one id under both of its names. */
function omniAudioIds(rule) {
  rule.twins = [
    ["data", "audioId"],
    ["data", "kieAudioId"],
  ];
}

/** anthropic.ts `skills.create`: `form.append("files[]", f.data, f.path)`. */
const SKILL_FILES = {
  name: "files[]",
  path: ["files"],
  each: true,
  iterates: true,
  item: ["data"],
  filename: { item: ["path"], sendsNull: true, default: "undefined" },
};

/** The skills endpoints that upload, by the path after `/v1`. */
const SKILL_UPLOADS = {
  "anthropic POST v1.skills.create": {
    url: "/skills",
    path: {},
    parts: [
      { name: "display_title", path: ["displayTitle"], always: true },
      SKILL_FILES,
    ],
  },
  "anthropic POST v1.skills.versions.create": {
    url: "/skills/{skillId}/versions",
    path: {
      skillId: { from: "positional", name: "skillId", encode: "component" },
    },
    parts: [SKILL_FILES],
  },
};

function skillUpload(binding, { endpoint }) {
  const { url, path, parts } = SKILL_UPLOADS[key(endpoint)];
  return {
    method: "POST",
    url: `https://api.anthropic.com/v1${url}`,
    baseKeepsSlash: true,
    path,
    query: [],
    headers: [
      { name: "anthropic-beta", value: "skills-2025-10-02" },
      { name: "anthropic-version", value: "2023-06-01" },
      { name: "x-api-key", value: "{credential}" },
    ],
    body: { kind: "multipart", parts },
  };
}

/** dropbox.ts: `new URLSearchParams({ client_id: opts.clientId, ...req })`. */
function dropboxToken() {
  return {
    method: "POST",
    url: "https://api.dropboxapi.com/oauth2/token",
    path: {},
    query: [],
    headers: [
      { name: "content-type", value: "application/x-www-form-urlencoded" },
    ],
    body: {
      kind: "form",
      fields: [
        { name: "client_id", option: "clientId" },
        { name: "", spread: true },
        { name: "client_secret", option: "clientSecret" },
      ],
    },
  };
}

/** google/src/location.ts `vertexLocationHost` */
const VERTEX_HOST = {
  from: "positional",
  name: "location",
  encode: "raw",
  map: {
    values: {
      global: "aiplatform.googleapis.com",
      us: "aiplatform.us.rep.googleapis.com",
      eu: "aiplatform.eu.rep.googleapis.com",
    },
    other: "{value}-aiplatform.googleapis.com",
  },
};

const VERTEX_MODELS = "v1.projects.locations.publishers.google.models";

/** The Vertex calls of a region. */
const VERTEX_CALLS = new Set(
  ["generateContent", "predictLongRunning", "fetchPredictOperation"].map(
    (leaf) => `google POST ${VERTEX_MODELS}.${leaf}`
  )
);

function vertexCall(binding, { endpoint }) {
  const leaf = endpoint.dotPath.split(".").pop();
  const slot = (name) => ({ from: "positional", name, encode: "component" });
  return {
    method: "POST",
    url: `https://{host}/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:${leaf}`,
    path: {
      host: VERTEX_HOST,
      project: slot("project"),
      location: slot("location"),
      model: slot("model"),
    },
    query: [],
    headers: [
      { name: "content-type", value: "application/json" },
      { name: "x-goog-api-key", value: "{credential}" },
    ],
    body: { kind: "json", from: [], absent: "none" },
  };
}

/** `form.append("file", file, req.filename)`: whatever that is, as text. */
const UPLOAD_NAME = {
  path: ["filename"],
  sendsNull: true,
  default: "undefined",
};

/** machgen.ts `upload`: a file without a type is sent as plain bytes. */
function machgenUpload() {
  return {
    method: "POST",
    url: "https://api.machgen.ai/api/v0/upload",
    path: {},
    query: [],
    headers: [{ name: "authorization", value: "Bearer {credential}" }],
    body: {
      kind: "multipart",
      parts: [
        {
          name: "file",
          path: ["file"],
          wraps: true,
          filename: UPLOAD_NAME,
          type: { keep: true, default: "application/octet-stream" },
        },
      ],
    },
  };
}

/** kie.ts `MIME_TYPES` */
const KIE_MIME_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  avi: "video/x-msvideo",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  m4a: "audio/mp4",
};

/** kie.ts `fileStreamUpload` */
function kieStreamUpload() {
  return {
    method: "POST",
    url: "https://kieai.redpandaai.co/api/file-stream-upload",
    path: {},
    query: [],
    headers: [{ name: "authorization", value: "Bearer {credential}" }],
    body: {
      kind: "multipart",
      parts: [
        {
          name: "file",
          path: ["file"],
          wraps: true,
          filename: UPLOAD_NAME,
          type: {
            path: ["mimeType"],
            extensionOf: ["filename"],
            types: KIE_MIME_TYPES,
          },
        },
        { name: "uploadPath", path: ["uploadPath"], always: true },
        { name: "fileName", path: ["fileName"], when: { path: ["fileName"] } },
      ],
    },
  };
}

/**
 * bach.ts `commit`: `req.files || req.items ? uploadForm(req) : req`, the form
 * without a Content-Type of the package's own.
 */
function bachUpload(binding, { endpoint }) {
  const each = (name) => ({ name, path: [name], each: true, iterates: true });
  return {
    method: "POST",
    url: endpoint.fullUrl,
    path: {},
    query: [],
    headers: [
      { name: "authorization", value: "Bearer {credential}" },
      { name: "content-type", value: "application/json", ifJson: true },
    ],
    body: {
      kind: "multipart",
      when: { path: ["files"], or: { path: ["items"] } },
      parts: [
        each("files"),
        {
          name: "items",
          path: ["items"],
          when: { path: ["items"] },
          jsonAlways: true,
        },
        each("image_names"),
        { name: "batch_id", path: ["batch_id"], sendsNull: true },
      ],
      otherwise: { kind: "json", from: [] },
    },
  };
}

/** Answers no canned one explains, and the reader that knows them. */
const READERS = {
  "dropbox POST files.download": "dropbox-download",
  "elevenlabs GET docs": "elevenlabs-redirect",
  "elevenlabs POST v1.textToDialogue.stream.withTimestamps": "elevenlabs-lines",
  "elevenlabs POST v1.textToSpeech.stream.withTimestamps": "elevenlabs-lines",
  "elevenlabs GET v1.user.subscription": "elevenlabs-subscription",
  "openai POST v1.realtime.calls": "openai-realtime-call",
  "polymarket GET clob.time": "polymarket-time",
  "tiktok-creative-center GET ads.creativeOne.report.creativeCenterGetTopContentsList":
    "tiktok-envelope",
  "tiktok-creative-center GET ads.creativeOne.report.getTopContentsOverview":
    "tiktok-envelope",
  "xai GET v1.chat.deferredCompletion": "xai-deferred",
};

const readerHints = Object.entries(READERS).map(([named, reader]) => ({
  name: `reader-${reader}`,
  match: (endpoint) => key(endpoint) === named,
  answer: { ok: "json", reader },
}));

/**
 * The catalog of KIE's models: an envelope that must hold what was asked
 * for, which the canned answer does not.
 */
const KIE_CATALOG = new Set([
  "kie GET api.v1.models",
  "kie GET api.v1.models.modelSchema",
  "kie GET api.v1.models.price",
  "kie GET api.v1.models.successRate",
]);

/**
 * polymarket/src/_helpers.ts reads every answer by its content type, which
 * the learned rules do not weigh.
 */
function polymarketAnswer(rule) {
  if (rule.ok === "bytes") rule.reader = "polymarket-bytes";
  if (rule.ok !== "json" || rule.reader !== undefined) return;
  rule.reader = "polymarket-answer";
  delete rule.invalid;
  delete rule.empty;
}

/** transport.ts `buildQueryString`: it passes over a null in a list too. */
function elevenlabsQuery(binding) {
  if (!binding?.query) return binding;
  const isRepeated = ({ path, array }) => path && array === undefined;
  const query = binding.query.map((slot) =>
    isRepeated(slot) ? { ...slot, dropsNulls: true } : slot
  );
  return { ...binding, query };
}

/** openai.ts: `form.append(name, JSON.stringify(req[name]))`. */
function openaiJsonParts(binding) {
  if (binding?.body?.kind !== "multipart") return binding;
  const parts = binding.body.parts.map(({ json, ...part }) =>
    json ? { ...part, jsonAlways: true } : part
  );
  return { ...binding, body: { ...binding.body, parts } };
}

export const HINTS = [
  ...readerHints,
  {
    name: "elevenlabs-query",
    match: (endpoint) => endpoint.provider === "elevenlabs",
    patch: elevenlabsQuery,
  },
  {
    name: "openai-json-parts",
    match: (endpoint) =>
      ["openai POST v1.files", "openai POST v1.realtime.calls"].includes(
        key(endpoint)
      ),
    patch: openaiJsonParts,
  },
  {
    name: "polymarket-content-type",
    match: (endpoint) => endpoint.provider === "polymarket",
    response: polymarketAnswer,
  },
  {
    name: "quo-private-values",
    match: (endpoint) => endpoint.provider === "quo",
    response: (rule) => {
      rule.reader = "quo";
    },
  },
  {
    name: "kie-catalog",
    match: (endpoint) => KIE_CATALOG.has(key(endpoint)),
    answer: { ok: "json" },
  },
  {
    // fal.ts `sseToIterable`: each `data:` line is parsed on its own.
    name: "fal-log-lines",
    match: (endpoint) =>
      /^fal POST (stream\.)?v1\.serverless\.logs\.stream$/.test(key(endpoint)),
    answer: { ok: "sse", stream: { data: "json", lines: true, strict: true } },
  },
  {
    name: "anthropic-skill-upload",
    match: (endpoint) => key(endpoint) in SKILL_UPLOADS,
    patch: skillUpload,
  },
  {
    name: "dropbox-oauth-token",
    match: (endpoint) => key(endpoint) === "dropbox POST oauth2.token",
    patch: dropboxToken,
  },
  {
    // transport.ts `makeRedirectRequest`: `redirect: "manual"`.
    name: "elevenlabs-docs-redirect",
    match: (endpoint) => key(endpoint) === "elevenlabs GET docs",
    patch: (binding) => binding && { ...binding, redirect: "manual" },
  },
  {
    name: "google-vertex-region",
    match: (endpoint) => VERTEX_CALLS.has(key(endpoint)),
    patch: vertexCall,
  },
  {
    name: "bach-upload",
    match: (endpoint) =>
      key(endpoint) === "bach POST api.vdr.batchUpload.commit",
    patch: bachUpload,
  },
  {
    name: "machgen-upload",
    match: (endpoint) => key(endpoint) === "machgen POST api.v0.upload",
    patch: machgenUpload,
  },
  {
    name: "kie-stream-upload",
    match: (endpoint) => key(endpoint) === "kie POST api.fileStreamUpload",
    patch: kieStreamUpload,
  },
  {
    name: "kie-omni-audio-ids",
    match: (endpoint) => key(endpoint) === "kie POST api.v1.omni.audio.create",
    response: omniAudioIds,
  },
  {
    name: "google-lyria-revision",
    match: (endpoint) =>
      key(endpoint) === "google POST v1.projects.locations.global.interactions",
    patch: lyriaRevision,
  },
  {
    // simplefunctions.ts `strictToQueryValue`
    name: "simplefunctions-strict",
    match: (endpoint) => key(endpoint) === "simplefunctions GET data.v1.search",
    patch: (binding) =>
      binding && {
        ...binding,
        queryRest: null,
        query: ["q", "limit", "venue", "strict"].map((name) => ({
          name,
          path: [name],
          array: "text",
          sendsNull: true,
          skipEmpty: true,
          ...(name === "strict" ? { map: "flag" } : {}),
        })),
      },
  },
  {
    name: "xai-file-ids",
    match: (endpoint) => key(endpoint) in XAI_RENAMES,
    patch: xaiFileIds,
  },
  {
    name: "polymarket-gamma-keyset",
    match: (endpoint) =>
      ["gamma.events.keyset", "gamma.markets.keyset"].includes(
        endpoint.dotPath
      ) && endpoint.provider === "polymarket",
    patch: gammaKeyset,
  },
  {
    name: "simplefunctions-proxy-body",
    match: (endpoint) =>
      endpoint.provider === "simplefunctions" &&
      ["api.proxy.stt", "api.proxy.tts"].includes(endpoint.dotPath),
    patch: simpleFunctionsProxy,
  },
  {
    name: "filebin-path",
    match: (endpoint) =>
      key(endpoint) === "free-media-upload POST filebin.upload",
    patch: filebinPath,
  },
  {
    name: "fal-files-list",
    match: (endpoint) => key(endpoint) === "fal GET v1.serverless.files.list",
    patch: falFilesList,
  },
  {
    name: "dolthub-v2-body",
    match: (endpoint) => key(endpoint) in DOLTHUB_V2_BODIES,
    patch: dolthubV2Body,
  },
  {
    name: "dolthub-sql-read-ref",
    match: (endpoint) => key(endpoint) === "dolthub GET v1alpha1.sql.read",
    patch: dolthubSqlRead,
  },
  {
    name: "dolthub-pull-body",
    match: (endpoint) =>
      key(endpoint) === "dolthub POST api.v2.databases.pulls.create",
    patch: dolthubPull,
  },
  {
    name: "elevenlabs-order-body",
    match: (endpoint) => ELEVENLABS_ORDER_BODIES.has(key(endpoint)),
    patch: elevenLabsOrderBody,
  },
  {
    name: "fal-storage-initiate",
    match: (endpoint) => FAL_STORAGE_INITIATE.has(key(endpoint)),
    patch: falStorageInitiate,
  },
  {
    name: "litterbox-time",
    match: (endpoint) =>
      key(endpoint) === "free-media-upload POST litterbox.upload",
    patch: litterboxTime,
  },
  {
    name: "googleflow-asset-email",
    match: (endpoint) => key(endpoint) === "googleflow POST v1.assets",
    patch: googleFlowAssetEmail,
  },
  {
    name: "googleflow-jobs-slash",
    match: (endpoint) => key(endpoint) === "googleflow GET v1.jobs",
    patch: googleFlowJobsSlash,
  },
  {
    name: "thesportsdb-season-flags",
    match: (endpoint) =>
      key(endpoint) === "thesportsdb GET v1.searchAllSeasons",
    patch: sportsDbSeasonFlags,
  },
  {
    name: "youtube-videos-list",
    match: (endpoint) => key(endpoint) === "youtube GET videos.list",
    patch: youtubeVideosList,
  },
  {
    name: "fireworks-audio",
    match: (endpoint) => key(endpoint) in FIREWORKS_AUDIO,
    patch: fireworksAudio,
  },
  {
    name: "fireworks-audio-batch",
    match: (endpoint) => key(endpoint) in FIREWORKS_AUDIO_BATCH,
    patch: fireworksAudioBatch,
  },
  {
    name: "openf1-query",
    match: (endpoint) =>
      endpoint.provider === "openf1" && endpoint.method === "GET",
    patch: openF1Query,
    // openf1.ts: `makeGetRequest(path, signal, req.csv === true ? "text" : "json")`
    response: answersAs("text", { path: ["csv"], equals: true }),
  },
  {
    // simplefunctions.ts `wantsJson(format, false)`: text unless asked for JSON.
    name: "simplefunctions-format-json",
    match: (endpoint) => SIMPLEFUNCTIONS_TEXT_FIRST.has(key(endpoint)),
    response: answersAs("json", { path: ["format"], equals: "json" }),
  },
  {
    // simplefunctions.ts `wantsJson(format, true)`: JSON unless asked for Markdown.
    name: "simplefunctions-format-markdown",
    match: (endpoint) =>
      key(endpoint) === "simplefunctions GET api.agent.inspect",
    response: answersAs("text", { path: ["format"], equals: "markdown" }),
  },
  {
    name: "openf1-token",
    match: (endpoint) => key(endpoint) === "openf1 POST token",
    patch: openF1Token,
  },
  {
    // dropbox.ts `makeUploadRequest`: `const { contents, ...arg } = req`,
    // then `"Dropbox-API-Arg": headerJson(arg)`.
    name: "dropbox-upload-arg",
    match: (endpoint) => DROPBOX_UPLOADS.has(key(endpoint)),
    patch: headerJson("dropbox-api-arg", ["contents"]),
  },
  {
    // dropbox.ts `makeBinaryRequest`: `"Dropbox-API-Arg": headerJson(req)`.
    name: "dropbox-download-arg",
    match: (endpoint) => key(endpoint) === "dropbox POST files.download",
    patch: headerJson("dropbox-api-arg", []),
  },
  {
    // responses.ts: `req.stream ? { Accept: "text/event-stream" } : undefined`
    name: "kie-responses-accept",
    match: (endpoint) => KIE_RESPONSES.has(key(endpoint)),
    patch: headerWhen("accept", ["stream"]),
  },
  {
    name: "fal-queue-submit",
    match: (endpoint) => key(endpoint) === "fal POST v1.queue.submit",
    patch: falQueueSubmit,
  },
];

/** What `hints.mjs` knows of `endpoint`, or `undefined`. */
export function hintFor(endpoint) {
  const known = HINTS.filter((hint) => hint.match(endpoint));
  if (known.length === 0) return undefined;
  const named = known.map((hint) => hint.name).join("+");
  return Object.assign({}, ...known, { name: named });
}

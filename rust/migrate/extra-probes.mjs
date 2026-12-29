// Inputs `extract.mjs` cannot make from a schema: a request whose meaning
// depends on which fields come together, or a value the code treats apart.
//
// Each is called like every other probe, so what it teaches is the oracle's
// answer, not a belief of whoever wrote it here. Keys are
// `provider METHOD dotPath`; `body` is the CLI-level request object and
// `positional` the path parameters, when the endpoint has any.

/** A small file with its own name, as `$file` hands one to an endpoint. */
function sampleFile(name, type) {
  return new File([Buffer.from(`bytes of ${name}`)], name, { type });
}

const XAI_VIDEO = { prompt: "zz_prompt", duration: 6 };

/** A Vertex resource: only a real-shaped location gets past the package. */
function vertex(location) {
  return { project: "pp_project", location, model: "pp_model" };
}

const GENERATE = { contents: [{ role: "user", parts: [{ text: "zz_text" }] }] };

const PREDICT = {
  instances: [{ prompt: "zz_prompt" }],
  parameters: { sampleCount: 1, durationSeconds: 6 },
};

/** `body` once for each odd value, with that value in the field. */
function oddInputs(body, values) {
  return Object.fromEntries(
    Object.entries(values).flatMap(([field, odd]) =>
      odd.map((value, index) => [
        `${field}-${index}`,
        { body: { ...body, [field]: value } },
      ])
    )
  );
}

function quoMessage(from, to) {
  return { content: "zz_content", from, to };
}

const FETCH_OPERATION = { operationName: "zz_operation" };

/** The four kinds of host a Vertex location is served from. */
function vertexInputs(body) {
  return Object.fromEntries(
    ["us-central1", "global", "us", "eu"].map((location) => [
      location,
      { positional: vertex(location), body },
    ])
  );
}

const SKILL_FILES = [
  { path: "zz/SKILL.md", data: sampleFile("SKILL.md", "text/markdown") },
  { path: "zz/run it.py", data: new Blob(["print(1)"]) },
];

const IMAGE_TO_VIDEO = {
  prompt: "zz_prompt",
  image: "https://x.test/i.png",
  pollIntervalMs: 0,
  maxPolls: 2,
};

const VIDEO_ID = "dQw4w9WgXcQ";

/** Only a directory bucket's name says which zone serves it. */
const ZONAL_BUCKET = "zz-bucket--usw2-az1--x-s3";

const TOKEN_ID =
  "78433024518676680431174478322854148606578065650008220678402966840627347604025";
const TOKEN_IDS = { token_ids: ["zz_a b", "zz_c&d", TOKEN_ID] };

function order(side, price, size, more = {}) {
  return { tokenID: TOKEN_ID, side, price, size, ...more };
}

/**
 * Orders, with the tick size of their market and whether it is a neg-risk
 * one: amounts that must be rounded, and what the package refuses.
 */
const ORDERS = {
  buy: [order("BUY", 0.5, 93.19999999999999), 0.01, false],
  sell: [order("SELL", 0.5, 93.19999999999999), 0.01, false],
  cents: [order("BUY", 0.07, 10.01, { orderType: "GTC" }), 0.01, true],
  mills: [order("BUY", 0.123, 7.77), 0.001, false],
  coarse: [order("SELL", 0.3, 33.335), 0.1, false],
  dated: [
    order("SELL", 0.0137, 1234.567, {
      orderType: "GTD",
      expiration: 1767326645,
      builder: `0x${"Ab".repeat(32)}`,
    }),
    0.0001,
    true,
  ],
  rounded: [order("BUY", 0.555, 3), 0.01, false],
  cheap: [order("BUY", 0.004, 100), 0.01, false],
  "odd-tick": [order("BUY", 0.5, 10), 0.05, false],
};

/** What goes to Bach at once: a list of addresses, or files as a form. */
const BATCH = {
  upload_type: "url",
  images: [{ image_data: "https://x.test/a.png" }],
};
const BATCH_FILES = [
  sampleFile("a.png", "image/png"),
  new Blob(["zz"], { type: "video/mp4" }),
  sampleFile("b.wav", ""),
];
const BATCHES = {
  files: { files: BATCH_FILES },
  named: {
    batch_id: "zz_batch",
    image_names: ["zz a", "zz_b", ""],
    items: BATCH,
    files: BATCH_FILES,
  },
  items: { items: BATCH, zz_extra: "zz" },
  "no-files": { files: [], batch_id: 5 },
  "no-names": { files: BATCH_FILES, image_names: null, batch_id: null },
  "odd-names-in-list": { ...BATCH, image_names: 7, files: "", items: 0 },
  "odd-names-in-form": { items: BATCH, image_names: true },
  "odd-files": { items: BATCH, files: 0, image_names: 7 },
};

/**
 * The first inputs of an endpoint that refuses every generated one: a video
 * id of the right shape, a region that exists, a list of files. The first
 * that lands is the one the answers are tried on.
 */
const OWN_INPUTS = {
  "anthropic POST v1.skills.create": {
    files: { body: { displayTitle: "zz_title", files: SKILL_FILES } },
    "no-files": { body: { displayTitle: "zz_title", files: [] } },
  },
  "anthropic POST v1.skills.versions.create": {
    files: {
      positional: { skillId: "zz_skill/1" },
      body: { files: SKILL_FILES },
    },
  },
  "fal POST storage.upload.completeMultipart": {
    signed: {
      body: {
        upload_url: "https://x.test/files/zz%20a/up?sig=a%2Fb&n=1#part",
        parts: [{ partNumber: 1, etag: "zz_etag" }],
      },
    },
    plain: { body: { upload_url: "http://x.test:8080", parts: [] } },
  },
  "google POST v1.projects.locations.publishers.google.models.generateContent":
    vertexInputs(GENERATE),
  "google POST v1.projects.locations.publishers.google.models.predictLongRunning":
    vertexInputs(PREDICT),
  "google POST v1.projects.locations.publishers.google.models.fetchPredictOperation":
    vertexInputs(FETCH_OPERATION),
  "kie POST api.fileStreamUpload": {
    named: {
      body: {
        file: sampleFile("zz.bin", "application/zz"),
        filename: "zz photo.PNG",
        uploadPath: "zz/path",
        fileName: "zz.png",
      },
    },
    typed: {
      body: {
        file: sampleFile("zz.bin", "application/zz"),
        filename: "zz.unknown",
        uploadPath: "zz/path",
        fileName: "",
        mimeType: "image/zz",
      },
    },
    "no-dot": {
      body: { file: new Blob(["zz"]), filename: "mp4", uploadPath: "zz" },
    },
  },
  "polymarket GET clob.books": { ids: { body: TOKEN_IDS } },
  "polymarket GET clob.midpoints": { ids: { body: TOKEN_IDS } },
  "polymarket GET clob.lastTradesPrices": { ids: { body: TOKEN_IDS } },
  "polymarket GET clob.prices": {
    ids: { body: { ...TOKEN_IDS, sides: ["BUY", "SELL", "BUY"] } },
    "no-sides": { body: TOKEN_IDS },
  },
  "polymarket DELETE clob.notifications": {
    ids: { body: { ids: ["zz_a b", "zz_c"] } },
  },
  "polymarket POST clob.placeOrder": Object.fromEntries(
    Object.entries(ORDERS).map(([name, [body]]) => [name, { body }])
  ),
  "s3 GET buckets.createSession": {
    whole: {
      body: {
        bucket: ZONAL_BUCKET,
        sessionMode: "ReadOnly",
        serverSideEncryption: "aws:kms",
        sseKmsEncryptionContext: "zz_context",
        sseKmsKeyId: "zz_key",
        bucketKeyEnabled: true,
      },
    },
    least: { body: { bucket: ZONAL_BUCKET } },
  },
  "s3 PUT objects.rename": {
    whole: {
      body: {
        bucket: ZONAL_BUCKET,
        key: "zz new/a b.txt",
        sourceKey: "zz old/a b.txt",
        clientToken: "zz_token",
        s3SessionToken: "zz_session",
        destinationIfMatch: "zz_match",
        destinationIfModifiedSince: "zz_since",
        destinationIfNoneMatch: "*",
        destinationIfUnmodifiedSince: "zz_until",
        sourceIfMatch: "zz_source_match",
        sourceIfModifiedSince: "zz_source_since",
        sourceIfNoneMatch: "zz_source_none",
        sourceIfUnmodifiedSince: "zz_source_until",
      },
    },
    least: {
      body: { bucket: ZONAL_BUCKET, key: "zz_key", sourceKey: "zz_source" },
    },
  },
  "machgen POST api.v0.upload": {
    typed: {
      body: { file: sampleFile("a.mp4", "video/mp4"), filename: "zz b.mp4" },
    },
    untyped: { body: { file: new Blob(["zz"]), filename: "zz.mp4" } },
  },
  "xai POST v1.videos.generations.imageToVideo": {
    url: { body: IMAGE_TO_VIDEO },
    object: {
      body: { ...IMAGE_TO_VIDEO, image: { url: "https://x.test/o.png" } },
    },
    "file-id": {
      body: {
        image_file_id: "zz_file",
        model: "grok-imagine-video-1.5-preview",
        duration: 6,
        aspect_ratio: "9:16",
        resolution: "720p",
        storage_options: { expires_after: 60 },
        pollIntervalMs: 0,
        maxPolls: 1,
      },
    },
    "no-polls": { body: { ...IMAGE_TO_VIDEO, maxPolls: 0 } },
    patient: { body: { ...IMAGE_TO_VIDEO, maxPolls: 5 } },
  },
  "youtube GET transcripts": {
    id: { body: { videoId: VIDEO_ID } },
    watch: {
      body: {
        videoId: `https://www.youtube.com/watch?v=${VIDEO_ID}&t=4`,
        lang: "fr",
      },
    },
  },
  "youtube GET videoMetadata": {
    id: { body: { videoId: VIDEO_ID } },
    short: { body: { videoId: `https://youtu.be/${VIDEO_ID}?si=zz` } },
    embed: { body: { videoId: `https://youtube.com/embed/${VIDEO_ID}` } },
  },
  "youtube POST videos.insert": {
    whole: {
      body: {
        video: sampleFile("a.mp4", "video/mp4"),
        snippet: { title: "zz_title", tags: ["zz_tag"] },
        status: { privacyStatus: "private" },
        recordingDetails: { recordingDate: "2026-01-02" },
        localizations: {
          th: { title: "\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35" },
        },
        notifySubscribers: false,
        onBehalfOfContentOwner: "zz owner",
        onBehalfOfContentOwnerChannel: "zz_channel",
      },
    },
    bare: { body: { video: new Blob(["zz"]) } },
  },
};

/** Requests of the function that `createOpenLigaDBRequest` makes. */
const ANY_REQUESTS = {
  path: { path: "/getmatchdata/bl1" },
  "no-slash": { path: "getmatchdata/bl1" },
  segments: { path: ["getmatchdata", "bl1/a b", 2024, true, null] },
  "no-segments": { path: [] },
  "odd-path": { path: 5 },
  query: {
    path: "/zz",
    query: { a: 1, "b c": ["x y", 2, null], none: null, d: { e: 1 } },
  },
  "no-query": { path: "/zz", query: null },
  body: { path: "/zz", method: "POST", body: { b: 1, a: [null, "x"] } },
  "null-body": { path: "/zz", method: "PUT", body: null },
  "text-body": { path: "/zz", method: "DELETE", body: "zz" },
  "get-body": { path: "/zz", body: { a: 1 } },
  "no-method": { path: "/zz", method: null },
  "odd-method": { path: "/zz", method: "zz zz" },
  "small-method": { path: "/zz", method: "post" },
  empty: { path: "/zz", emptyResponse: [] },
  "empty-text": { path: "/zz", emptyResponse: "zz" },
  "empty-null": { path: "/zz", emptyResponse: null },
};

/** What `createXOAuth` trades for a token. */
const TOKEN_GRANTS = {
  code: {
    grant_type: "authorization_code",
    code: "zz code&",
    redirect_uri: "https://example.com/back?a=b",
    code_verifier: "zz~verifier",
    refresh_token: "not sent",
  },
  refresh: {
    grant_type: "refresh_token",
    refresh_token: "zz=refresh",
    code: "no",
  },
  "no-code": { grant_type: "authorization_code" },
  "no-grant": { refresh_token: 5 },
  odd: { grant_type: ["a", "b"], refresh_token: null },
};

/** The same requests as inputs of a call. */
const asInputs = (requests) =>
  Object.fromEntries(
    Object.entries(requests).map(([name, body]) => [name, { body }])
  );

Object.assign(OWN_INPUTS, {
  "openligadb GET createOpenLigaDBRequest": asInputs(ANY_REQUESTS),
  "x POST createXOAuth.post.v2.oauth2.token": asInputs(TOKEN_GRANTS),
});

/** Client options an endpoint sends nothing without. */
const CLIENT_OPTIONS = {
  "dropbox POST oauth2.token": { clientId: "zz_client id" },
};

/** Requests an endpoint goes along with only for a client with a key. */
const LACKING_INPUTS = {
  // simplefunctions.ts `parseRequest`: every model but the cheap one.
  "simplefunctions GET api.public.query": {
    model: { body: { q: "zz_q", model: "medium" } },
    cheap: { body: { q: "zz_q", model: "cheap" } },
  },
  "simplefunctions GET api.public.market": {
    refresh: { positional: {}, body: { ticker: "zz_ticker", refresh: true } },
    "no-refresh": { body: { ticker: "zz_ticker", refresh: false } },
  },
};

/** dolthub.ts: a pull request's body, with these for its two branches. */
function pullRequest(branches) {
  const named = { owner: "zz_owner", database: "zz_db", title: "zz_title" };
  return { body: { ...named, ...branches } };
}

const PULL_BRANCH = {
  database: { owner: "zz_owner", name: "zz_db" },
  branch_name: "zz_branch",
};

/**
 * URLs signed for `method`: how long they may work, keys and buckets with
 * something to encode, and a bucket name no host name can carry.
 */
function presigned(provider, method) {
  const object = { bucket: "zz-bucket", key: "zz/a b.txt" };
  const answer = {
    versionId: "zz_version",
    range: "bytes=0-9",
    responseContentDisposition: 'attachment; filename="zz é.txt"',
    responseExpires: "",
  };
  const upload = {
    contentType: "text/plain",
    metadata: { "Zz-Case": "  zz   two ", zz: "" },
    storageClass: "STANDARD_IA",
    contentMD5: "zz5",
  };
  const bodies = {
    ...oddInputs(object, {
      expiresIn: [0, 1, 1.5, 604800, 604801, -1, "60", null, true],
      bucket: ["zz.dots", "ZZ_Upper", "", 7, null, ["zz", "."]],
      key: ["/zz//", "zz/../zz", "a+b&c=d?e#f%41", "", 7, null],
    }),
    answer: { body: { ...object, ...answer } },
    upload: { body: { ...object, ...upload } },
    "odd-metadata": { body: { ...object, metadata: { zz: 7 } } },
  };
  const at = `${provider} ${method} presign.${method.toLowerCase()}Object`;
  return { [at]: bodies };
}

const EXTRA_PROBES = {
  ...Object.assign(
    {},
    ...["b2", "s3"].flatMap((provider) =>
      ["DELETE", "GET", "HEAD", "PUT"].map((method) =>
        presigned(provider, method)
      )
    )
  ),
  // bach.ts: `req.files || req.items ? uploadForm(req) : req`.
  "bach POST api.vdr.batchUpload.commit": asInputs(BATCHES),
  // fal.ts looks for a step in the address before it parses it.
  "fal POST storage.upload.completeMultipart": {
    stepped: {
      body: { upload_url: "https://x.test/files/%2e./up?sig=a", parts: [] },
    },
    "no-text": { body: { upload_url: ["https://x.test/a/../b"], parts: [] } },
  },
  // dolthub.ts reads all of `from_branch` before it looks at `to_branch`.
  "dolthub POST api.v2.databases.pulls.create": {
    "text-from": pullRequest({ from_branch: "zz_branch" }),
    "text-to": pullRequest({ from_branch: PULL_BRANCH, to_branch: "zz" }),
    "no-branch": pullRequest({}),
  },
  // transport.ts `buildQueryString`: a list where one value belongs.
  "elevenlabs POST v1.convai.agents.create": {
    listed: { body: { enable_versioning: [1, null, true] } },
  },
  "elevenlabs POST v1.textToVoice.design": {
    listed: { body: { output_format: [null], voice_description: "zz" } },
  },
  // openai.ts: `JSON.stringify` of whatever these hold.
  "openai POST v1.files": Object.fromEntries(
    Object.entries({ blank: " ", worded: "zz", listed: ["zz", 1] }).map(
      ([name, expires_after]) => [
        name,
        {
          body: {
            file: sampleFile("a.txt", "text/plain"),
            purpose: "zz_purpose",
            expires_after,
          },
        },
      ]
    )
  ),
  "openai POST v1.realtime.calls": {
    worded: { body: { sdp: "zz_sdp", session: "zz_session" } },
  },
  // x.ts `appendArrayQuery`: `if (values && values.length > 0)`.
  "x GET v2.users.me": {
    "zero-first": { body: { expansions: [0, "zz_expansion"] } },
    blank: { body: { "tweet.fields": "", expansions: "" } },
  },
  // xai.ts: `if (req.file === undefined && req.url === undefined)`.
  "xai POST v1.stt": {
    neither: { body: { language: "en" } },
    "no-file": { body: { file: null, language: "en" } },
  },
  // zaicoding.ts: `if (params.stream)`.
  "zaicoding POST api.coding.paas.v4.chat.completions": {
    "no-stream": { body: { model: "zz_model", messages: [], stream: false } },
    stream: { body: { model: "zz_model", messages: [], stream: true } },
  },
  // kie.ts `inferMimeType`: a table of extensions.
  "kie POST api.fileStreamUpload": {
    unknown: {
      body: { file: new Blob(["zz"]), filename: "a.zz", uploadPath: "zz" },
    },
    "blank-type": {
      body: {
        file: new Blob(["zz"]),
        filename: "a.png",
        uploadPath: "zz",
        mimeType: "",
      },
    },
  },
  // xai.ts `applyVideoGenerationDefaults`: the default model follows the
  // kind of video, and shorthand file ids stand for objects.
  "xai POST v1.videos.generations": {
    text: { body: XAI_VIDEO },
    image: { body: { ...XAI_VIDEO, image: { url: "https://x.test/i.png" } } },
    "image-id": { body: { ...XAI_VIDEO, image_file_id: "zz_image" } },
    reference: {
      body: { ...XAI_VIDEO, reference_images: [{ url: "https://x.test/r" }] },
    },
    "reference-ids": {
      body: { ...XAI_VIDEO, reference_image_file_ids: ["zz_a", "zz_b"] },
    },
    "reference-none": { body: { ...XAI_VIDEO, reference_images: [] } },
    "last-frame": {
      body: { ...XAI_VIDEO, last_frame: { url: "https://x.test/l.png" } },
    },
    "last-frame-id": { body: { ...XAI_VIDEO, last_frame_file_id: "zz_last" } },
    video: { body: { ...XAI_VIDEO, video: { url: "https://x.test/v.mp4" } } },
    "video-id": { body: { ...XAI_VIDEO, video_file_id: "zz_video" } },
    ...oddInputs(XAI_VIDEO, {
      last_frame: [null, "", false],
      last_frame_file_id: [null, ""],
      reference_images: [null, "", "zz", [null], { length: 2 }, { zz_a: 1 }],
      reference_image_file_ids: [null, "", 1, [], [null], { length: 2 }],
      reference_audios: [null, []],
      keyframes: [null, []],
      model: [null, ""],
    }),
  },
  "xai POST v1.images.edits": oddInputs(
    { prompt: "zz_prompt" },
    {
      image_file_id: [null, "", ["zz"]],
      image_file_ids: [null, "", 1, [], [null], { length: 2 }],
    }
  ),
  // quo.ts `[key, request.from, ...request.to]`: what an error may not say.
  "quo POST v1.messages": {
    numbers: { body: quoMessage("+15550100", ["+15550101", "+15550102"]) },
    "one-number": { body: quoMessage("+15550100", "+15") },
    "odd-numbers": { body: quoMessage(5, [null, "", 1, true, "+15550101"]) },
    "no-number": { body: { content: "zz_content", from: "+15550100" } },
    "null-number": { body: quoMessage("+15550100", null) },
    "object-number": { body: quoMessage("+15550100", { 0: "+15550101" }) },
  },
  // fireworks.ts `getAudioBaseURL`: one model has its own host.
  "fireworks POST inference.v1.audio.transcriptions": {
    turbo: {
      body: {
        file: sampleFile("speech.mp3", "audio/mpeg"),
        model: "whisper-v3-turbo",
      },
    },
  },
  "fireworks POST inference.v1.audio.translations": {
    turbo: {
      body: {
        file: sampleFile("speech.mp3", "audio/mpeg"),
        model: "whisper-v3-turbo",
      },
    },
  },
  // google.ts: `parsed.model?.startsWith("lyria-")` asks for another revision.
  "google POST v1.projects.locations.global.interactions": {
    lyria: {
      positional: { project: "pp_project" },
      body: { model: "lyria-3-pro-preview", input: "zz_input" },
    },
  },
  // simplefunctions.ts `pathSegments`: pieces trimmed, empty ones dropped.
  "simplefunctions GET api.agent.world.path": {
    "text-segments": { body: { path: " zz a/b?c // d " } },
    "list-segments": { body: { path: [" zz a", "b/c", "", "d e"] } },
  },
  // kie.ts `modelCatalogQuery`: empty items dropped, each one encoded.
  "kie GET api.v1.models": {
    "listed-types": { body: { taskType: ["zz a", "", "b,c"] } },
    "no-types": { body: { taskType: [], q: "zz q" } },
  },
  "youtube GET videos.list": {
    chart: {
      body: {
        part: ["snippet", "statistics"],
        chart: "mostPopular",
        maxResults: 2,
        pageToken: "zz_page",
      },
    },
  },
};

/** A JSON answer. */
function json(body, status = 200, headers = {}) {
  return {
    status,
    headers: { "content-type": "application/json", ...headers },
    text: JSON.stringify(body),
  };
}

/** An answer as it is, headers and text. */
function reply(status, headers, text) {
  return { status, headers, text };
}

/** One answer per request of the call, the last one for the rest. */
function script(...answers) {
  return { script: answers };
}

/** What a generation of Flow2API's asks for besides its prompt. */
const FLOW_CONFIGS = {
  none: undefined,
  nested: {
    imageConfig: { aspectRatio: "16:9", imageSize: "4K" },
    thinkingConfig: { thinkingLevel: "HIGH" },
  },
  flat: {
    aspectRatio: "9:16",
    imageSize: "2K",
    videoConfig: { durationSeconds: 5 },
  },
};

/** The generations of Flow2API, `request` making one of its settings. */
const FLOW_GENERATIONS = {
  "flow2api POST v1.chat.completions": (generationConfig) => ({
    positional: {},
    body: { model: "zz_model", messages: [], generationConfig },
  }),
  "flow2api POST v1beta.models.generateContent": (generationConfig) => ({
    positional: { model: "zz_model" },
    body: { ...GENERATE, generationConfig },
  }),
  "flow2api POST v1beta.models.streamGenerateContent": (generationConfig) => ({
    positional: { model: "zz_model" },
    body: { ...GENERATE, generationConfig },
  }),
};

/** The same generation, asked for as a stream. */
function streamed({ positional, body }) {
  return { positional, body: { ...body, stream: true } };
}

/** flow2api.ts `unknownModelKeyHint`, in both forms a refusal comes in. */
function flowRefusals(request) {
  const refusal = {
    error: { code: 500, message: "zz UNKNOWN_MODEL_KEY", status: "INTERNAL" },
  };
  const event = reply(
    200,
    { "content-type": "text/event-stream" },
    `data: ${JSON.stringify(refusal)}\n\n`
  );
  return Object.fromEntries(
    Object.entries(FLOW_CONFIGS).flatMap(([name, config]) => [
      [name, { input: request(config), answer: json(refusal, 500) }],
      [`${name}-event`, { input: streamed(request(config)), answer: event }],
    ])
  );
}

const FLOW_ANSWERS = {
  ...Object.fromEntries(
    Object.entries(FLOW_GENERATIONS).map(([endpoint, request]) => [
      endpoint,
      flowRefusals(request),
    ])
  ),
  ...Object.fromEntries(
    [
      "v1.models",
      "v1.models.aliases",
      "v1beta.models",
      "v1beta.models.retrieve",
    ].map((dotPath) => [
      `flow2api GET ${dotPath}`,
      { unknown: json({ error: { message: "zz UNKNOWN_MODEL_KEY" } }, 500) },
    ])
  ),
};

const VOICE = { name: "zz_voice" };

/** What each of KIE's catalog endpoints needs inside `data`. */
function kieCatalog(data) {
  const least = Object.keys(data)[0];
  return {
    whole: json({ code: 200, msg: "success", data }),
    "no-code": json({ msg: "success", data }),
    "null-field": json({ code: 200, data: { ...data, [least]: null } }),
    "list-data": json({ code: 200, data: [data] }),
    refused: json({ code: 422, msg: "zz refused", data }),
    "refused-bare": json({ code: 500, msg: 7 }),
    "text-code": json({ code: "200", data }),
  };
}

/** The page a video is watched on, as far as its captions go. */
function watchPage(player) {
  const text = typeof player === "string" ? player : JSON.stringify(player);
  return reply(
    200,
    { "content-type": "text/html" },
    `<script>var ytInitialPlayerResponse = ${text};var a = {};</script>`
  );
}

function captions(...tracks) {
  return {
    captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
  };
}

const TRACK_EN = {
  baseUrl: "https://x.test/captions?lang=en",
  languageCode: "en",
};
const TRACK_FR = {
  baseUrl: "https://x.test/captions?lang=fr",
  languageCode: "fr",
};

const CAPTION_XML = reply(
  200,
  { "content-type": "text/xml" },
  '<?xml version="1.0"?><transcript>' +
    '<text start="0" dur="1.5">Rock &amp;amp; roll</text>' +
    '<text start="1.5" dur="2">it&#39;s &quot;fine&quot;</text>' +
    '<text id="x" start="3.50" extra="1" dur="0.25"></text>' +
    '<text start="4">no length</text>' +
    '<text start="." dur="1.2.3">odd</text>' +
    '<text start="5" dur="1">a <b>b</b></text></transcript>'
);

const LARGE_IDS =
  '{"BaseResp":{"StatusCode":0,"StatusMessage":"success"},"list":[' +
  '{"itemID":7412345678901234567,"authorID" : -9123456789012345678,' +
  '"creatorID":12,"text":"\\"itemID\\":99","other":12}]}';

const PLAIN = { "content-type": "text/plain" };

/** A refusal that repeats the key and the numbers it was sent. */
const QUO_FAILURE = {
  message: "key probe-key may not send from +15550100 to +15550101, 5, true 1",
  code: "zz_code",
};

/**
 * Answers an endpoint reads in its own way: `{ name: responder }`, or
 * `{ name: { input, answer } }` for one that goes with another input.
 */
const EXTRA_ANSWERS = {
  ...FLOW_ANSWERS,
  // chat.ts `withFallback`: a second path answers when the first does not.
  "kie POST chat.completions": {
    "second-answers": script(
      json({ code: 503, msg: "zz busy" }, 503),
      json({ id: "zz_chat", choices: [{ message: { content: "zz" } }] })
    ),
    "second-is-no-json": script(
      json({ code: 500, msg: "zz broken" }, 500),
      reply(200, { "content-type": "text/html" }, "<p>zz</p>")
    ),
    "both-refuse": script(
      json({ code: 402, msg: "zz first" }, 402),
      json({ code: 429, msg: "zz second" }, 429)
    ),
  },
  // sign.ts `placeOrder`: the tick size, the kind of market, the order.
  "polymarket POST clob.placeOrder": {
    ...Object.fromEntries(
      Object.entries(ORDERS).map(([name, [, tick, isNegRisk]]) => [
        name,
        {
          input: name,
          answer: script(
            json({ minimum_tick_size: tick }),
            json({ neg_risk: isNegRisk }),
            json({ success: true, orderID: "zz_order" })
          ),
        },
      ])
    ),
    refused: {
      input: "buy",
      answer: script(
        json({ minimum_tick_size: 0.01 }),
        json({ neg_risk: false }),
        json({ error: "zz not enough balance" }, 400)
      ),
    },
    "no-market": {
      input: "buy",
      answer: script(json({ error: "zz market not found" }, 404)),
    },
  },
  "quo POST v1.messages": Object.fromEntries(
    [
      "numbers",
      "one-number",
      "odd-numbers",
      "no-number",
      "null-number",
      "object-number",
    ].flatMap((input) => [
      [`${input}-said`, { input, answer: json(QUO_FAILURE, 400) }],
      [`${input}-code`, { input, answer: json({ code: "+15550101" }, 409) }],
      [`${input}-empty`, { input, answer: { status: 500, headers: {} } }],
    ])
  ),
  // kie.ts `omniAudioCreate`: `audioId` and `kieAudioId` stand for each other.
  "kie POST api.v1.omni.audio.create": {
    "own-id": json({
      code: 200,
      msg: "success",
      data: { ...VOICE, audioId: "zz_a" },
    }),
    "kie-id": json({
      code: 200,
      msg: "success",
      data: { kieAudioId: "zz_k", ...VOICE },
    }),
    "both-ids": json({
      code: 200,
      msg: "success",
      data: { ...VOICE, audioId: "zz_a", kieAudioId: "zz_k" },
    }),
    "null-id": json({
      code: 200,
      msg: "success",
      data: { ...VOICE, audioId: null, kieAudioId: "zz_k" },
    }),
    "empty-id": json({
      code: 200,
      msg: "success",
      data: { ...VOICE, audioId: "", kieAudioId: "zz_k" },
    }),
    "no-id": json({ code: 200, msg: "success", data: VOICE }),
  },
  // kie/src/request.ts `requireKieEnvelopeData`
  "kie GET api.v1.models": kieCatalog({ models: [{ model: "zz" }] }),
  "kie GET api.v1.models.modelSchema": {
    ...kieCatalog({ model: "zz", openapi: {} }),
    "null-openapi": json({ code: 200, data: { model: "zz", openapi: null } }),
    "no-openapi": json({ code: 200, data: { model: "zz" } }),
  },
  "kie GET api.v1.models.price": kieCatalog({ pricingDesc: "zz" }),
  "kie GET api.v1.models.successRate": kieCatalog({ points: [1, 2] }),
  // dropbox.ts `makeBinaryRequest`
  "dropbox POST files.download": {
    file: reply(
      200,
      {
        "content-type": "text/zz",
        "dropbox-api-result": '{"name":"zz.txt","size":2}',
      },
      "zz"
    ),
    "no-type": {
      status: 200,
      headers: { "dropbox-api-result": '{"name":"zz.txt"}' },
      base64: "enqA/w==",
    },
    "bad-result": reply(200, { "dropbox-api-result": "{zz" }, "zz"),
    "empty-result": reply(200, { "dropbox-api-result": "" }, "zz"),
  },
  // elevenlabs/src/transport.ts `makeRedirectRequest`
  "elevenlabs GET docs": {
    redirect: reply(307, { location: "https://x.test/docs" }, ""),
    "no-location": reply(302, {}, ""),
    "not-modified": reply(304, {}, null),
  },
  // elevenlabs/src/transport.ts `decodeNdjson`
  "elevenlabs POST v1.textToSpeech.stream.withTimestamps": {
    lines: reply(200, PLAIN, '{"a":1}\n\n  {"b":[2]}\r\n{"c":3}'),
    "one-line": reply(200, PLAIN, '{"a":1}'),
    blank: reply(200, PLAIN, " \n\t\n"),
    "bad-line": reply(200, PLAIN, '{"a":1}\n{"b":'),
  },
  // elevenlabs/src/user.ts `userSubscription`
  "elevenlabs GET v1.user.subscription": {
    left: json({ tier: "free", character_count: 40, character_limit: 100 }),
    over: json({ character_count: 140, character_limit: 100 }),
    kept: json({
      remaining_character_count: 9,
      character_count: 1.5,
      character_limit: 3,
      tier: "zz",
    }),
    texts: json({ character_count: "3", character_limit: "10" }),
    nulls: json({ character_count: null, character_limit: 5 }),
  },
  // fal.ts `sseToIterable`
  "fal POST v1.serverless.logs.stream": {
    indented: reply(
      200,
      { "content-type": "text/event-stream" },
      'event: x\n  data: {"n":1}\ndata:{"n":2}\n\ndata:\n\ndata:  {"n":3}  '
    ),
    "bad-item": reply(
      200,
      { "content-type": "text/event-stream" },
      'data: {"n":1}\n\ndata: [DONE]\n\ndata: {"n":2}\n\n'
    ),
  },
  // openai.ts `realtime.calls`
  "openai POST v1.realtime.calls": {
    located: reply(
      201,
      {
        location: "/v1/realtime/calls/rtc_a-B_1",
        "content-type": "application/sdp",
      },
      "v=0\r\n"
    ),
    "bad-id": reply(201, { location: "/v1/realtime/calls/zz" }, "v=0"),
    "slash-end": reply(201, { location: "/v1/realtime/calls/rtc_a/" }, "v=0"),
  },
  // polymarket/src/clob.ts `clobTime`
  "polymarket GET clob.time": Object.fromEntries(
    Object.entries({
      seconds: "1767323045",
      padded: " 1767323045.50\n",
      hex: "0x10",
      exponent: "1e3",
      blank: "",
      endless: "Infinity",
      words: "zz 12",
      quoted: '"1767323045"',
    }).map(([name, text]) => [name, reply(200, PLAIN, text)])
  ),
  // tiktokCreativeCenter.ts `getRequest`
  ...Object.fromEntries(
    ["creativeCenterGetTopContentsList", "getTopContentsOverview"].map(
      (leaf) => [
        `tiktok-creative-center GET ads.creativeOne.report.${leaf}`,
        {
          "large-ids": reply(200, PLAIN, LARGE_IDS),
          refused: json({
            BaseResp: { StatusCode: 4001, StatusMessage: "zz refused" },
          }),
          "refused-odd": json({
            BaseResp: { StatusCode: 1, StatusMessage: { a: 1 } },
          }),
          "refused-bare": json({ BaseResp: { StatusCode: 1 } }),
          "text-code": json({ BaseResp: { StatusCode: "0" } }),
          "refused-ids": reply(403, PLAIN, LARGE_IDS),
        },
      ]
    )
  ),
  // xai.ts `deferredCompletion`
  "xai GET v1.chat.deferredCompletion": {
    waiting: reply(202, {}, ""),
    "waiting-json": json({ zz: 1 }, 202),
  },
  // xai.ts `imageToVideo`
  "xai POST v1.videos.generations.imageToVideo": {
    done: script(
      json({ request_id: "zz/vid 1" }),
      json({
        status: "done",
        video: { url: "https://x.test/v.mp4" },
        model: "zz_model",
      })
    ),
    "done-later": script(
      json({ request_id: "zz_vid" }),
      json({ status: "pending", progress: 5 }),
      json({
        status: "done",
        video: { url: "https://x.test/v.mp4", duration: 6 },
        request_id: "zz_other",
      })
    ),
    "no-url": script(
      json({ request_id: "zz_vid" }),
      json({ status: "done", video: {} })
    ),
    failed: script(
      json({ request_id: "zz_vid" }),
      json({ status: "failed", error: { message: "zz" } })
    ),
    expired: script(
      json({ request_id: "zz_vid" }),
      json({ status: "expired", request_id: "zz_other" })
    ),
    "never-done": script(
      json({ request_id: "zz_vid" }),
      json({ status: "pending" })
    ),
    "poll-refused": script(
      json({ request_id: "zz_vid" }),
      json({ error: "zz refused" }, 404)
    ),
    // Three failures, but no three in a row.
    "busy-at-times": {
      input: "patient",
      answer: script(
        json({ request_id: "zz_vid" }),
        json({ error: "zz busy" }, 503),
        json({ error: "zz too many" }, 429),
        json({ status: "pending" }),
        json({ error: "zz slow" }, 408),
        json({ status: "done", video: { url: "https://x.test/v.mp4" } })
      ),
    },
    "busy-for-long": {
      input: "patient",
      answer: script(
        json({ request_id: "zz_vid" }),
        json({ error: "zz first" }, 503),
        reply(200, { "content-type": "text/html" }, "<p>zz</p>"),
        json({ error: "zz third" }, 500)
      ),
    },
    "busy-at-last": script(
      json({ request_id: "zz_vid" }),
      json({ status: "pending" }),
      json({ error: "zz busy" }, 503)
    ),
    "null-poll": script(json({ request_id: "zz_vid" }), json(null)),
    // The address of the poll has a step in it: it is refused each time.
    "stepped-id": {
      input: "patient",
      answer: script(json({ request_id: ".." })),
    },
    "never-asked": {
      input: "no-polls",
      answer: script(json({ request_id: "zz_vid" })),
    },
    "no-id": script(json({}), json({ status: "failed" })),
  },
  "youtube GET transcripts": {
    first: script(watchPage(captions(TRACK_EN, TRACK_FR)), CAPTION_XML),
    chosen: {
      input: "watch",
      answer: script(watchPage(captions(TRACK_EN, TRACK_FR)), CAPTION_XML),
    },
    "not-spoken": {
      input: "watch",
      answer: script(watchPage(captions(TRACK_EN)), CAPTION_XML),
    },
    "empty-xml": script(watchPage(captions(TRACK_EN)), reply(200, PLAIN, "")),
    "no-player": reply(200, PLAIN, "<html></html>"),
    "no-brace": reply(200, PLAIN, "ytInitialPlayerResponse = null"),
    "open-brace": watchPage("{ a: {"),
    "not-json": watchPage("{ a: 1 }"),
    "brace-in-text": watchPage('{"a":"}","b":1}'),
    "no-captions": watchPage({ videoDetails: {} }),
    "no-tracks": watchPage(captions()),
    "page-gone": reply(410, PLAIN, "gone"),
    "captions-gone": script(
      watchPage(captions(TRACK_EN)),
      reply(404, PLAIN, "gone")
    ),
  },
  "youtube GET videoMetadata": {
    whole: json({
      title: "zz_title",
      author_name: "zz_name",
      author_url: "https://x.test/a",
      type: "video",
      html: "<iframe>",
      width: 200,
      height: "113",
      thumbnail_url: "https://x.test/t.jpg",
      thumbnail_width: 480,
      thumbnail_height: null,
      provider_name: "YouTube",
      provider_url: "https://www.youtube.com/",
    }),
    odd: json({ title: { a: 1 }, type: ["a", 1], width: "zz", height: true }),
    refused: json({ error: "zz" }, 401),
  },
};

/**
 * `[name, input, responder]` for each hand-written answer. `input` is the
 * request it answers, the name of one of the endpoint's own inputs, or
 * nothing for the usual one.
 */
export function extraAnswers(provider, method, dotPath) {
  const own = EXTRA_ANSWERS[`${provider} ${method} ${dotPath}`] ?? {};
  return Object.entries(own).map(([name, given]) =>
    "answer" in given
      ? [name, given.input, given.answer]
      : [name, undefined, given]
  );
}

/** `[name, input]` for each first input written by hand. */
export function ownInputs(provider, method, dotPath) {
  const own = OWN_INPUTS[`${provider} ${method} ${dotPath}`] ?? {};
  return Object.entries(own).map(([name, { positional = {}, body }]) => [
    `own@${name}`,
    { positional, body },
  ]);
}

/** The options this endpoint's client needs, when the usual ones will not do. */
export function clientOptions(provider, method, dotPath) {
  return CLIENT_OPTIONS[`${provider} ${method} ${dotPath}`];
}

/** `[name, input]` for each request to try on a client without its key. */
export function lackingInputs(provider, method, dotPath) {
  const own = LACKING_INPUTS[`${provider} ${method} ${dotPath}`] ?? {};
  return Object.entries(own).map(([name, { positional = {}, body }]) => [
    name,
    { positional, body },
  ]);
}

/**
 * Fields every endpoint of a package may read, added to a request that goes
 * through. simplefunctions.ts: `req.query` and `req.body` stand for the whole
 * query and the whole body, where the endpoint has one.
 */
const HOUSE_FIELDS = {
  simplefunctions: {
    query: { query: { zz_list: ["zz_a", "zz_b"], zz_n: 2, zz_none: "" } },
    body: { body: { zz_body: "zz_value" } },
    both: { query: { zz_flag: false }, body: ["zz_item"] },
  },
};

/**
 * `[name, input]` for each hand-written input of one endpoint. `usual` is an
 * input that goes through.
 */
export function extraInputs(provider, method, dotPath, usual) {
  const own = EXTRA_PROBES[`${provider} ${method} ${dotPath}`] ?? {};
  const added = Object.entries(HOUSE_FIELDS[provider] ?? {}).map(
    ([name, fields]) => [name, { ...usual, body: { ...usual.body, ...fields } }]
  );
  return [...Object.entries(own), ...added].map(
    ([name, { positional = {}, body }]) => [
      `extra@${name}`,
      { positional, body },
    ]
  );
}

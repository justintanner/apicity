// Exchanges written for one rule of the actual-charge reader each. The
// recordings show what providers really answer; these show what the reader
// does with everything else: a field of the wrong type, a stream cut short,
// a job still running, a charge the tables have no rate for.
import { load } from "./lib.mjs";

const { PRICING } = await load("pricing/index");

/** One exchange, with the parts a case does not care about filled in. */
function exchange(provider, parts) {
  return {
    provider,
    method: "POST",
    url: "https://api.example.com/v1/x",
    status: 200,
    requestBody: null,
    responseHeaders: {},
    responseBody: null,
    ...parts,
  };
}

const answers = (provider, parts, bodies) =>
  bodies.map((responseBody) => exchange(provider, { ...parts, responseBody }));

const firstKey = (provider, matches) =>
  Object.keys(PRICING[provider]).find((key) => matches(PRICING[provider][key]));

const tokenRow = (entry) => entry.kind === "tokens";

// ---------------------------------------------------------------------------
// Token usage.

const OPENAI = firstKey(
  "openai",
  (entry) => tokenRow(entry) && entry.rate.cacheRead !== undefined
);
const XAI = firstKey("xai", tokenRow);
const ANTHROPIC = firstKey("anthropic", tokenRow);
const FIREWORKS = firstKey("fireworks", tokenRow);
const ALIBABA = firstKey("alibaba", tokenRow);
const KIMI = firstKey("kimicoding", tokenRow);

const OPENAI_CALL = {
  url: "https://api.openai.com/v1/responses",
  requestBody: { model: OPENAI },
};

const PLAIN = { input_tokens: 1000, output_tokens: 100 };

const OPENAI_USAGES = [
  PLAIN,
  { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1300 },
  { ...PLAIN, total_tokens: 1000 },
  { ...PLAIN, total_tokens: null },
  { input_tokens: 5 },
  { output_tokens: 5 },
  { input_tokens: "5", output_tokens: null },
  { output_tokens: 7, total_tokens: 20 },
  { ...PLAIN, input_tokens_details: { cached_tokens: 400 } },
  { ...PLAIN, input_token_details: { cached_tokens: 400 } },
  { ...PLAIN, prompt_tokens_details: { cached_tokens: 400 } },
  { ...PLAIN, cached_tokens: 400 },
  { ...PLAIN, input_tokens_details: { cached_tokens: 2000 } },
  { ...PLAIN, input_tokens_details: [{ cached_tokens: 4 }] },
  { ...PLAIN, input_tokens_details: { cache_write_tokens: 40 } },
  { ...PLAIN, prompt_tokens_details: { cache_write_tokens: 40 } },
  { ...PLAIN, output_tokens_details: { reasoning_tokens: 40 } },
  { ...PLAIN, completion_tokens_details: { reasoning_tokens: 40 } },
  { ...PLAIN, output_tokens_details: { thinking_tokens: 40 } },
  {
    ...PLAIN,
    input_tokens_details: { audio_tokens: 5, image_tokens: 6 },
    output_tokens_details: { audio_tokens: 7, image_tokens: 8 },
  },
  {
    ...PLAIN,
    input_token_details: {
      audio_tokens: 5,
      cached_tokens: 0,
      cached_tokens_details: { audio_tokens: 0 },
    },
    output_token_details: { audio_tokens: 7 },
  },
  {
    ...PLAIN,
    prompt_tokens_details: {
      image_tokens: 5,
      cached_tokens: 0,
      cached_tokens_details: { image_tokens: 0 },
    },
    completion_tokens_details: { audio_tokens: 7 },
  },
  {
    ...PLAIN,
    input_tokens_details: {
      image_tokens: 500,
      cached_tokens: 9,
      cached_tokens_details: { image_tokens: 4, audio_tokens: 5 },
    },
  },
  { ...PLAIN, seconds: 3.5 },
  { ...PLAIN, cache_creation: { ephemeral_1h_input_tokens: 5 } },
  { ...PLAIN, cache_creation: { ephemeral_1h_input_tokens: 0 } },
  { ...PLAIN, cache_creation: { ephemeral_5m_input_tokens: 5 } },
  { ...PLAIN, server_tool_use: { web_search_requests: 2 } },
  { ...PLAIN, server_tool_use: { web_search_requests: 0 } },
  { ...PLAIN, server_tool_use: { code_execution_requests: 1 } },
  { ...PLAIN, num_server_side_tools_used: 1 },
  { ...PLAIN, num_server_side_tools_used: 0 },
  { ...PLAIN, inference_geo: "us" },
  { ...PLAIN, inference_geo: "global" },
  { ...PLAIN, speed: "fast" },
  { ...PLAIN, service_tier: "priority" },
  ...[
    null,
    [],
    "x",
    {},
    { ttl_30m_tokens: 5 },
    { ttl_12h_tokens: 0 },
    { ttl_12h_tokens: 5 },
    { ttl_12h_tokens: null, ttl_24h_tokens: 5 },
    { ttl_30m_tokens: "5" },
    { ttl_30m_tokens: -1 },
    { ttl_30m_tokens: 1.5 },
    { ttl_30m_tokens: 2 ** 53 },
    { b: "x", 1: 5 },
  ].flatMap((details) => [
    {
      ...PLAIN,
      input_tokens_details: { cache_write_tokens_details: details },
    },
    {
      ...PLAIN,
      prompt_tokens_details: { cache_write_tokens_details: details },
    },
  ]),
  [],
  {},
  "x",
  null,
];

const USAGE_PLACES = [
  { usage: PLAIN },
  { response: { usage: PLAIN, model: "from-response" } },
  { message: { usage: PLAIN, model: "from-message" } },
  { choices: [{ usage: PLAIN }] },
  { choices: [] },
  { choices: [null, { usage: PLAIN }] },
  { choices: { 0: { usage: PLAIN } } },
  { usage: PLAIN, response: { usage: { input_tokens: 7 } } },
  [{ usage: { input_tokens: 5 } }, { usage: { output_tokens: 6 } }],
  [{ usage: PLAIN }, { usage: { input_tokens: null } }, null, 5, "x", []],
  [[{ usage: PLAIN }]],
  "text",
  5,
  [],
];

const TOOL_TYPES = [
  "web_search_call",
  "file_search_call",
  "code_interpreter_call",
  "image_generation_call",
  "message",
  "function_call",
  5,
];

const TIERS = [
  "standard",
  "default",
  "priority",
  "flex",
  "batch",
  "auto",
  "",
  5,
  null,
];

const STATUSES = ["queued", "in_progress", "completed", "", 5, null];

/** The three places an answer can name its tier. */
const tierBodies = (tier) => [
  { usage: PLAIN, service_tier: tier },
  { response: { usage: PLAIN, service_tier: tier } },
  { usage: { ...PLAIN, service_tier: tier } },
];

const openai = [
  ...answers(
    "openai",
    OPENAI_CALL,
    OPENAI_USAGES.map((usage) => ({ usage }))
  ),
  ...answers("openai", OPENAI_CALL, USAGE_PLACES),
  ...answers("openai", { ...OPENAI_CALL, requestBody: null }, USAGE_PLACES),
  ...answers(
    "openai",
    OPENAI_CALL,
    TOOL_TYPES.flatMap((type) => [
      { usage: PLAIN, output: [{ type: "reasoning" }, { type }] },
      { response: { usage: PLAIN, output: [{ type }] } },
      { usage: PLAIN, output: { type } },
    ])
  ),
  ...answers("openai", OPENAI_CALL, TIERS.flatMap(tierBodies)),
  ...answers("openai", OPENAI_CALL, [
    [{ service_tier: "flex" }, { usage: PLAIN, service_tier: "default" }, {}],
    ...STATUSES.flatMap((status) => [
      { status, usage: PLAIN },
      [{ response: { status } }, { type: "x" }],
      { status, response: { status: "queued" } },
    ]),
  ]),
  ...[
    { model: 5, model_id: OPENAI },
    { model: null, model_id: OPENAI },
    { model: "" },
    { model: "nope" },
    { model: "constructor" },
    { model: OPENAI, speed: "fast" },
    { model: OPENAI, service_tier: "priority" },
    {},
  ].map((requestBody) =>
    exchange("openai", {
      ...OPENAI_CALL,
      requestBody,
      responseBody: { model: OPENAI, usage: PLAIN },
    })
  ),
];

// Regional hosts bill an uplift; the text before the path decides.
const HOSTS = [
  "https://us.api.openai.com/v1/responses",
  "http://eu.api.openai.com/v1/responses",
  "https://eu.api.x.ai/v1/responses",
  "https://us.api.x.ai/v1/responses",
  "http://us.api.x.ai/v1/responses",
  "https://us.api.x.ai:443/v1/responses",
  "https://us.api.x.ai:8443/v1/responses",
  "https://us.api.x.ai",
  "https://US.api.x.ai/v1/responses",
  "https://usa.api.x.ai/v1/responses",
  "https://u.api.x.ai/v1",
  "https://us.api.fireworks.ai/inference/v1/chat/completions",
  "https://api.fireworks.ai/inference/v1/chat/completions",
  "https://us.api.openai.com.evil.example/",
  "ftp://us.api.openai.com/",
  "https://",
  "not a url?x=/v1/videos/",
  "/v1/videos/abc",
  "",
];

const MODEL_OF = {
  openai: OPENAI,
  xai: XAI,
  fireworks: FIREWORKS,
  anthropic: ANTHROPIC,
};

const regional = Object.entries(MODEL_OF).flatMap(([provider, model]) =>
  HOSTS.map((url) =>
    exchange(provider, {
      url,
      requestBody: { model, service_tier: "auto" },
      responseBody: { usage: PLAIN },
    })
  )
);

const tiered = ["xai", "fireworks", "anthropic"].flatMap((provider) =>
  TIERS.flatMap((tier) =>
    tierBodies(tier).map((responseBody) =>
      exchange(provider, {
        requestBody: { model: MODEL_OF[provider], service_tier: "priority" },
        responseBody,
      })
    )
  )
);

const ANTHROPIC_INPUT = { input_tokens: 1000, output_tokens: 100 };

const split = (five, hour) => ({
  cache_creation: {
    ...(five !== undefined ? { ephemeral_5m_input_tokens: five } : {}),
    ...(hour !== undefined ? { ephemeral_1h_input_tokens: hour } : {}),
  },
});

const SPLIT_PARTS = [undefined, 0, 30, 70, -1, 1.5, "30", null];

const ANTHROPIC_USAGES = [
  ANTHROPIC_INPUT,
  { ...ANTHROPIC_INPUT, cache_read_input_tokens: 50 },
  { ...ANTHROPIC_INPUT, cache_read_input_tokens: null },
  { ...ANTHROPIC_INPUT, cache_creation_input_tokens: 100 },
  { ...ANTHROPIC_INPUT, cache_creation_input_tokens: -5, ...split(1, 2) },
  { ...ANTHROPIC_INPUT, cache_creation_input_tokens: "5", ...split(1, 2) },
  { ...ANTHROPIC_INPUT, cache_creation: null },
  { ...ANTHROPIC_INPUT, cache_creation: [] },
  ...SPLIT_PARTS.flatMap((five) =>
    SPLIT_PARTS.flatMap((hour) => [
      { ...ANTHROPIC_INPUT, ...split(five, hour) },
      {
        ...ANTHROPIC_INPUT,
        cache_creation_input_tokens: 100,
        ...split(five, hour),
      },
    ])
  ),
];

const anthropic = [
  ...answers(
    "anthropic",
    { requestBody: { model: ANTHROPIC } },
    ANTHROPIC_USAGES.map((usage) => ({ usage }))
  ),
  // The same split is priced by nobody but Anthropic.
  ...answers(
    "alibaba",
    { requestBody: { model: ALIBABA } },
    ANTHROPIC_USAGES.slice(0, 20).map((usage) => ({ usage }))
  ),
  ...answers("anthropic", { requestBody: { model: ANTHROPIC } }, [
    [
      {
        type: "message_start",
        message: { model: ANTHROPIC, usage: { input_tokens: 9 } },
      },
      { type: "message_delta", usage: { output_tokens: 12 } },
      { type: "message_stop" },
    ],
  ]),
];

const xai = [
  ...answers("xai", { requestBody: { model: XAI } }, [
    { usage: { ...PLAIN, cost_in_usd_ticks: 12345678 } },
    { usage: { cost_in_usd_ticks: 0 } },
    { response: { usage: { ...PLAIN, cost_in_usd_ticks: 5 } } },
    { usage: { ...PLAIN, cost_in_usd_ticks: "5" } },
  ]),
  ...["GET", "POST", "DELETE"].flatMap((method) =>
    [
      { status: "pending" },
      { status: "done", video: { duration: 6 } },
      { video: { duration: "6" } },
      { usage: { cost_in_usd_ticks: 7 }, video: { duration: 6 } },
    ].flatMap((responseBody) =>
      ["/v1/videos/abc", "/v1/videos", "/v1/videos/generations"].map((path) =>
        exchange("xai", {
          method,
          url: `https://api.x.ai${path}`,
          requestBody: { model: "grok-imagine-video", duration: 6 },
          responseBody,
        })
      )
    )
  ),
];

// ---------------------------------------------------------------------------
// Tasks.

const KIE_WORDS = [
  "pending",
  "PENDING",
  "wait",
  "Waiting for it",
  "waiting\nmore",
  "queueing",
  "queu\u2028",
  "generating",
  "running",
  "processing",
  "processing_validate",
  "TEXT_SUCCESS",
  "FIRST_SUCCESS",
  "SUCCESS",
  "CREATE_TASK_FAILED",
  "\u6210\u529f",
  "",
  "a waiting",
  "queue",
  "ruNNing ",
];

const KIE_MODEL = firstKey("kie", tokenRow);

const KIE_NO_CACHE = firstKey(
  "kie",
  (entry) => tokenRow(entry) && entry.rate.cacheRead === undefined
);

const KIE_POLL = {
  method: "GET",
  url: "https://api.kie.ai/api/v1/jobs/recordInfo",
};

/** Where a KIE task says how long its audio is, and what does not count. */
const KIE_DURATIONS = [12.5, 0, -1, "12.5", null, 1e21];
const KIE_RESULT_TEXTS = [
  ...KIE_DURATIONS.map((duration) =>
    JSON.stringify({ resultObject: { duration } })
  ),
  "",
  "no JSON",
  "null",
  "[]",
  '{"resultObject":[{"duration":3}]}',
];
const kieTimed = [
  ...KIE_DURATIONS.map((duration) => ({
    response: { resultObject: { duration } },
  })),
  ...KIE_RESULT_TEXTS.map((resultJson) => ({ resultJson })),
  { resultJson: { resultObject: { duration: 3 } } },
  // The response goes before the text, unless it says nothing.
  ...[12.5, 0].map((duration) => ({
    response: { resultObject: { duration } },
    resultJson: JSON.stringify({ resultObject: { duration: 4 } }),
  })),
].map((data) => ({ data: { state: "success", creditsConsumed: 2, ...data } }));

const kie = [
  ...answers("kie", KIE_POLL, kieTimed),
  ...answers("kie", KIE_POLL, [
    ...["success", "fail", "failed", "waiting", "", 5, null].map((state) => ({
      data: { state, creditsConsumed: 12.5, model: "from-data" },
    })),
    ...[0, 1, 2, 3, null, "SUCCESS", "GENERATING", true].map((successFlag) => ({
      data: { successFlag, status: "PENDING" },
    })),
    ...KIE_WORDS.map((status) => ({ data: { status } })),
    { data: { creditsConsumed: 0 } },
    { data: null },
    { data: [] },
    { code: 200 },
  ]),
  ...[0, 1, 2, 3].map((successFlag) =>
    exchange("kie", {
      method: "GET",
      url: "https://api.kie.ai/api/v1/suno/cover/record-info?taskId=a",
      responseBody: { data: { successFlag } },
    })
  ),
  ...["POST", "GET"].flatMap((method) =>
    [{ data: { taskId: "a" } }, { data: { taskId: null } }, { data: {} }].map(
      (responseBody) => exchange("kie", { method, responseBody })
    )
  ),
  ...answers("kie", { requestBody: { model: KIE_MODEL } }, [
    { usage: PLAIN, credits_consumed: 1.25 },
    [{ credits_consumed: 1 }, { credits_consumed: 2 }, { usage: PLAIN }],
    [{ credits_consumed: "2" }, {}],
    { usage: { ...PLAIN, cost_in_usd_ticks: 5 } },
    {
      usage: PLAIN,
      tool_usage: {
        image_gen: {
          input_tokens_details: { image_tokens: 3 },
          output_tokens_details: { image_tokens: 4 },
        },
      },
    },
    {
      usageMetadata: {
        promptTokenCount: 10,
        candidatesTokenCount: 5,
        thinkingTokenCount: 3,
      },
    },
  ]),
  ...[KIE_NO_CACHE, KIE_MODEL].filter(Boolean).flatMap((model) =>
    [
      { ...PLAIN, input_tokens_details: { cached_tokens: 5 } },
      { ...PLAIN, input_tokens_details: { cache_write_tokens: 5 } },
      { ...PLAIN, cache_read_input_tokens: 5 },
      { ...PLAIN, cache_creation_input_tokens: 5 },
    ].map((usage) =>
      exchange("kie", { requestBody: { model }, responseBody: { usage } })
    )
  ),
];

const MACHGEN = "https://api.machgen.ai/api/v0";

const MACHGEN_PATHS = [
  "/tasks/abc",
  "/tasks/abc/",
  "/tasks/",
  "/tasks//billing",
  "/tasks/abc/billing",
  "/tasks/abc/billing/more",
  "/tasks/abc/other",
  "/tasks/api/v0/tasks/xyz/billing",
  "/tasks/a%2Fb/billing?x=1",
  "/generate",
  "/generate/more",
  "/upscale/quote",
  "/other",
];

const machgen = [
  ...MACHGEN_PATHS.flatMap((path) =>
    [
      { task_id: "from-body", status: "RUNNING" },
      { task_id: "", status: "COMPLETED", metadata: { duration_secs: 6 } },
      { status: 5, generation_cost_micros: 298000, net_cost_micros: 149000 },
    ].map((responseBody) =>
      exchange("machgen", {
        method: "GET",
        url: `${MACHGEN}${path}`,
        responseBody,
      })
    )
  ),
  ...[200, 202, 400, 404, 409, 500].map((status) =>
    exchange("machgen", {
      method: "GET",
      url: `${MACHGEN}/tasks/abc/billing`,
      status,
      responseBody: { net_cost_micros: 5 },
    })
  ),
  ...["PENDING", "QUEUED", "RUNNING", "PROCESSING", "FAILED", "", null].map(
    (status) =>
      exchange("machgen", {
        method: "GET",
        url: `${MACHGEN}/tasks/abc`,
        responseBody: {
          status,
          metadata: { model: "MiniMax-H3", duration_secs: -1 },
        },
      })
  ),
  ...[["a", "b"], ["a"], ["a", "", 5, null], ["a", "a"], [], "a", null].map(
    (task_ids) =>
      exchange("machgen", {
        url: `${MACHGEN}/generate`,
        requestBody: {
          model: "MiniMax-H3",
          task_type: "TEXT_TO_VIDEO",
          video_config: { height: 768, duration_secs: 6 },
        },
        responseBody: { task_ids, metadata: { model: "alias" } },
      })
  ),
];

const FAL_URLS = [
  "https://fal.run/fal-ai/x/y",
  "https://fal.run//double",
  "https://queue.fal.run/fal-ai/x",
  "https://queue.fal.run/fal-ai/x/requests/1/status",
  "https://queue.fal.run/fal-ai/x/requests/1",
  "https://queue.fal.run:443/fal-ai/x/requests/1",
  "https://queue.fal.run:8443/fal-ai/x/requests/1",
  "https://QUEUE.fal.run/fal-ai/x/requests/1",
  "fal-ai/x",
  "/fal-ai/x?a=b",
  "",
  "http://[bad",
  "https://a b/",
  "mailto:someone",
];

const fal = [
  ...FAL_URLS.flatMap((url) =>
    ["GET", "POST"].flatMap((method) =>
      [200, 202].map((status) =>
        exchange("fal", {
          method,
          url,
          status,
          responseHeaders: { "x-fal-billable-units": "1.5" },
          responseBody: { video: { duration: 5 } },
        })
      )
    )
  ),
  ...answers("fal", { method: "GET", url: FAL_URLS[0] }, [
    { audio: { duration: 2 }, audio_duration: 3, output_duration: 4 },
    { audio_duration: 3, output_duration: 4 },
    { output_duration: 4 },
    { video: { duration: "5" }, audio: { duration: 0 } },
    { usage: { ...PLAIN, cost: 0.0125 } },
    { usage: { cost: 0 } },
    { usage: { cost: "1" } },
    { usage: { seconds: 9 }, video: { duration: 5 } },
  ]),
];

// ---------------------------------------------------------------------------
// Headers, credits and plans.

const HEADER_TEXTS = [
  "0",
  "12",
  " 12.5 ",
  "1e3",
  "0x10",
  "-5",
  "",
  "  ",
  "abc",
  "1,5",
  "Infinity",
  "NaN",
];

const elevenlabs = [
  ...HEADER_TEXTS.flatMap((text) => [
    exchange("elevenlabs", { responseHeaders: { "character-cost": text } }),
    exchange("elevenlabs", {
      responseHeaders: { "fiat-cost-before-overages": text },
    }),
    exchange("elevenlabs", {
      responseHeaders: {
        "character-cost": "7",
        "fiat-cost-before-overages": text,
      },
    }),
  ]),
  ...answers(
    "elevenlabs",
    { requestBody: { model_id: "scribe_v2" }, dotPath: "v1.speechToText" },
    [
      { audio_duration_secs: 12.5 },
      { metadata: { cost: 5, call_duration_secs: 60 } },
      {
        metadata: {
          call_duration_secs: 60,
          charging: { tts_usage: { total_characters: 900 } },
        },
      },
      { metadata: null },
      { metadata: "x" },
    ]
  ),
];

const plans = [
  ...answers("firecrawl", {}, [
    { data: { creditsCost: 5 } },
    { data: { creditsCost: 0 } },
    { data: {} },
  ]),
  ...["kimicoding", "zaicoding"].flatMap((provider) =>
    answers(provider, { requestBody: { model: KIMI } }, [
      { usage: PLAIN },
      { status: "queued" },
      {},
    ])
  ),
  ...["quo", "s3", "x", "telegram", "", "nope"].flatMap((provider) => [
    exchange(provider, { responseBody: { model: "m", usage: PLAIN } }),
    exchange(provider, { status: 500 }),
  ]),
  ...["completed", "failed", "created", "processing", null, 5, ""].flatMap(
    (status) =>
      ["GET", "POST"].map((method) =>
        exchange("wavespeed", {
          method,
          responseBody: {
            data: { status, model: "a/b", timings: { inference: 5 } },
          },
        })
      )
  ),
  ...answers("wavespeed", { requestBody: { model: "sent" } }, [
    { data: { model: 5, timings: {} } },
    {},
  ]),
];

const ALIBABA_TASK =
  "https://dashscope-intl.aliyuncs.com/api/v1/tasks/0a1b2c3d";

const alibaba = [
  ...["PENDING", "RUNNING", "SUCCEEDED", "FAILED", "", null].flatMap(
    (task_status) => [
      exchange("alibaba", {
        method: "GET",
        url: ALIBABA_TASK,
        responseBody: { output: { task_status } },
      }),
      exchange("alibaba", {
        method: "GET",
        url: ALIBABA_TASK,
        responseBody: {
          output: { task_status },
          usage: { duration: 5, image_count: 2 },
        },
      }),
    ]
  ),
  ...["POST", "GET"].flatMap((method) =>
    answers("alibaba", { method }, [
      { output: { task_id: "a" } },
      { output: { task_id: null } },
      { output: { task_id: "a" }, usage: { duration: 5 } },
      { output: {} },
    ])
  ),
  ...[
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
    "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    "https://dashscope-us.aliyuncs.com/compatible-mode/v1/chat/completions",
    "https://coding-intl.dashscope.aliyuncs.com/v1/chat/completions",
    "not a url",
  ].map((url) =>
    exchange("alibaba", {
      url,
      requestBody: { model: ALIBABA },
      responseBody: { usage: PLAIN, model: "alias" },
    })
  ),
];

const PROMPT = "fireworks-prompt-tokens";
const CACHED = "fireworks-cached-prompt-tokens";

const fireworks = [
  ...[
    {},
    { [PROMPT]: "9" },
    { [CACHED]: "3" },
    { [PROMPT]: "9", [CACHED]: "3" },
    { [PROMPT]: "x", [CACHED]: "" },
  ].flatMap((responseHeaders) =>
    answers(
      "fireworks",
      { responseHeaders, requestBody: { model: FIREWORKS } },
      [
        {},
        { usage: PLAIN },
        { usage: { ...PLAIN, prompt_tokens_details: { cached_tokens: 4 } } },
        {
          jobProgress: {
            inputTokens: 50,
            outputTokens: 6,
            cachedInputTokenCount: 7,
          },
        },
      ]
    )
  ),
  ...[
    "JOB_STATE_COMPLETED",
    "JOB_STATE_FAILED",
    "JOB_STATE_CANCELLED",
    "JOB_STATE_EXPIRED",
    "JOB_STATE_EARLY_STOPPED",
    "JOB_STATE_RUNNING",
    "JOB_STATE_",
    "RUNNING",
    5,
  ].map((state) =>
    exchange("fireworks", {
      method: "GET",
      responseBody: { state, acceleratorSeconds: 90 },
    })
  ),
];

// ---------------------------------------------------------------------------
// Google.

const GOOGLE_KEYS = [
  firstKey("google", tokenRow),
  firstKey("google", (entry) => entry.modalityRates?.image !== undefined),
  firstKey("google", (entry) => entry.modalityRates?.audio !== undefined),
  firstKey(
    "google",
    (entry) => tokenRow(entry) && entry.modalityRates === undefined
  ),
];

const googleUrl = (model) =>
  `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`;

const text = (tokenCount) => ({ modality: "TEXT", tokenCount });
const image = (tokenCount) => ({ modality: "IMAGE", tokenCount });
const audio = (tokenCount) => ({ modality: "AUDIO", tokenCount });
const video = (tokenCount) => ({ modality: "VIDEO", tokenCount });

const COUNTS = { promptTokenCount: 100, candidatesTokenCount: 50 };
const CACHE = { ...COUNTS, cachedContentTokenCount: 30 };

const GOOGLE_METADATA = [
  COUNTS,
  {},
  { promptTokenCount: "5" },
  { ...COUNTS, thoughtsTokenCount: 20 },
  { promptTokenCount: 100, thoughtsTokenCount: 20 },
  { ...COUNTS, thoughtsTokenCount: null, thinkingTokenCount: 5 },
  CACHE,
  { ...COUNTS, promptTokensDetails: [text(60), image(40)] },
  { ...COUNTS, promptTokensDetails: [text(60), audio(40)] },
  { ...COUNTS, candidatesTokensDetails: [image(50)] },
  { ...COUNTS, candidatesTokensDetails: [audio(50)] },
  { ...COUNTS, promptTokensDetails: [{ modality: "VIDEO", tokenCount: 5 }] },
  { ...COUNTS, promptTokensDetails: [{ modality: "TEXT" }, image(-1)] },
  { ...COUNTS, promptTokensDetails: [{ modality: "TEXT" }, null, 5, {}] },
  { ...COUNTS, promptTokensDetails: [{ modality: null, tokenCount: 1 }] },
  { ...COUNTS, promptTokensDetails: "x" },
  { ...CACHE, promptTokensDetails: [text(60), image(40)] },
  {
    ...CACHE,
    promptTokensDetails: [text(60), image(40)],
    cacheTokensDetails: [text(30)],
  },
  {
    ...CACHE,
    promptTokensDetails: [text(60), image(20), audio(20)],
    cacheTokensDetails: [text(10), image(10), audio(10)],
  },
  {
    ...CACHE,
    promptTokensDetails: [text(60), audio(40)],
    cacheTokensDetails: [text(29)],
  },
  {
    ...CACHE,
    promptTokensDetails: [text(60), image(40)],
    cacheTokensDetails: [text(10), image(20)],
  },
  {
    ...CACHE,
    promptTokensDetails: [text(60), audio(40)],
    cacheTokensDetails: [text(10), audio(20)],
  },
  {
    ...CACHE,
    promptTokensDetails: [text(60), video(40)],
    cacheTokensDetails: [text(10), video(20)],
  },
  { ...CACHE, promptTokensDetails: [text(60), video(40)] },
  { ...CACHE, cacheTokensDetails: [audio(30)] },
  { ...CACHE, cacheTokensDetails: [{ modality: "DOCUMENT", tokenCount: 1 }] },
];

const byModality = (...pairs) =>
  pairs.map(([modality, tokens]) => ({ modality, tokens }));

const TOTALS = { total_input_tokens: 100, total_output_tokens: 50 };

const INTERACTIONS = [
  TOTALS,
  { total_input_tokens: 100 },
  { total_thought_tokens: 9 },
  { total_cached_tokens: 9 },
  { ...TOTALS, total_thought_tokens: 9 },
  { ...TOTALS, total_thought_tokens: 9, total_tokens: 159 },
  { ...TOTALS, total_thought_tokens: 9, total_tokens: 158 },
  { ...TOTALS, total_cached_tokens: 10 },
  {
    ...TOTALS,
    total_thought_tokens: 9,
    output_tokens_by_modality: byModality(["text", 50]),
  },
  {
    ...TOTALS,
    total_thought_tokens: 9,
    output_tokens_by_modality: byModality(["text", 40]),
  },
  {
    ...TOTALS,
    input_tokens_by_modality: byModality(
      ["TEXT", 60],
      ["Image", 10],
      ["audio", 10],
      ["video", 20]
    ),
    output_tokens_by_modality: byModality(["video", 50]),
  },
  {
    ...TOTALS,
    output_tokens_by_modality: byModality(["image", 20], ["audio", 30]),
  },
  { ...TOTALS, input_tokens_by_modality: byModality(["document", 60]) },
  { ...TOTALS, cached_tokens_by_modality: byModality([5, 60]) },
  { ...TOTALS, input_tokens_by_modality: byModality(["image", 0]) },
  { ...TOTALS, input_tokens_by_modality: [null, [], "x", { tokens: "5" }] },
  { ...TOTALS, input_tokens_by_modality: { modality: "text", tokens: 5 } },
];

const GOOGLE_URLS = [
  "https://a.example/v1/models/m:generateContent",
  "https://a.example/v1/models/models/m:generateContent",
  "https://a.example/v1/models/:generateContent",
  "https://a.example/v1/models/a/b:generateContent",
  "https://a.example/v1/models/m",
  "https://a.example/v1/models/m%3Ax:y",
  "no url /models/m:y?z",
];

const googleModels = [...new Set(GOOGLE_KEYS.filter(Boolean))];

const google = [
  ...googleModels.flatMap((model) =>
    answers(
      "google",
      { url: googleUrl(model), requestBody: { contents: [] } },
      GOOGLE_METADATA.map((usageMetadata) => ({ usageMetadata }))
    )
  ),
  ...googleModels.slice(0, 2).flatMap((model) =>
    answers(
      "google",
      {
        url: "https://aiplatform.googleapis.com/v1/interactions",
        requestBody: { model },
      },
      INTERACTIONS.map((usage) => ({ usage, model }))
    )
  ),
  ...answers("google", { url: googleUrl(googleModels[0]) }, [
    [
      { usageMetadata: { promptTokenCount: 5 } },
      {
        usageMetadata: {
          candidatesTokenCount: 6,
          promptTokensDetails: [text(5)],
        },
      },
      { usageMetadata: { promptTokensDetails: null } },
    ],
    { totalBillableCharacters: 77 },
    { status: "in_progress" },
    { response: { status: "queued" } },
    {},
  ]),
  ...GOOGLE_URLS.map((url) =>
    exchange("google", {
      url,
      requestBody: { model: "sent" },
      responseBody: { usageMetadata: COUNTS },
    })
  ),
];

// ---------------------------------------------------------------------------
// Failures and captures cut short.

const FLAG_SETS = [
  {},
  { bodyTruncated: true },
  { responseCut: true },
  { streamIncomplete: true },
  { bodyTruncated: true, responseCut: true },
  { bodyTruncated: false, responseCut: false, streamIncomplete: false },
];

const STREAMS = [
  [],
  [{ type: "message_start", message: { usage: { input_tokens: 5 } } }],
  [{ type: "message_delta", usage: { output_tokens: 5 } }],
  [{ type: "response.completed", response: { usage: PLAIN } }],
  [{ type: "response.incomplete" }],
  [{ type: "response.failed" }],
  [{ type: "response.done" }],
  [{ type: "other", usage: PLAIN }],
  [{ usage: PLAIN }],
  [{ usage: PLAIN, choices: [] }],
  [{ usage: PLAIN, choices: [{ finish_reason: null }] }],
  [{ usage: PLAIN, choices: [{ finish_reason: "stop" }] }],
  [{ usage: PLAIN, choices: [null] }],
  [{ credits_consumed: null }],
  [{ usageMetadata: COUNTS, candidates: [{ finishReason: "STOP" }] }],
  [{ usageMetadata: COUNTS, candidates: [{ finishReason: null }] }],
  [{ usageMetadata: COUNTS, candidates: [{}] }],
  [{ usageMetadata: COUNTS }],
  [{ usage: { output_tokens: 5 } }],
];

const captured = [
  ...[200, 0, 400, 404, 409, 429, 500, 503].flatMap((status) =>
    FLAG_SETS.flatMap((flags) => [
      exchange("openai", { ...OPENAI_CALL, status, ...flags }),
      exchange("kie", {
        ...KIE_POLL,
        method: "POST",
        status,
        ...flags,
        responseBody: { data: { taskId: "a" } },
      }),
    ])
  ),
  ...STREAMS.flatMap((responseBody) =>
    FLAG_SETS.slice(1, 4).map((flags) =>
      exchange("openai", { ...OPENAI_CALL, ...flags, responseBody })
    )
  ),
  exchange("elevenlabs", {
    responseCut: true,
    responseHeaders: { "character-cost": "5" },
  }),
  exchange("elevenlabs", {
    responseCut: true,
    responseHeaders: { "fiat-cost-before-overages": "5" },
  }),
  // The answer names a per-unit row, and the request had no body.
  ...["alibaba", "elevenlabs", "openai", "wavespeed", "xai"].flatMap(
    (provider) => {
      const model = firstKey(provider, ({ kind }) => kind === "perUnit");
      return [{ duration: 5 }, {}].map((usage) =>
        exchange(provider, {
          responseBody: { model, data: { model }, usage },
        })
      );
    }
  ),
  // A field left out is not the same as a body that is null.
  ...FLAG_SETS.map((flags) =>
    exchange("openai", { ...OPENAI_CALL, ...flags, responseBody: undefined })
  ),
];

export const CORNER_EXCHANGES = [
  ...openai,
  ...regional,
  ...tiered,
  ...anthropic,
  ...xai,
  ...kie,
  ...machgen,
  ...fal,
  ...elevenlabs,
  ...plans,
  ...alibaba,
  ...fireworks,
  ...google,
  ...captured,
];

// ---------------------------------------------------------------------------
// Merges.

const submit = (task_ids) =>
  exchange("machgen", {
    url: `${MACHGEN}/generate`,
    requestBody: { model: "MiniMax-H3" },
    responseBody: { task_ids },
  });

const poll = (id, status) =>
  exchange("machgen", {
    method: "GET",
    url: `${MACHGEN}/tasks/${id}`,
    responseBody: { task_id: id, status, metadata: { duration_secs: 6 } },
  });

const receipt = (id, body, status = 200) =>
  exchange("machgen", {
    method: "GET",
    url: `${MACHGEN}/tasks/${id}/billing`,
    status,
    responseBody: { task_id: id, ...body },
  });

const paid = (net, list) => ({
  net_cost_micros: net,
  generation_cost_micros: list,
});

const kieSubmit = exchange("kie", {
  requestBody: { model: "a" },
  responseBody: { data: { taskId: "t" } },
});

const kiePoll = (state, creditsConsumed) =>
  exchange("kie", {
    ...KIE_POLL,
    responseBody: { data: { state, creditsConsumed, model: "alias" } },
  });

const videoSubmit = exchange("xai", {
  url: "https://api.x.ai/v1/videos/generations",
  requestBody: { model: "grok-imagine-video", duration: 6 },
  responseBody: { request_id: "a" },
});

const videoPoll = (responseBody) =>
  exchange("xai", {
    method: "GET",
    url: "https://api.x.ai/v1/videos/a",
    responseBody,
  });

const priced = exchange("openai", {
  ...OPENAI_CALL,
  responseBody: { usage: PLAIN, service_tier: "default" },
});

export const CORNER_MERGES = [
  [],
  [kieSubmit],
  [kieSubmit, kiePoll("waiting", 0), kiePoll("success", 12)],
  [kieSubmit, kiePoll("success", 12), kieSubmit],
  [kieSubmit, kiePoll("fail", 0)],
  [videoSubmit, videoPoll({ status: "pending" })],
  [videoSubmit, videoPoll({ status: "done", video: { duration: 6 } })],
  [videoSubmit, videoPoll({ status: "done", video: { duration: 0 } })],
  [priced, priced],
  [priced, kieSubmit],
  [
    exchange("openai", {
      ...OPENAI_CALL,
      responseBody: { usage: PLAIN, output: [{ type: "web_search_call" }] },
    }),
    priced,
  ],
  [submit(["a", "b"])],
  [submit(["a", "b"]), poll("a", "RUNNING")],
  [submit(["a", "b"]), poll("a", "COMPLETED"), poll("b", "COMPLETED")],
  [
    submit(["a", "b"]),
    poll("a", "COMPLETED"),
    receipt("a", paid(5, 10)),
    receipt("b", paid(7, 14)),
  ],
  [submit(["a", "b"]), receipt("a", paid(5, 10)), poll("b", "COMPLETED")],
  [submit(["a", "b"]), receipt("a", {}), receipt("b", {})],
  [submit(["a", "b"]), receipt("a", {}, 409), receipt("b", paid(7, 14))],
  [submit(["a", "b"]), receipt("c", paid(5, 10))],
  [submit(["a", "b"]), submit(["a", "b"])],
  [submit(["a", "b"]), kieSubmit],
  [submit(["a", "a"]), receipt("a", paid(5, 10))],
  [submit(["a"]), receipt("a", paid(5, 10))],
  [
    submit(["a", "b", "c"]),
    ...["c", "a", "b"].map((id) => receipt(id, paid(0.1, 0.2))),
  ],
];

/** One part as `extractActual` returns it, with nothing read. */
function part(fields) {
  return {
    provider: "machgen",
    dotPath: null,
    model: null,
    usage: {},
    evidence: [],
    statedUsd: null,
    statedListUsd: null,
    derivedUsd: null,
    usd: null,
    basis: "none",
    settled: true,
    rateAsOf: null,
    warnings: [],
    ...fields,
  };
}

const several = part({ taskIds: ["a", "b"], settled: false });

const child = (taskId, fields) => part({ taskId, ...fields });

const rated = (usd, asOf) => ({ unitRate: { usd, asOf } });

/** Merges of parts no exchange gives today, for the fields a part may hold. */
export const CORNER_PARTS = [
  [several, child("a"), child("b")],
  [several, child("a", { settled: false }), child("b")],
  [several, child("a", { warnings: ["w"] }), child("b", { warnings: ["w"] })],
  [several, child("a", { notes: ["n"] }), child("b", { notes: ["n", "m"] })],
  [
    { ...several, ...rated(2, null), notes: [], uncoveredCharge: "" },
    child("a", { uncoveredCharge: "fee", serviceTier: "flex" }),
    child("b", { uncoveredCharge: "other", serviceTier: "" }),
  ],
  [
    { ...several, serviceTier: "default", model: "m", evidence: ["e"] },
    child("b", { derivedUsd: 0.1, rateAsOf: "2026-01-01", evidence: ["e"] }),
    child("a", { derivedUsd: 0.2, rateAsOf: null, usage: { seconds: 5 } }),
  ],
  [several, child("a", { statedListUsd: 1 }), child("b", { statedUsd: 1 })],
  [several, child("a", { taskIds: [] }), child("b")],
  [several, child(""), child("b")],
  [{ ...several, taskIds: [] }, child("a")],
  [part(rated(0.5, "2026-01-01")), part({ usage: { seconds: 4 } })],
  [part(rated(0.5, null)), part({ usage: { images: 4, characters: 9 } })],
  [part(rated(0.5, null)), part({ usage: { characters: 9 } })],
  [
    part(rated(0.5, null)),
    part({ ...rated(0.25, "2026-02-02"), usage: { seconds: 4 } }),
  ],
  [
    part({ ...rated(0.5, null), derivedUsd: 0, rateAsOf: "2026-01-01" }),
    part({ usage: { seconds: 4 } }),
  ],
  [part({ notes: [] }), part({ notes: [] })],
  [part({ notes: ["n", "n"] }), part({ notes: ["m"] })],
  [part({ usage: { billableUnits: 0 } }), part({ settled: false })],
  [part({ statedListUsd: 0 }), part({ settled: false })],
  [part({ settled: false }), part({ statedUsd: 1 }), part({ statedUsd: 2 })],
  [part({ uncoveredCharge: "" }), part({ uncoveredCharge: "fee" })],
  [part({ serviceTier: "flex" }), part({ serviceTier: "" })],
  [part({ model: "" }), part({ model: "m" })],
  [part({ usage: { seconds: 1, images: 2 } }), part({ usage: { seconds: 0 } })],
];

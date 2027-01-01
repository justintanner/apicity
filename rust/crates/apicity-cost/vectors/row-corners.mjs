// Payloads for branches of the pricing rows that the search of
// `payloads.mjs` does not find: each needs several fields to hold values that
// belong together (a width with a height, an operation with its hint). The
// first list came out of a longer search guided by the coverage of the built
// TypeScript, the second was written by reading the branches left after it.

const FOUND = {
  "alibaba wan3.0-video-prime": [
    [
      {
        parameters: { duration: 29 },
        input: { media: [{ type: "reference_video" }] },
      },
      { inputDurationSeconds: 10 },
    ],
  ],
  "bach Bach-1.0-Pro": [[{ input: { reference_inputs: [], task: "r2v" } }]],
  "elevenlabs eleven_realtime_v1_max": [
    [{}, { durationSeconds: 10, outputTokens: 52387, inputTokens: 5 }],
  ],
  "fal alibaba/happy-wan/reference-to-video": [
    [{ reference_video_urls: ["abc"] }, { inputDurationSeconds: 56048 }],
  ],
  "fal bytedance/seedream/v5.5/edit": [
    [{ image_size: { width: 4535, height: 1024 } }],
  ],
  "fal bytedance/seedream/v5.5/layerize": [
    [{}, { inputWidth: 1000000, inputHeight: 1000000 }],
  ],
  "fal bytedance/seedream/v5.5/text-to-image": [
    [{ image_size: { width: 3840, height: 1536 } }],
  ],
  "fal elevenlabs/music/v2": [[{ composition_plan: { chunks: [{}] } }]],
  "fal fal-ai/elevenlabs/music": [[{ composition_plan: { sections: [768] } }]],
  "fal fal-ai/hunyuan-image/v3/instruct/edit": [
    [{ image_size: { height: 2, width: 21.5 } }],
  ],
  "fal kling/v4.5-preview/reference-to-video": [
    [{ duration: null }, { durationSeconds: 10 }],
  ],
  "fal kling/v4/image-to-image": [
    [{ result_type: "series", series_amount: "auto" }],
    [{ image_urls: [{}], elements: "Hello, world" }],
  ],
  "fal krea/v3/edit": [
    [
      {
        image_urls: ["a"],
        reasoning_level: "high",
        image_size: { width: 3749, height: 2304 },
      },
    ],
    [{ image_urls: ["a"], image_size: { width: 5, height: 562 } }],
  ],
  "fal krea/v3/text-to-image": [
    [{ image_size: { width: 71533, height: 1024 } }],
  ],
  "fal pixverse/v7/reference-to-video": [
    [{ video_references: [{}] }, { inputDurationSeconds: 7.5 }],
  ],
  "fal tripo3d/p2/image-to-3d": [[{ texture: 5, pbr: [] }]],
  "googleflow omni-flash": [
    [
      { referenceVideo_1: "edit-11", startFrameIndex_1: 60 },
      { inputDurationSeconds: 1 },
    ],
  ],
  "googleflow omni-flash-1.2": [
    [{ startImage: "edit-11", duration: 77631, endImage: "duration" }],
  ],
  "googleflow videos/upscale": [[{}, { inputDurationSeconds: 13 }]],
  "kie kie/image-upscale": [
    [{}, { inputWidth: 30, inputHeight: 8 }],
    [{}, { inputWidth: 2, inputHeight: 41920 }],
  ],
  "kie kling-4.0/reference-to-video": [
    [{ input: { dynamic_range: "hdr", duration: "abc" } }],
  ],
  "kie minimax-h3/text-to-image": [
    [{ input: { width: 2560, height: 3106 } }],
    [{ input: { width: 1000000000, height: 15 } }],
  ],
  "kie nano-banana-3-layer-decomposition": [
    [{ input: { num_layers: 5, layer_prompts: ["a", "b", "c"] } }],
    [{ input: { layer_prompts: ["a", "b", "c"], num_layers: 3 } }],
  ],
  "kie pixverse-v7/reference-to-video": [
    [{ input: { video_references: ["a"] } }, { inputDurationSeconds: 20930 }],
  ],
  "machgen Eleven-v4": [[{ task_type: "T2D", audio_config: { turns: [] } }]],
  "machgen Fish-S3-Pro": [[{ task_type: "T2D", audio_config: {} }]],
  "machgen GPT-Image-2.6-Flare": [
    [{ image_output: { output_format: "svg" }, n: 5 }],
  ],
  "machgen GPT-Image-2.6-Sunburst": [
    [{ n: 2, image_output: { max_images: "64x3522" } }],
    [{ image_output: { layers: [] }, n: 9 }],
    [{ image_config: { width: 2048, height: 800 } }],
  ],
  "machgen Gemini-Omni-1.2-Flash": [
    [
      {
        model: "Gemini-Omni-1.2-Flash",
        task_type: "R2V",
        reference_video_operation: "extend",
        src_video_urls: [768],
      },
    ],
    [
      { reference_video_operation: "extend" },
      { inputWidth: 10, inputHeight: 7.5 },
    ],
  ],
  "machgen Kling-v4": [
    [
      {
        model: "Seedance-2.5",
        video_config: { duration_secs: 7.5 },
        task_type: "R2V",
        src_video_urls: [{}],
      },
    ],
  ],
  "machgen MiniMax-H3": [
    [
      {
        model: "MiniMax-H3",
        task_type: "T2V",
        video_config: { num_frames: 29 },
      },
    ],
  ],
  "machgen Seedance-2.5": [[{ model: "Kling-v4.5-preview", draft: true }]],
  "machgen Seedance-2.5-Flash": [
    [
      {
        model: "MiniMax-H3",
        video_config: { duration_secs: 1 },
        task_type: "R2V",
        src_video_urls: ["a"],
      },
      { inputDurationSeconds: 12.16 },
    ],
  ],
  "machgen Seedream-5.5": [
    [{ task_type: "T2I", image_config: { width: 3840, height: 1000 } }],
  ],
  "machgen Vidu-Q3-Turbo": [[{ video_config: { height: 540 } }]],
  "nunchux MiniMax-H3": [
    [
      { duration: 4, content: [{ type: "video_url", role: "reference_" }] },
      { inputDurationSeconds: 21 },
    ],
  ],
  "nunchux dola-seedream-5-5-261028": [
    [{ size: "1000x512" }],
    [{ size: "1515x2409" }],
  ],
  "nunchux klingai/image-generation/kling-image-4.0": [
    [{ settings: { result_type: "series", series_amount: false } }],
  ],
  "nunchux klingai/omni-video/kling-4.0": [
    [{ contents: [{ type: "base_video" }] }, { inputDurationSeconds: 15 }],
  ],
  "nunchux nunchux-minimax-h3-fast-ref2va": [
    [{ refs: [{ role: "reference_video" }] }, { inputDurationSeconds: 7.5 }],
  ],
  "nunchux wan3.0-video": [
    [
      { input: { media: [{ type: "reference_video" }] } },
      { inputDurationSeconds: 5 },
    ],
  ],
  "wavespeed alibaba/happywan-prime/reference-to-video": [
    [{ reference_videos: ["a"] }, { inputDurationSeconds: 26 }],
  ],
  "wavespeed alibaba/happywan/reference-to-video": [
    [{ reference_videos: [{}] }, { inputDurationSeconds: 11425 }],
  ],
  "wavespeed alibaba/wan-3.0-prime/reference-to-video": [
    [
      { duration: 29, reference_videos: [{}] },
      { inputDurationSeconds: 1000000 },
    ],
  ],
  "wavespeed alibaba/wan-3.0/reference-to-video": [
    [{ reference_videos: [{}] }, { inputDurationSeconds: 20.17 }],
  ],
  "wavespeed google/gemini-3.8-flash/text-to-speech": [
    [{ turns: [{ speaker_id: "6000*1536", text: "10s" }] }],
  ],
  "wavespeed heygen/video-1.0/reference-to-video": [
    [{ reference_videos: [2048] }, { inputDurationSeconds: 32.17 }],
  ],
  "wavespeed minimax/h3/reference-to-video": [
    [{ reference_videos: ["a"] }, { inputDurationSeconds: 7.5 }],
  ],
  "wavespeed pixverse/pixverse-v7/reference-to-video": [
    [{ videos: ["abc"] }, { inputDurationSeconds: 30 }],
  ],
};

const GEMINI_VIDEO = {
  model: "Gemini-Omni-1.2-Flash",
  task_type: "R2V",
  src_video_urls: ["a"],
  video_config: { duration_secs: 5, height: 720 },
};

const viduTurbo = (seconds) => ({
  model: "Vidu-Q3-Turbo",
  task_type: "T2V",
  video_config: { duration_secs: seconds, height: 540 },
});

const klingReference = (seconds) => ({
  model: "Kling-v4",
  task_type: "R2V",
  src_video_urls: ["a"],
  video_config: { duration_secs: seconds, height: 1080, audio: true },
});

const GPT_IMAGE = {
  task_type: "T2I",
  image_config: { width: 1024, height: 1024 },
};

const gptImage = (output, rest = {}) => ({
  ...GPT_IMAGE,
  image_output: { quality: "high", ...output },
  ...rest,
});

const machgenGptImage = [
  ...["low", "medium", "high", "xhigh", "max", "constructor"].map((quality) => [
    gptImage({ quality }),
  ]),
  [gptImage({}, { n: 3 })],
  [gptImage({ output_format: "gif" })],
  [gptImage({ output_format: "svg" }, { n: 2 })],
  [gptImage({ partial_images: 0 })],
  [gptImage({ partial_images: 2 })],
  [gptImage({}, { continuation_task_id: "a" })],
  [gptImage({}, { src_task_ids: [] })],
  [gptImage({}, { src_task_ids: ["a"] })],
  [gptImage({}, { src_image_urls: "a" })],
  [gptImage({}, { src_image_urls: ["a"] })],
  [gptImage({}, { task_type: "I2I" })],
  [gptImage({}, { task_type: "I2I", src_image_urls: ["a", "b"], n: 2 })],
  [gptImage({}, { task_type: "EDIT" })],
  [gptImage({}, { image_config: { width: 2048, height: 1152 } })],
  [gptImage({}, { image_config: { width: 3840, height: 2160 } })],
];

const seedream = (image_config, rest = {}) => [
  { task_type: "T2I", image_config, ...rest },
];

const QUALITIES = ["low", "medium", "high", "xhigh", "max", "auto"];
const SIZES = ["1024x1024", "1536x1024", "2048x1152", "3840x2160", "1000x1000"];

const openAiImage = [
  ...QUALITIES.map((quality) => [{ quality, size: "1024x1536" }]),
  ...SIZES.map((size) => [{ quality: "high", size, n: 3 }]),
  [{ quality: "high", size: "1024x1024", output_format: "gif" }],
  [{ quality: "low", size: "1024x1024", output_format: "webp", n: 0 }],
];

const speaker = (voice_id, text) => ({ voice_id, text });

const dialogue = (turns) => [{ task_type: "T2D", audio_config: { turns } }];

const fishSpeech = [
  [{ task_type: "T2S", prompt: "h\u00e9llo \u65e5\u672c \ud83d\ude80" }],
  [{ task_type: "T2S", prompt: "" }],
  dialogue([]),
  dialogue([
    speaker("a", "h\u00e9llo"),
    speaker("b", "x"),
    speaker("a", "\u65e5\u672c"),
  ]),
  dialogue([speaker("a", "x"), speaker("", "y")]),
  dialogue([speaker("a", "x"), speaker("b", "")]),
  dialogue([speaker("a", "x"), { voice_id: "b" }]),
  dialogue({ 0: speaker("a", "x") }),
];

const wanReference = (duration, inputDurationSeconds) => [
  {
    input: { media: [{ type: "reference_video" }] },
    parameters: { duration, resolution: "720P" },
  },
  { inputDurationSeconds },
];

const wanVideo = [
  wanReference(5, 4.5),
  wanReference(20, 10),
  wanReference(20, 15),
  wanReference(20, 16),
  wanReference(30, 1),
];

const draftComplete = [
  [{}, { aspectRatio: "16:9" }],
  [{}, { aspectRatio: "16:9", durationSeconds: 5 }],
  [
    { resolution: "4k" },
    { aspectRatio: "9:16", durationSeconds: 8, inputDurationSeconds: 6 },
  ],
  [
    { resolution: "1080p" },
    { aspectRatio: "1:1", durationSeconds: 31, inputDurationSeconds: 2 },
  ],
];

const PRESETS = [
  "square_hd",
  "square",
  "portrait_4_3",
  "portrait_16_9",
  "landscape_4_3",
  "landscape_16_9",
  "constructor",
];

const presets = (rest = {}) =>
  PRESETS.map((image_size) => [{ image_size, ...rest }]);

const list = (count, item) => Array(count).fill(item);

const size = (width, height) => ({ width, height });

/** One custom size on each side of the 1K, 2K and 4K tiers. */
const TIER_SIZES = [
  size(1024, 1024),
  size(1536, 1536),
  size(2048, 2048),
  size(2160, 2160),
  size(2880, 2880),
  size(4096, 4096),
];

const imageSizes = (rest = {}) =>
  TIER_SIZES.map((image_size) => [{ image_size, ...rest }]);

const wholeMegapixels = [
  [{ image_size: size(1024, 1024) }],
  [{ image_size: size(2048, 1024), num_images: 3 }],
];

const plan = (field, ...durations) => [
  {
    composition_plan: {
      [field]: durations.map((duration_ms) => ({ duration_ms })),
    },
  },
];

const compositionPlans = ["sections", "chunks"].flatMap((field) => [
  plan(field, 3000, 4500),
  plan(field, 61000, 0),
  plan(field, 3000, "4500"),
]);

const inputSizes = [
  { inputWidth: 1024, inputHeight: 1024 },
  { inputWidth: 2048, inputHeight: 2048 },
  { inputWidth: 1024 },
];

const longReferences = [30, 30.5, 31].map((inputDurationSeconds) => [
  { video_references: [{}], duration: 5, resolution: "720p" },
  { inputDurationSeconds },
]);

const referenceClips = [6, 14, 40].flatMap((inputDurationSeconds) =>
  [10, 15].map((duration) => [
    { reference_videos: ["a"], duration, resolution: "720p" },
    { inputDurationSeconds },
  ])
);

const firstFrame = (resolution, aspectRatio, hints = {}) => [
  { duration: 4, resolution, content: [{ type: "image_url" }] },
  { aspectRatio, ...hints },
];

const seedanceFrame = [
  firstFrame("480p", "281:374"),
  firstFrame("720p", "281:374"),
  firstFrame("480p", "9:16"),
  firstFrame("480p", "constructor"),
];

const scribe = [
  [{ keyterms: list(101, "a") }, { durationSeconds: 5 }],
  [{ keyterms: list(101, "a") }, { durationSeconds: 25 }],
  [{ keyterms: list(100, "a") }, { durationSeconds: 5 }],
  [{ keyterms: [] }, { durationSeconds: 5 }],
];

const series = (series_amount, rest = {}) => ({
  settings: { result_type: "series", series_amount, resolution: "4k", ...rest },
});

const READ = {
  "alibaba wan3.0-video": wanVideo,
  "alibaba wan3.0-video-prime": wanVideo,
  "elevenlabs scribe_v2": scribe,
  "elevenlabs scribe_v3": scribe,
  "fal bytedance/seedance-2.5/draft/complete": draftComplete,
  "fal bytedance/seedance-2.5/us/draft/complete": draftComplete,
  "fal bytedance/seedream/v5.5/edit": imageSizes({ image_urls: ["a"] }),
  "fal bytedance/seedream/v5.5/layerize": inputSizes.map((hints) => [
    { image_url: "a" },
    hints,
  ]),
  "fal bytedance/seedream/v5.5/text-to-image": [...presets(), ...imageSizes()],
  "fal fal-ai/elevenlabs/music": compositionPlans,
  "fal elevenlabs/music/v2": compositionPlans,
  "fal fal-ai/hunyuan-image/v3/instruct/edit": wholeMegapixels,
  "fal fal-ai/qwen-image-edit": wholeMegapixels,
  "fal krea/v3/edit": presets({ image_urls: ["a"] }),
  "fal krea/v3/text-to-image": presets(),
  "fal kling/v4/image-to-image": [10, 11].flatMap((count) => [
    [{ image_urls: list(count, "a") }],
    [{ image_urls: list(count - 7, "a"), elements: list(7, {}) }],
    [{ image_urls: ["a"], elements: list(count - 2, {}) }],
  ]),
  "fal pixverse/v7/reference-to-video": longReferences,
  "kie minimax-h3/text-to-image": TIER_SIZES.map((input) => [{ input }]),
  "machgen Eleven-v4": fishSpeech,
  "machgen Fish-Drama-3": fishSpeech,
  "machgen Fish-S3-Pro": fishSpeech,
  "machgen GPT-Image-2.6-Flare": machgenGptImage,
  "machgen GPT-Image-2.6-Sunburst": machgenGptImage,
  "machgen Gemini-Omni-1.2-Flash": [
    [GEMINI_VIDEO, { inputDurationSeconds: 3 }],
    ...["4K", " 720p ", "1081p", ""].map((inputResolution) => [
      { ...GEMINI_VIDEO, reference_video_operation: "extend" },
      { inputDurationSeconds: 12, inputResolution },
    ]),
    ...[size(1280, 720), size(4000, 3000)].map(({ width, height }) => [
      { ...GEMINI_VIDEO, reference_video_operation: "extend" },
      { inputDurationSeconds: 4, inputWidth: width, inputHeight: height },
    ]),
    ...[{ durationSeconds: 4 }, { inputDurationSeconds: 6 }].map((hints) => [
      { ...GEMINI_VIDEO, reference_video_operation: "edit" },
      hints,
    ]),
  ],
  "machgen Kling-v4": [
    [klingReference(5), { inputDurationSeconds: 4.2 }],
    [klingReference(5), { inputDurationSeconds: 9.5 }],
    [klingReference(-1), { inputDurationSeconds: 3, durationSeconds: 7 }],
  ],
  "machgen Seedream-5.5": [
    ...[3, 0, "2"].map((max_images) =>
      seedream({ height: 1024 }, { image_output: { layers: { max_images } } })
    ),
    seedream({ height: 1024 }),
    seedream({ height: 1000 }),
    seedream({ height: 2048, width: 0 }),
    seedream(
      { height: 2048 },
      { task_type: "I2I", src_image_urls: ["a", "b"] }
    ),
  ],
  "machgen Vidu-Q3-Turbo": [3, 5, 8, 10, 16, 17, 99].map((seconds) => [
    viduTurbo(seconds),
  ]),
  "nunchux dreamina-seedance-2-0-260128": seedanceFrame,
  "nunchux dreamina-seedance-2-5-260628": seedanceFrame,
  "nunchux dreamina-seedance-2-5-flash-261115": seedanceFrame,
  "nunchux klingai/image-generation/kling-image-4.0": [
    [series("auto"), { outputImages: 5 }],
    [series("auto"), { outputImages: 11 }],
    [series("auto")],
    [series(4)],
    [series(4, { n: 2 })],
    ...[10, 11].map((count) => [
      { contents: list(count, { type: "refer_image" }) },
    ]),
  ],
  "nunchux wan3.0-video": wanVideo,
  "nunchux wan3.0-video-prime": wanVideo,
  "openai gpt-image-2": openAiImage,
  "openai gpt-image-2.5-flare": openAiImage,
  "openai gpt-image-2.5-sunburst": openAiImage,
  "openai gpt-image-2.6-flare": openAiImage,
  "openai gpt-image-2.6-sunburst": openAiImage,
  "wavespeed alibaba/wan-3.0-prime/reference-to-video": referenceClips,
  "wavespeed google/gemini-3.8-flash/text-to-speech": [
    [{ text: "hello", style_instructions: "x".repeat(2000) }],
    [{ text: "hello", style_instructions: "x".repeat(2001) }],
    [{ text: "\ud83d\ude80".repeat(1200) }],
  ],
};

const asCase = ([payload, hints]) => (hints ? { payload, hints } : { payload });

const casesOf = (table, id) =>
  Object.hasOwn(table, id) ? table[id].map(asCase) : [];

/** The rows with extra payloads, each as "provider key". */
export const CORNER_ROWS = [
  ...new Set([...Object.keys(FOUND), ...Object.keys(READ)]),
];

/** The extra payloads of one row, in the form `rowPayloads` returns. */
export function cornerPayloads(provider, key) {
  const id = `${provider} ${key}`;
  return [...casesOf(FOUND, id), ...casesOf(READ, id)];
}

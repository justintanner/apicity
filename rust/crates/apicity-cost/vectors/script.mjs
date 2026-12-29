// Vectors for the script evaluator (src/script): the pricing modules' own
// functions, called one at a time.
//
//   row       every function of a per-unit row (`units`, each `pick`, `warn`,
//             `extra`) over the cases `rowPayloads` finds for that row
//   function  every function a pricing module exports, over the ordinary and
//             the awkward values of its arguments
//   text      the rows that read a text through regular expressions, over
//             texts put together from the pieces those expressions tell apart
//
// The Rust side replays them in tests/script_vectors.rs.
import { encode, load, randomSource, vector, writeVectors } from "./lib.mjs";
import { PRICED_PROVIDERS, perUnitKeys, rowPayloads } from "./payloads.mjs";

const { PRICING } = await load("pricing/index");

// ---------------------------------------------------------------------------
// Rows.

/** What one function of a row did: its result, or the text it threw. */
function attempt(run) {
  try {
    return encode(run());
  } catch (error) {
    return { $throws: error.message };
  }
}

function callRow(row, payload, hints) {
  return {
    units: attempt(() => row.units(payload, hints)),
    picks: row.select.map((selector) =>
      attempt(() => selector.pick(payload, hints))
    ),
    warn: attempt(() => row.warn?.(payload, hints)),
    extra: attempt(() => row.extra?.(payload, hints)),
  };
}

function rowVector(id, provider, key, { payload, hints }) {
  const row = PRICING[provider][key];
  return vector(id, "row", { provider, key, payload, hints }, () =>
    callRow(row, payload, hints)
  );
}

function rowVectors() {
  return PRICED_PROVIDERS.flatMap((provider) =>
    perUnitKeys(provider).flatMap((key) =>
      rowPayloads(provider, key).map((state, index) =>
        rowVector(`row|${provider}|${key}|${index}`, provider, key, state)
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Texts.

// What the text rules tell apart: link pieces, case folding outside ASCII,
// word boundaries, scripts, markup, and characters outside the basic plane.
const TEXT_PIECES = [
  "https://",
  "HTTP://",
  "http:/",
  "www.",
  "WWW.",
  "ww.",
  "x.com",
  "example",
  ".",
  "..",
  "co",
  "c",
  ".io",
  ".xn--p1ai",
  "xn--",
  "-",
  "_",
  "@",
  ":",
  ":443",
  "/",
  "/a?b=c#d",
  "?q",
  "#",
  " ",
  "\n",
  "\r\n",
  "\t",
  "\u00a0",
  "\u3000",
  "\u2028",
  "7",
  "1.2.3",
  "3.14",
  "e.g",
  "\u017f",
  "\u212a",
  "\u00e9",
  "e\u0301",
  "\u00df",
  "\u0130",
  "\u0131",
  "\u4f60",
  "\u4f60\u597d",
  "\u3007",
  "\u3005",
  "\u304b",
  "\ud55c",
  "\u0e2a\u0e27",
  "\u0e31",
  "\u0660",
  "\u00b2",
  "\u2167",
  "\ud83e\udd8e",
  "\ud835\udc00",
  "\ud842\udfb7",
  "<",
  ">",
  "<break time='1s'/>",
  "~",
  "\u007f",
  "a",
  "Z",
  "word",
];

function randomText(random) {
  const length = 1 + Math.floor(random() * 7);
  const pieces = Array.from(
    { length },
    () => TEXT_PIECES[Math.floor(random() * TEXT_PIECES.length)]
  );
  return pieces.join("");
}

/** Texts whose length matters, at each side of a segment boundary. */
function longTexts() {
  const lengths = [1, 69, 70, 71, 140, 141, 159, 160, 161, 320, 321, 4096];
  return lengths.flatMap((length) => [
    "a".repeat(length),
    "\u00e9".repeat(length),
    "\ud83e\udd8e".repeat(length),
  ]);
}

function texts() {
  const random = randomSource(20261228);
  const mixed = Array.from({ length: 1500 }, () => randomText(random));
  return [...new Set(["", ...TEXT_PIECES, ...longTexts(), ...mixed])];
}

// A text long enough that a matcher which takes one stack frame a character
// would not survive it.
const VERY_LONG = [
  "a".repeat(200000),
  `${"a.".repeat(60000)}b`,
  `https://${"x".repeat(200000)}`,
  "-".repeat(120000),
];

const PHONES = [
  "+15550100123",
  "+1555010012",
  "+155501001234",
  "15550100123",
  "+15550100123\n",
  "+1555010012\u0663",
  "+6620000000",
  "",
  5,
  null,
];

function messagePayload(text, index) {
  return { content: text, to: [PHONES[index % PHONES.length]] };
}

/** Each row that reads a text: its place, and the payload carrying a text. */
const TEXT_ROWS = [
  { provider: "x", key: "post", payload: (text) => ({ text }) },
  { provider: "quo", key: "messages", payload: messagePayload },
];

/** The rows billed by the characters of `input.text`, markup left out. */
function speechRows() {
  return perUnitKeys("alibaba")
    .filter((key) => PRICING.alibaba[key].unit.includes("char"))
    .flatMap((key) => [
      { provider: "alibaba", key, payload: (text) => ({ input: { text } }) },
      {
        provider: "alibaba",
        key,
        payload: (text) => ({ input: { text, enable_ssml: true } }),
      },
    ]);
}

function textVectors() {
  const all = [...texts(), ...VERY_LONG];
  return [...TEXT_ROWS, ...speechRows()].flatMap((rule, place) =>
    all.map((text, index) =>
      rowVector(
        `text|${rule.provider}|${rule.key}|${place}|${index}`,
        rule.provider,
        rule.key,
        { payload: rule.payload(text, index), hints: undefined }
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Exported functions.

const VALUES = [
  undefined,
  null,
  true,
  false,
  0,
  -0,
  1,
  0.1,
  1.5,
  -1,
  5e-324,
  2 ** 53,
  1e21,
  1.7976931348623157e308,
  NaN,
  Infinity,
  -Infinity,
  "",
  " ",
  "0",
  "5",
  "5s",
  "5.5s",
  "5.",
  ".5",
  " 5",
  "-5",
  "+5",
  "1e3",
  "0x10",
  "12.345.6",
  "0.1",
  "00012",
  "123456789012345678901234567890",
  "9".repeat(400),
  "\u0665",
  "auto",
  "toString",
  [],
  [1],
  ["5"],
  {},
  { a: 1 },
];

/** `values` once for every key, as an object with that key alone. */
function objectsWith(keys, values) {
  return keys.flatMap((key) => values.map((value) => ({ [key]: value })));
}

function pairs(left, right) {
  return left.flatMap((a) => right.map((b) => [a, b]));
}

const SIDES = [
  0,
  -16,
  1,
  15,
  16,
  512,
  640,
  720,
  768,
  800,
  816,
  1000,
  1024,
  1088,
  1280,
  1360,
  1536,
  1920,
  2048,
  2160,
  2304,
  2880,
  3072,
  3824,
  3840,
  3856,
  1024.5,
  NaN,
  Infinity,
  "1024",
  null,
  undefined,
];

const PATCHES = [0, 1, 16, 17, 21, 48, 96, 100, 0.5];

function sizeCases() {
  return pairs(SIDES, SIDES);
}

function tokenCases() {
  const sides = SIDES.filter((side) => typeof side === "number" && side > 0);
  return PATCHES.flatMap((patches) =>
    pairs(sides, sides).map(([width, height]) => [patches, width, height])
  );
}

const SECONDS = [undefined, 0, 1, 4.5, 5, 9.6, 15, 1 / 3, 1e9, NaN];

const NO_SIZES = [undefined, null, 5, "ab", [], [1280], {}, [null, "720"]];

/** Every published size, and values that are no size, over clip lengths. */
function seedanceCases(tables) {
  const sizes = tables.flatMap((table) =>
    Object.values(table).flatMap((ratios) => Object.values(ratios))
  );
  const whole = [...sizes, ...NO_SIZES].flatMap((size) =>
    pairs(SECONDS, [undefined, 0, 2.5]).map((seconds) => [size, ...seconds])
  );
  const divided = [1, 1000, 1024, 0].map((divisor) => [
    sizes[0],
    5,
    3,
    divisor,
  ]);
  return [...whole, ...divided];
}

const MODEL_COUNTS = [
  0,
  -1,
  1,
  1.5,
  3999999999,
  4e9,
  4e9 + 1,
  16e9,
  16e9 + 1,
  56e9,
  56e9 + 1,
  56.1e9,
  176e9,
  176e9 + 1,
  2 ** 53,
  NaN,
  Infinity,
];

const TIERS = [
  undefined,
  "default",
  "auto",
  "priority",
  "batch",
  "flex",
  "",
  null,
  5,
];

function fireworksRequests() {
  const payloads = [
    ...objectsWith(["service_tier"], TIERS),
    ...objectsWith(["region"], ["us", "", null, false]),
    ...objectsWith(["batch"], [true, false, "true", 1]),
  ];
  const hints = [
    undefined,
    ...objectsWith(["serviceTier"], TIERS),
    ...objectsWith(["regionalProcessing"], [true, false, "us", null]),
  ];
  return pairs(payloads, hints);
}

function fireworksCases(fireworks) {
  // "__proto__" finds an object every table inherits. The other inherited
  // names find functions, which no vector can carry as a result.
  const models = [...Object.keys(fireworks), "nope", "", "a-us", "__proto__"];
  const requests = fireworksRequests();
  // Every model with the first requests, and two models with all of them.
  const brief = models.flatMap((model) =>
    [requests[0], requests[3], requests[4], requests[25]].map((request) => [
      model,
      ...request,
    ])
  );
  const full = [models[0], models.find((model) => model.endsWith("-us"))];
  return [
    ...brief,
    ...full.flatMap((model) => requests.map((request) => [model, ...request])),
  ];
}

function floorCases(endpoints) {
  const resolutions = ["480P", "480p", "768P", "1080P", "2K", "toString", 5];
  const lengths = [undefined, 0, -1, 1, 4.9, 5, 15, 15.1, 31, "5", NaN];
  const images = [undefined, [], ["https://a/b.png"], "https://a/b.png"];
  return endpoints.flatMap((endpoint) =>
    resolutions.flatMap((resolution) =>
      lengths.flatMap((length, index) => [
        [endpoint, { resolution, duration: length }, undefined],
        [
          endpoint,
          { resolution, reference_image_urls: images[index % images.length] },
          { durationSeconds: length },
        ],
      ])
    )
  );
}

function once(values) {
  return values.map((value) => [value]);
}

/** Every exported function with the arguments to call it with. */
async function functionCalls() {
  const alibaba = await load("pricing/alibaba");
  const fal = await load("pricing/fal");
  const fireworks = await load("pricing/fireworks");
  const seedance = await load("seedance");
  const dynamic = fal.FAL_DYNAMIC_PRICING_ENDPOINTS;
  const hints = [
    undefined,
    {},
    ...objectsWith(["durationSeconds", "inputDurationSeconds"], VALUES),
  ];
  const sizes = [
    seedance.SEEDANCE_2P0_SIZES,
    seedance.SEEDANCE_2P5_SIZES,
    seedance.SEEDANCE_2P6_SIZES,
  ];
  const ids = ["", "nope", "__proto__"];
  return [
    ["pricing/helpers", "asString", once(VALUES)],
    ["pricing/helpers", "asNumber", once(VALUES)],
    ["pricing/helpers", "asObject", once(VALUES)],
    ["pricing/helpers", "coerceSeconds", once(VALUES)],
    ["pricing/helpers", "hintSeconds", once(hints)],
    ["pricing/helpers", "hintInputSeconds", once(hints)],
    ["pricing/helpers", "gptImageDimensions", sizeCases()],
    ["pricing/helpers", "gptImageOutputTokens", tokenCases()],
    ["seedance", "seedanceTokens", seedanceCases(sizes)],
    [
      "pricing/fireworks",
      "fireworksSizeRate",
      pairs(MODEL_COUNTS, [true, false]),
    ],
    [
      "pricing/fireworks",
      "fireworksPricingProblem",
      fireworksCases(fireworks.fireworks),
    ],
    [
      "pricing/fireworks",
      "fireworksEntry",
      fireworksCases(fireworks.fireworks),
    ],
    [
      "pricing/alibaba",
      "alibabaMediaScope",
      once([...Object.keys(alibaba.alibaba), ...ids]),
    ],
    ["pricing/fal", "falDynamicBilledUnit", once([...dynamic, ...ids])],
    ["pricing/fal", "falH3MaxSecondsFloor", floorCases([...dynamic, ...ids])],
  ];
}

async function functionVectors() {
  const lines = [];
  for (const [module, name, calls] of await functionCalls()) {
    const run = (await load(module))[name];
    calls.forEach((args, index) => {
      // Each argument is encoded alone: an absent one stays `undefined`,
      // where an absent list item would be written as null.
      const input = { module, name, args: args.map(encode) };
      lines.push(
        vector(`function|${name}|${index}`, "function", input, () =>
          run(...args)
        )
      );
    });
  }
  return lines;
}

export async function generate() {
  writeVectors("script-rows", rowVectors());
  writeVectors("script-texts", textVectors());
  writeVectors("script-functions", await functionVectors());
}

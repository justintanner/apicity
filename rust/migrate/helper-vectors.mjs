// Record what the small functions of the packages give (lib/helpers.mjs), for
// the core and the bindings to be compared with.
//
//   node rust/migrate/helper-vectors.mjs
//
// rust/spec/helper-vectors.jsonl, one line a call:
//
//   {provider, module, name, args, outcome: {ok, value} | {ok, error}}
import { loadModule, PROVIDERS } from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";

import { describeError, describeValue } from "./lib/capture.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");

const TEXTS = ["abc", "", " ", "a/b c?&=é+%'*~", "line\nbreak"];
const ODD = [null, true, 0, 1.5, "text", [], ["a", null, 2], {}, { a: 1 }];

const ERROR_BODIES = [
  { error: { message: "m" } },
  { error: { message: 5 } },
  { error: { code: "c", message: "m" } },
  { error: { code: 5, message: "m" } },
  { error: {} },
  { error: "e" },
  { error: null },
  { detail: "d" },
  { detail: [{ msg: "d" }] },
  { detail: { message: "m" } },
  { detail: { code: "c", message: "m" } },
  { detail: null, error: { message: "m" } },
  { code: 500, message: "m" },
  { code: 200, message: "m" },
  { code: "500", message: "m" },
  { success: false, error: "e" },
  { success: true, error: "e" },
  { success: false },
  { message: "m" },
];

const XAI_VIDEOS = [
  { model: "grok-imagine-video-1.5", prompt: "p" },
  { model: "grok-imagine-video", prompt: "p", duration: 20 },
  { model: "grok-imagine-video-1.5", image: { url: "u" } },
  {
    model: "grok-imagine-video-1.5",
    image: { url: "u" },
    reference_images: [{ url: "a" }, { url: "b" }],
  },
  {
    model: "grok-imagine-video-1.5",
    prompt: "p",
    duration: 30,
    reference_images: Array.from({ length: 12 }, () => ({ url: "a" })),
  },
  {
    model: "grok-imagine-video",
    prompt: "p",
    duration: 15,
    reference_images: Array.from({ length: 9 }, () => ({ url: "a" })),
    reference_audios: [{ url: "x" }, { url: "y" }, { url: "z" }, { url: "w" }],
  },
  { model: "grok-imagine-video-1.5", last_frame: { url: "l" } },
  {
    model: "grok-imagine-video-1.5",
    image: { url: "u" },
    last_frame: { url: "l" },
    video: { url: "v" },
  },
  {
    model: "grok-imagine-video-1.5",
    duration: 3,
    keyframes: [
      { url: "a", time: 0 },
      { url: "b", time: 1.1 },
      { url: "c", time: 9 },
      { url: "d", time: -1 },
    ],
  },
  { model: "another-model", prompt: "p", keyframes: [{ url: "a" }] },
  { prompt: "p", reference_images: [] },
];

const XAI_MODELS = [
  "grok-imagine-video",
  "grok-imagine-video-1.5",
  "grok-imagine-video-1.5-preview",
  "grok-imagine-video-1.5-lite",
  "grok-imagine-video-1.5-2026-10-01",
  "grok-imagine-video-2",
];

const xaiGroups = () => [
  { reference: true, imageToVideo: true },
  {
    reference: false,
    imageToVideo: true,
    lastFrame: true,
    keyframes: true,
    videoEdit: true,
  },
  {
    reference: true,
    imageToVideo: false,
    lastFrame: false,
    keyframes: false,
    videoEdit: true,
  },
];

const HOOK = { secret: "whsec", taskId: "task-1", timestamp: 1700000000 };

/** Calls that fit, by the function's name: a list of argument lists. */
const FITTING = {
  buildOpenLigaDBPath: () => [
    [],
    ["getmatchdata", "bl1", 2024, true],
    ["a b/c", "é?", "~*'()"],
    ["", null, ["x", "y"], { a: 1 }],
  ],
  buildOpenLigaDBQuery: () => queries(),
  buildQueryString: () => queries(),
  buildXaiVideoModeExclusivityMessage: () => xaiGroups().map((one) => [one]),
  collectXaiVideoReferenceIssues: () => XAI_VIDEOS.map((one) => [one]),
  computeXaiVideoModeGroups: () => XAI_VIDEOS.map((one) => [one]),
  extractKieWebhookTaskId: () =>
    [
      { taskId: "a", data: { taskId: "b", task_id: "c" } },
      { taskId: "", data: { taskId: "b", task_id: "c" } },
      { taskId: 5, data: { taskId: "", task_id: "c" } },
      { data: { task_id: 5 } },
      { data: "text" },
      { data: null },
    ].map((one) => [one]),
  firstContent: () =>
    [
      { choices: [{ message: { content: "c" } }, { message: {} }] },
      { choices: [{ message: { content: null } }] },
      { choices: [{ message: { content: "" } }] },
      { choices: [{}] },
      { choices: [] },
    ].map((one) => [one]),
  googleLiveModelName: () => [
    ["gemini-live"],
    ["gemini-live", { project: "p", location: "us-central1" }],
    ["gemini-live", { project: "p", location: "global" }],
    ["gemini-live", { project: "p/q", location: "global" }],
    ["gemini-live", { project: " ", location: "global" }],
    ["gemini-live", { project: "p", location: "US Central" }],
    ["publishers/google/models/x"],
  ],
  isXaiGrokImagineVideo15LiteModel: () => XAI_MODELS.map((one) => [one]),
  isXaiGrokImagineVideo15Model: () => XAI_MODELS.map((one) => [one]),
  isXaiGrokImagineVideoLegacyModel: () => XAI_MODELS.map((one) => [one]),
  signKieWebhook: () => [
    ["task-1", 1700000000, "whsec"],
    ["task-1", "1700000000", "whsec"],
    ["é.ü", 1.5, "sécret"],
    ["", "", ""],
  ],
  verifyKieWebhookRequest: ({ signKieWebhook }) => {
    const { secret, taskId, timestamp } = HOOK;
    const signature = signKieWebhook(taskId, timestamp, secret);
    const headers = {
      "X-Webhook-Timestamp": String(timestamp),
      "x-webhook-signature": signature,
    };
    const listed = {
      "x-webhook-timestamp": [timestamp, 5],
      "X-WEBHOOK-SIGNATURE": [signature, "b"],
    };
    const body = { data: { task_id: taskId } };
    return [
      { secret, headers, body },
      { secret, headers: listed, body: { taskId } },
      { secret: "another", headers, body },
      { secret: "", headers, body },
      { headers, body },
      { secret, headers, body: { taskId: "task-2" } },
      { secret, headers, body: null },
      { secret, headers: {}, body },
      { secret, headers: { ...headers, "x-webhook-signature": "" }, body },
    ].map((one) => [one]);
  },
  verifyKieWebhookSignature: ({ signKieWebhook }) => {
    const { secret, taskId, timestamp } = HOOK;
    const signature = signKieWebhook(taskId, timestamp, secret);
    const fits = { ...HOOK, signature };
    return [
      fits,
      { ...fits, timestamp: String(timestamp) },
      { ...fits, timestamp: timestamp + 1 },
      { ...fits, timestamp: undefined },
      { ...fits, signature: `${signature} ` },
      { ...fits, signature: signature.toLowerCase() },
      { ...fits, signature: "" },
      { ...fits, signature: 5 },
      { ...fits, secret: "" },
      { ...fits, secret: null },
      { ...fits, taskId: "" },
      {},
    ].map((one) => [one]);
  },
};

function queries() {
  return [
    { a: 1, b: "x y&z=é", c: true },
    { list: ["a b", 2, null, false], none: null, empty: "" },
    { b: 1, 2: "two", 1: "one" },
    { "odd name[]": "*~'()!", nested: { a: 1 }, pairs: [[1, 2], { a: 1 }] },
    { list: [] },
  ].map((one) => [one]);
}

/** Values for one parameter: fitting ones, then odd ones. */
function valuesFor({ type }) {
  const literals = [...type.matchAll(/"([^"]*)"/g)].map(([, text]) => text);
  if (literals.length > 0) return [...literals, ...ODD];
  return [...(type.includes("string") ? TEXTS : []), ...ODD];
}

/** Argument lists that differ from a plain one in one place at a time. */
function* varied(parameters) {
  const values = parameters.map(valuesFor);
  const plain = values.map(([first]) => first);
  yield [];
  for (const [index, own] of values.entries()) {
    yield plain.slice(0, index);
    for (const value of own) {
      yield plain.map((usual, at) => (at === index ? value : usual));
    }
  }
}

function callsOf(helper, exported) {
  const { name, parameters } = helper;
  const isGuard = /^is\w+ErrorBody$/.test(name);
  const fitting = isGuard
    ? ERROR_BODIES.map((one) => [one])
    : (FITTING[name]?.(exported) ?? []);
  const calls = [...fitting, ...varied(parameters)];
  return [...new Map(calls.map((args) => [JSON.stringify(args), args]))];
}

async function outcomeOf(fn, args) {
  try {
    return { ok: true, value: await describeValue(fn(...args)) };
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

const lines = [];
for (const [provider, spec] of Object.entries(PROVIDERS)) {
  const file = path.join(SPEC, "providers", `${provider}.json`);
  const { helpers = [] } = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const helper of helpers) {
    const { name, module } = helper;
    const exported = await loadModule(spec, module);
    for (const [, args] of callsOf(helper, exported)) {
      const outcome = await outcomeOf(exported[name], args);
      lines.push(JSON.stringify({ provider, module, name, args, outcome }));
    }
  }
}
fs.writeFileSync(
  path.join(SPEC, "helper-vectors.jsonl"),
  `${lines.join("\n")}\n`
);
console.error(`${lines.length} calls`);
process.exit(0);

// Media in what is sent: inline in JSON, as a form, or as the input of a call.
import { chooser, collection } from "./lib.mjs";
import { textMaker } from "./texts.mjs";

/** Repeatable bytes as base64, in one of the ways it is written. */
function base64Maker({ below, pick }) {
  const bytesOf = (count) =>
    Buffer.from(Array.from({ length: count }, () => below(256)));
  const wrapped = (text, width, end) =>
    text.match(new RegExp(`.{1,${width}}`, "g")).join(end);
  const sizes = [10, 500, 767, 768, 769, 800, 1200];
  return () => {
    const text = bytesOf(pick(sizes)).toString("base64");
    return pick([
      () => text,
      () => text,
      () => text.replace(/=+$/, ""),
      () => text.replace(/\+/g, "-").replace(/\//g, "_"),
      () => wrapped(text, 76, "\r\n"),
      () => wrapped(text, 64, "\n"),
      () => `${wrapped(text, 64, "\n")}\n`,
      () => wrapped(text, 20, "\n"),
      () => ` ${text} `,
      () => `${text}!`,
      () => `${text}AAAAA`.slice(0, 1025),
    ])();
  };
}

function mediaMaker(choose) {
  const { below, chance, pick } = choose;
  const base64 = base64Maker(choose);
  const heads = [
    "data:image/png;base64,",
    "data:image/png;name=a.png;base64,",
    "DATA:audio/mpeg;BASE64,",
    "data:;base64,",
    "data:text/plain,",
    "data:text/plain;charset=utf-8,",
    "data:,",
    "data:note, ",
    "data: a/b, ",
    "data:image/svg+xml; base64 ,",
    "  data:image/png;base64,",
    "data:;;;;;;base64,",
    "data:a,b;base64,",
  ];
  const prose = () => "the lizard waits for the bus. ".repeat(below(50));
  return () =>
    pick([
      base64,
      () => `${pick(heads)}${chance(0.7) ? base64() : prose()}`,
      prose,
      () => "word\n".repeat(below(400)),
    ])();
}

/** JSON with media somewhere in it. */
function document(choose, media, words, depth = 3) {
  const { many, pick } = choose;
  if (depth === 0) return pick([media, words.word])();
  const deeper = () => document(choose, media, words, depth - 1);
  return pick([
    media,
    () => many(3, deeper),
    () => ({ model: "m-1", image: deeper(), prompt: words.word() }),
    () => ({ [words.name()]: deeper(), n: choose.below(9), 3: deeper() }),
    () => pick([1.5, null, true]),
  ])();
}

const JSON_TYPES = [
  "application/json",
  "Application/JSON; charset=utf-8",
  "application/ld+json",
  "text/plain",
  undefined,
];

async function requestMedia(choose) {
  const media = mediaMaker(choose);
  const words = textMaker(choose);
  const vectors = collection("media-requests");
  for (let at = 0; at < 500; at += 1) {
    const body = document(choose, media, words);
    const text = choose.pick([
      () => JSON.stringify(body),
      () => `${JSON.stringify(body)}\n`,
      () => JSON.stringify(body, null, 2),
      () => JSON.stringify(body).slice(0, -1),
    ])();
    const recording = {
      request: {
        bodySize: 1,
        postData: { mimeType: choose.pick(JSON_TYPES), text },
      },
    };
    await vectors.add("summarizeJsonRequestBodyMedia", { recording });
  }
  for (const recording of [{}, { request: {} }]) {
    await vectors.add("summarizeJsonRequestBodyMedia", { recording });
  }
  vectors.write();
}

async function callInputs(choose) {
  const media = mediaMaker(choose);
  const words = textMaker(choose);
  const vectors = collection("media-inputs");
  const buffer = () => ({ type: "Buffer", data: choose.many(5, () => 7) });
  for (let at = 0; at < 500; at += 1) {
    const input = document(choose, media, words);
    const nested = choose.chance(0.1) ? { input, file: buffer() } : input;
    await vectors.add("summarizeInputMedia", { input: nested });
  }
  vectors.write();
}

const TEXT_TYPES = [
  "text/plain",
  "text/xml; charset=utf-8",
  "application/xml",
  "application/rss+xml",
  "application/json",
  "application/octet-stream",
  undefined,
];

async function sentText(choose) {
  const words = textMaker(choose);
  const vectors = collection("media-text");
  const type = () => choose.pick(TEXT_TYPES);
  const headers = () => [
    { name: "accept", value: "*/*" },
    ...choose.many(1, () => ({ name: "Content-Type", value: type() })),
  ];
  const request = () => ({
    bodySize: 0,
    ...(choose.chance(0.8) ? { headers: headers() } : {}),
    ...(choose.chance(0.3) ? { postData: { mimeType: type() } } : {}),
    ...(choose.chance(0.1) ? { postData: { text: "" } } : {}),
  });
  for (let at = 0; at < 200; at += 1) {
    const text = choose.pick(["", words.word(), "<a>gr\u00fc\u00df</a>"]);
    await vectors.add("persistSafeTextRequestBody", {
      recording: choose.chance(0.95) ? { request: request() } : {},
      text,
    });
  }
  vectors.write();
}

async function forms(choose) {
  const words = textMaker(choose);
  const vectors = collection("media-forms");
  const names = ["file", "prompt", "tags[]", "7", "gr\u00f6\u00dfe"];
  const field = () => ({
    name: choose.pick(names),
    ...(choose.chance(0.6)
      ? { text: words.word() }
      : {
          filename: choose.pick(["a.png", "sch\u00f6n.mp4", "blob"]),
          type: choose.pick(["image/png", ""]),
          size: choose.below(5000),
        }),
  });
  for (let at = 0; at < 200; at += 1) {
    await vectors.add("summarizeMultipartFormData", {
      fields: choose.many(6, field),
    });
  }
  vectors.write();
}

export async function generate() {
  await requestMedia(chooser(11));
  await callInputs(chooser(12));
  await sentText(chooser(13));
  await forms(chooser(14));
}

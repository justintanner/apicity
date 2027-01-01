// Which endpoint a request called, and an entry as an exchange a cost is
// read from.
import fs from "node:fs";
import path from "node:path";

import { chooser, collection, REPO } from "./lib.mjs";
import { textMaker } from "./texts.mjs";

/** The rows of the catalog the package is used with. */
function catalog() {
  const file = path.join(REPO, "scripts/endpoint-docs.tsv");
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => line.split("\t"))
    .map(([provider, dotPath, method, fullUrl]) => ({
      provider,
      dotPath,
      method,
      fullUrl,
    }))
    .filter(({ fullUrl }) => /^(https?|wss):/.test(fullUrl ?? ""));
}

/** A URL a row could have been called with, or almost. */
function calledUrl({ below, chance, pick }, { fullUrl }) {
  const filled = fullUrl.replace(/\{([^}]+)\}/g, () =>
    pick(["42", "a-b", "fal-ai/flux/dev", "", "x%2Fy"])
  );
  const parts = filled.split("/");
  const changed = pick([
    () => filled,
    () => filled,
    () => filled,
    () => parts.filter((_, at) => at !== 3).join("/"),
    () => parts.slice(0, -1).join("/"),
    () => [...parts, "more"].join("/"),
    () => filled.replace("/v1/", `/v${below(4)}/`),
    () => filled.replace(/^https?:\/\/[^/]+/, "https://proxy.test"),
    () => filled.replace(/^https?:\/\/[^/]+/, ""),
  ])();
  return `${changed}${chance(0.3) ? "?a=1&b=/c" : ""}${chance(0.1) ? "#d" : ""}`;
}

async function matches(choose) {
  const { below, chance, pick } = choose;
  const rows = catalog();
  const vectors = collection("matching-rows");
  const fal = rows.filter(({ fullUrl }) => fullUrl.includes("{endpoint_id}"));
  const nearby = (row) => {
    const at = rows.indexOf(row);
    return rows.slice(Math.max(0, at - 4), at + below(5) + 1);
  };
  for (let at = 0; at < 1500; at += 1) {
    const row = chance(0.1) ? pick(fal) : pick(rows);
    const url = calledUrl(choose, row);
    const method = chance(0.9) ? row.method : pick(["get", "POST"]);
    const entry = { request: { url, method } };
    await vectors.add("matchHarEntryStrict", { entry, row });
    await vectors.add("matchHarEntryLenient", { entry, row });
    await vectors.add("matchHarEntrySpanning", { entry, row });
    await vectors.add("findMatchingRow", {
      entry,
      rows: nearby(row),
      provider: chance(0.7) ? row.provider : undefined,
    });
  }
  for (const entry of [{}, { request: {} }, { request: { url: "/a" } }]) {
    await vectors.add("matchHarEntryStrict", { entry, row: rows[0] });
    await vectors.add("findMatchingRow", { entry, rows: rows.slice(0, 2) });
  }
  for (const { fullUrl } of rows.filter((_, at) => at % 9 === 0)) {
    const [name] = fullUrl.match(/(?<=\{)[^}]+/) ?? ["none"];
    const spanning = chance(0.5) ? [name] : undefined;
    await vectors.add("compileTsvUrlPattern", { fullUrl, spanning });
  }
  vectors.write();
}

const PROVIDER_URLS = [
  "https://api.openai.com/v1/responses",
  "https://queue.fal.run/fal-ai/flux",
  "https://generativelanguage.googleapis.com/v1beta/models",
  "https://aiplatform.googleapis.com/v1/x",
  "https://api.kie.ai/api/v1/jobs/createTask",
  "https://sub.api.x.ai/v1/chat",
  "https://notapi.x.ai.test/v1",
  "https://example.test/",
  "no url",
];

async function exchanges(choose) {
  const texts = textMaker(choose);
  const { chance, many, pick } = choose;
  const vectors = collection("matching-exchanges");
  const placeholder = '{"_apicity_placeholder":{"sha256":"00","bytes":3}}';
  const text = () =>
    pick([
      texts.document,
      texts.body,
      texts.stream,
      () => `  ${texts.stream()}`,
      () => placeholder,
      () => "",
      () => "plain",
    ])();
  const encoded = (value) =>
    chance(0.15)
      ? { text: Buffer.from(value).toString("base64"), encoding: "base64" }
      : { text: value };
  const flag = (name) => (chance(0.2) ? { [name]: true } : {});
  const mimes = ["application/json", "Text/Event-Stream", "", undefined];
  const entry = () => ({
    request: {
      method: pick(["GET", "POST"]),
      url: pick(PROVIDER_URLS),
      ...(chance(0.8) ? { postData: { text: text() } } : {}),
    },
    response: {
      status: pick([200, 0, 404]),
      headers: many(3, () => ({
        name: pick(["X-One", "x-one", "Date"]),
        value: texts.word(),
      })),
      ...(chance(0.95)
        ? {
            content: {
              mimeType: pick(mimes),
              ...(chance(0.9) ? encoded(text()) : {}),
            },
          }
        : {}),
    },
    ...(chance(0.5)
      ? {
          _apicity: {
            ...flag("bodyTruncated"),
            ...flag("responseCut"),
            ...flag("streamIncomplete"),
          },
        }
      : {}),
  });
  for (let at = 0; at < 1500; at += 1) {
    await vectors.add("entryToProviderExchange", {
      entry: entry(),
      provider: chance(0.3) ? pick(["kie", ""]) : undefined,
      dotPath: chance(0.3) ? "v1.responses" : undefined,
    });
  }
  vectors.write();
}

export async function generate() {
  await matches(chooser(31));
  await exchanges(chooser(32));
}

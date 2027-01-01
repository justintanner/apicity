// Exchanges as entries: bodies of every type that arrive in pieces, break
// off, or are larger than what is kept.
import { chooser, collection } from "./lib.mjs";
import { textMaker } from "./texts.mjs";

const base64 = (bytes) => Buffer.from(bytes).toString("base64");

/** `bytes` in pieces, cut without regard for characters. */
function pieces(choose, bytes) {
  const count = choose.below(4) + 1;
  const cuts = Array.from({ length: count }, () =>
    choose.below(bytes.length + 1)
  ).sort((left, right) => left - right);
  const starts = [0, ...cuts];
  const ends = [...cuts, bytes.length];
  return starts.map((start, index) =>
    base64(bytes.subarray(start, ends[index]))
  );
}

const LIMITS = [
  undefined,
  undefined,
  { maxBodyBytes: 40 },
  { maxBodyBytes: 200 },
  { maxBodyBytes: 0 },
  { maxBodyBytes: 60, maxSummarizeBytes: 300 },
  { maxBodyBytes: 60, maxSummarizeBytes: 0, sseTailBytes: 20 },
  { maxBodyBytes: 100, sseTailBytes: 50 },
  { maxBodyBytes: 50, sseTailBytes: 0 },
  { maxBodyBytes: 50, sseTailBytes: 5000 },
];

const TYPES = [
  "application/json",
  "application/json; charset=utf-8",
  "application/problem+json",
  "application/x-ndjson",
  "text/event-stream",
  "text/event-stream; charset=utf-8",
  "text/plain",
  "text/html",
  "application/xml",
  "application/x-www-form-urlencoded",
  "image/png",
  "application/octet-stream",
  undefined,
];

function bodies(choose) {
  const texts = textMaker(choose);
  const { below, chance, pick } = choose;
  const encoder = new TextEncoder();
  const media = () =>
    JSON.stringify({
      model: "m",
      image: `data:image/png;base64,${"iVBORw0KGgo".repeat(below(200))}`,
      list: ["A".repeat(below(3000)), "short"],
    });
  const binary = () =>
    Buffer.from(Array.from({ length: below(400) }, () => below(256)));
  const text = () =>
    encoder.encode(
      pick([texts.body, texts.document, texts.stream, texts.stream, media])()
    );
  const bytes = () => (chance(0.85) ? text() : binary());
  return () => ({
    chunks: pieces(choose, bytes()),
    ...(chance(0.12) ? { fails: true } : {}),
  });
}

/** A form as the text of a multipart body, whole or cut off. */
function multipart(choose) {
  const parts = Array.from({ length: choose.below(4) + 1 }, (_, index) => {
    const disposition = `Content-Disposition: form-data; name="f${index}"`;
    return choose.chance(0.6)
      ? `--edge\r\n${disposition}\r\n\r\nvalue ${index}\r\n`
      : `--edge\r\n${disposition}; filename="a${index}.png"\r\n` +
          `Content-Type: image/png\r\n\r\n${"x".repeat(choose.below(90))}\r\n`;
  });
  const whole = Buffer.from(`${parts.join("")}--edge--\r\n`);
  const cut = choose.chance(0.2) ? whole.subarray(0, whole.length - 9) : whole;
  return { chunks: pieces(choose, cut) };
}

function exchanges(choose) {
  const { chance, pick } = choose;
  const body = bodies(choose);

  const headersOf = (type, extra) => [
    ...(type === undefined ? [] : [["content-type", type]]),
    ...extra,
  ];

  function request() {
    const url = pick([
      "https://api.host.test/v1/chat?a=1&b=two%20words",
      "https://api.host.test/v1/files/7?a[]=1&a[]=2#part",
      "https://api.host.test/",
    ]);
    if (chance(0.3))
      return { url, method: "GET", headers: [["accept", "*/*"]] };
    const isForm = chance(0.15);
    const type = isForm ? "multipart/form-data; boundary=edge" : pick(TYPES);
    return {
      url,
      method: pick(["POST", "PUT", "PATCH", "DELETE"]),
      headers: headersOf(type, [["x-note", "one"]]),
      body: isForm ? multipart(choose) : body(),
      ...(chance(0.04) ? { isAborted: true } : {}),
    };
  }

  function response() {
    if (chance(0.1)) return undefined;
    const status = pick([200, 200, 200, 201, 204, 304, 404, 500]);
    const isEmpty = status === 204 || status === 304 || chance(0.05);
    return {
      status,
      statusText: pick(["OK", "", "Not Found"]),
      headers: headersOf(pick(TYPES), [
        ...(chance(0.2) ? [["location", "/next?a=1"]] : []),
        ...(chance(0.2)
          ? [
              ["set-cookie", "a=1"],
              ["set-cookie", "b=2"],
            ]
          : []),
        ["x-request-id", "r1"],
      ]),
      ...(isEmpty ? {} : { body: body() }),
    };
  }

  const options = () => {
    const limits = pick(LIMITS);
    const streamed = chance(0.15) ? { streamed: chance(0.5) } : {};
    const role = chance(0.2) ? { role: pick(["create", "poll"]) } : {};
    const all = { ...limits, ...streamed, ...role };
    return Object.keys(all).length === 0 ? undefined : all;
  };

  const timing = () => ({
    startedAt: pick(["2026-12-29T00:00:00.000Z", "2026-12-29"]),
    durationMs: pick([0, 12, 12.5, 90000]),
    ...(chance(0.1) ? { timings: { wait: 3, dns: 1 } } : {}),
  });

  return () => ({
    request: request(),
    response: response(),
    timing: timing(),
    options: options(),
  });
}

export async function generate() {
  const make = exchanges(chooser(21));
  const vectors = collection("bodies");
  for (let at = 0; at < 2500; at += 1) {
    await vectors.add("exchangeToEntry", make());
  }
  const simple = {
    request: { url: "https://api.host.test/", method: "GET", headers: [] },
    timing: { startedAt: "2026-12-29", durationMs: 1 },
  };
  for (const name of ["maxBodyBytes", "maxSummarizeBytes", "sseTailBytes"]) {
    for (const value of [-1, 1.5, "5", null, 2 ** 53]) {
      await vectors.add("exchangeToEntry", {
        ...simple,
        options: { [name]: value },
      });
    }
  }
  vectors.write();
}

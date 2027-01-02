// Each line of the index describes one Vitest file. Its runs pair a zero-based
// test position (null for file setup) with an ordered list of call ids. Names
// alone are ambiguous for it.each. Calls are interned across the whole suite.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { compressMedia } from "./capture-media.mjs";
import { gzipText } from "../migrate/lib/gzip.mjs";
import { REPO } from "../migrate/trace/lib/paths.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const areas = [
  "cost",
  "har",
  ...read(path.join(REPO, "rust/spec/catalog.json")).map(([name]) => name),
];
function area(file) {
  const name = path.basename(file, ".test.ts");
  return areas.find((a) => name === a || name.startsWith(a + "-")) ?? "shared";
}

// The OS can reuse a closed server's port in the next test. Number ports
// within each test, consistently across its arguments and answers.
function normalizer(prefix, work) {
  const { birthtimeMs, mtimeMs } = fs.statSync(prefix + ".calls");
  function date(stamp) {
    const ms = Date.parse(stamp);
    return ms >= birthtimeMs - 1000 && ms <= mtimeMs
      ? "Thu, 01 Jan 2026 00:00:00 GMT"
      : stamp;
  }
  const byTest = new Map();
  function port(id, host, number) {
    if (!byTest.has(id)) byTest.set(id, new Map());
    const ports = byTest.get(id);
    if (!ports.has(number)) ports.set(number, 40000 + ports.size);
    return host + ports.get(number);
  }
  return (line, id) =>
    line
      .replaceAll(work, "/sandbox")
      .replaceAll(REPO, "/apicity")
      .replace(
        /((?:localhost|127\.0\.0\.1|\[::1\]):)(\d{5})\b/g,
        (_, host, number) => port(id, host, number)
      )
      .replace(
        /[A-Z][a-z]{2}, \d\d [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d GMT/g,
        date
      )
      .replace(
        /----formdata-undici-\d{12}/g,
        "----formdata-undici-000000000000"
      )
      .replace(/(sec-websocket-accept\\",\\")[\w+/=]+/gi, "$1accept");
}

function classify(test, other, count, command) {
  if (test.result === "skipped") return "skipped";
  if (test.result === "failed") {
    if (other?.id !== test.id || other.name !== test.name)
      throw new Error(`Missing fallback: ${test.name}`);
    return other.result === "passed" ? "strict-only" : "failed";
  }
  if (test.result !== "passed")
    throw new Error(`Unknown result: ${test.result}`);
  if (!count) return "no-call";
  return command ? "uncaptured" : "replayed";
}

function dictionary(work) {
  const keys = new Map();
  const files = new Map();
  function append(area, line) {
    if (!files.has(area)) {
      files.set(area, fs.openSync(path.join(work, area + ".jsonl"), "w"));
    }
    fs.writeSync(files.get(area), line + "\n");
  }
  const compress = compressMedia(append);
  function intern(area, call) {
    const hash = sha256(call);
    const id = hash.slice(0, 16);
    if (!keys.has(id)) {
      append(area, `{"id":"${id}",${compress(call)}`);
      keys.set(id, hash);
    }
    if (keys.get(id) !== hash) throw new Error("Duplicate call id");
    return id;
  }
  function finish() {
    const outputs = new Map();
    for (const [area, fd] of files) {
      fs.closeSync(fd);
      const data = fs.readFileSync(path.join(work, area + ".jsonl"));
      outputs.set(area + ".jsonl.gz", gzipText(data));
    }
    return outputs;
  }
  return { intern, append, finish };
}

async function captureFile(work, file, cases, fallback, dict) {
  const prefix = path.join(work, file);
  const skipped = cases.every((test) => test.result === "skipped");
  const { counts, command } = skipped ? { counts: {} } : read(prefix + ".json");
  const indices = new Map(cases.map((test, i) => [test.id, i]));
  const tests = cases.map((test, i) => {
    const calls = counts[test.id] ?? 0;
    const result = classify(test, fallback?.[i], calls, command);
    return { name: test.name, result, calls };
  });
  const sha = sha256(fs.readFileSync(path.join(REPO, file)));
  const runs = [];
  if (tests.some((test) => test.result === "replayed")) {
    let remaining = tests.reduce(
      (n, test) => n + (test.result === "replayed" ? test.calls : 0),
      0
    );
    const normalize = normalizer(prefix, work);
    const group = area(file);
    const input = fs.createReadStream(prefix + ".calls", {
      highWaterMark: 1024 * 1024,
    });
    for await (const line of createInterface({ input, crlfDelay: Infinity })) {
      // The worker writes id first. Avoid parsing and re-encoding multi-MB
      // payloads (and keep the exact JSON answer bytes).
      const end = line.indexOf('",', 7);
      const id = line.slice(7, end);
      if (end < 0 || !counts[id] || (id && !indices.has(id))) {
        throw new Error(`Invalid call in ${file}`);
      }
      counts[id]--;
      let test = indices.get(id) ?? null;
      const call = line.slice(end + 2);
      const load = call.startsWith('"module":"core","name":"load",');
      if (test !== null && tests[test].result !== "replayed") {
        // Keep only file setup needed by later tests. A failing case can
        // install a provider or consume a handle (e.g. Polymarket). Keep
        // its allocation and drop, never renumber a later call or count
        // the failing case as replayed.
        if (
          !remaining ||
          !/^"module":"core","name":"(load|start|drop)",/.test(call)
        )
          continue;
        test = null;
      } else if (test !== null) {
        remaining--;
      }
      const key = dict.intern(
        load ? "providers" : group,
        load ? call : normalize(call, id)
      );
      if (runs.at(-1)?.[0] !== test) runs.push([test, []]);
      runs.at(-1)[1].push(key);
    }
    if (Object.values(counts).some((n) => n !== 0))
      throw new Error(`Short capture: ${file}`);
  }
  return { file, sha256: sha, area: area(file), tests, runs };
}

export async function render({
  work,
  strict,
  fallback,
  out,
  check,
  shard,
  join,
  onDrift,
}) {
  // Only CI splits the capture. A normal follow still reads the original inputs.
  const parts = shard || join ? await import("./capture-parts.mjs") : null;
  const { files, capture } = join
    ? parts.readParts(join)
    : {
        files: [...strict.keys()].sort(),
        capture: (file, dict) =>
          captureFile(work, file, strict.get(file), fallback.get(file), dict),
      };
  if (shard) return parts.writePart(out, files, capture);

  const dict = dictionary(work);
  const totals = {};
  let calls = 0;
  for (const file of files) {
    const row = await capture(file, dict);
    for (const test of row.tests) {
      totals[test.result] = (totals[test.result] ?? 0) + 1;
    }
    for (const [, ids] of row.runs) calls += ids.length;
    dict.append("index", JSON.stringify(row));
  }
  if (!calls) throw new Error("No calls captured");
  const outputs = dict.finish();
  const bytes = [...outputs.values()].reduce((sum, buf) => sum + buf.length, 0);
  console.log(`${files.length} files, ${calls} calls, ${bytes} bytes`, totals);
  if (bytes > 40_000_000) throw new Error("Capture exceeds 40 MB");
  const existing = fs.existsSync(out) ? fs.readdirSync(out) : [];
  const stale = existing.filter(
    (file) => file.endsWith(".jsonl.gz") && !outputs.has(file)
  );
  if (check) {
    for (const [name, data] of outputs) {
      if (
        !existing.includes(name) ||
        !data.equals(fs.readFileSync(path.join(out, name)))
      )
        stale.push(name);
    }
    if (stale.length) {
      if (onDrift && stale.includes("index.jsonl.gz"))
        fs.writeFileSync(onDrift, outputs.get("index.jsonl.gz"));
      throw new Error(`Capture differs: ${stale.join(", ")}`);
    }
    return;
  }
  fs.mkdirSync(out, { recursive: true });
  for (const [name, data] of outputs) {
    const target = path.join(out, name);
    fs.writeFileSync(target + ".partial", data);
    fs.renameSync(target + ".partial", target);
  }
  for (const name of stale) fs.rmSync(path.join(out, name));
}

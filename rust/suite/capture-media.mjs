// Some tests run over the entire HAR corpus. Storing the media again, in
// several requests and answers and often behind a second layer of base64,
// would dwarf the suite. Share long base64 runs by content. Only use byte
// ranges from checked-in files, with a digest the native reader verifies.
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { REPO } from "../migrate/trace/lib/paths.mjs";

// An unbounded {512,} exhausts V8's regexp stack on the 32 MiB
// validation cases. Let + scan the tail, then test the exact length.
const LONG = /[A-Za-z0-9_+/-]{16}[A-Za-z0-9_+/-]+/g;
const MARK = "@apicity-media:";
const digest = (value) => createHash("sha256").update(value).digest("hex");

function sources() {
  const sources = new Map();
  const names = execFileSync(
    "git",
    ["ls-files", "-z", "--", "tests/recordings", "tests/fixtures"],
    {
      cwd: REPO,
      encoding: "utf8",
    }
  );
  for (const file of names.split("\0").filter(Boolean)) {
    const bytes = fs.readFileSync(path.join(REPO, file));
    if (file.startsWith("tests/fixtures/")) {
      const encoded = bytes.toString("base64").replace(/=+$/, "");
      sources.set(digest(encoded), { file, base64: true });
    }
    // latin1 gives one character per byte, so indices are byte offsets.
    for (const match of bytes.toString("latin1").matchAll(LONG)) {
      if (match[0].length < 512) continue;
      sources.set(digest(match[0]), {
        file,
        start: match.index,
        length: match[0].length,
      });
    }
  }
  return sources;
}

// A byte block may itself be JSON with embedded media. A lossless UTF-8
// decoding is another spelling of the same block for the ABI.
function asText(call) {
  if (!call.includes('{"base64":')) return call;
  const row = JSON.parse("{" + call);
  row.blocks = row.blocks.map((block) => {
    if (typeof block === "string") return block;
    const bytes = Buffer.from(block.base64, "base64");
    return isUtf8(bytes) ? bytes.toString("utf8") : block;
  });
  return JSON.stringify(row).slice(1);
}

export function compressMedia(append) {
  const files = sources();
  const seen = new Set();
  return (call) => {
    const text = asText(call);
    if (text.includes(MARK))
      throw new Error("Reserved media marker in capture");
    if (text.length < 512) return text;
    return text.replace(LONG, (value) => {
      if (value.length < 512) return value;
      const sha256 = digest(value);
      if (!seen.has(sha256)) {
        const source = files.get(sha256) ?? { text: value };
        append("media", JSON.stringify({ sha256, ...source }));
        seen.add(sha256);
      }
      return MARK + sha256;
    });
  };
}

// A shard owns complete test files. Normalize ports, timestamps and sandbox
// paths while the original spools still exist. Save each distinct call once,
// in the first file that needs it. File order inside every shard must be the
// same as in the complete run so the join can intern in first-use order.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { inventory, join } from "../../.github/scripts/test-shards.mjs";

export async function writePart(out, files, capture) {
  fs.mkdirSync(out, { recursive: true });
  const fd = fs.openSync(path.join(out, "calls"), "w");
  const seen = new Set();
  const index = [];
  let pos = 0;
  function intern(area, call) {
    const hash = createHash("sha256").update(call).digest("hex");
    if (!seen.has(hash)) {
      seen.add(hash);
      const line = area + "\t" + call + "\n";
      fs.writeFileSync(fd, line);
      pos += Buffer.byteLength(line);
    }
    return hash.slice(0, 16);
  }
  try {
    for (const file of files) {
      const start = pos;
      const row = await capture(file, { intern });
      index.push({ ...row, start, end: pos });
    }
  } finally {
    fs.closeSync(fd);
  }
  fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(index));
  console.log(
    index.length,
    "files,",
    seen.size,
    "distinct calls,",
    pos,
    "bytes"
  );
}

export function readParts(dir, expected) {
  const rows = join(dir, "index.json", expected);
  inventory(rows);
  return {
    files: [...rows.keys()].sort(),
    async capture(file, dict) {
      const { row, part } = rows.get(file);
      const { start, end, ...entry } = row;
      if (end > start) {
        const input = fs.createReadStream(path.join(part, "calls"), {
          start,
          end: end - 1,
          highWaterMark: 1024 * 1024,
        });
        for await (const line of createInterface({
          input,
          crlfDelay: Infinity,
        })) {
          const tab = line.indexOf("\t");
          const area = line.slice(0, tab);
          if (tab < 1 || !/^[a-z0-9-]+$/.test(area))
            throw new Error("Invalid call in " + file);
          dict.intern(area, line.slice(tab + 1));
        }
      }
      return entry;
    },
  };
}

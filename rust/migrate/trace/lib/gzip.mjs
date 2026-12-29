// Gzip whose bytes depend on the content only. The header of a gzip file
// carries a modification time and the operating system that wrote it; both
// are fixed here, so the same trace is the same file on every machine.
import zlib from "node:zlib";

const MTIME_OFFSET = 4;
const OS_OFFSET = 9;
const OS_UNKNOWN = 0xff;

/** `text` as a gzip file, at the highest compression level. */
export function gzipText(text) {
  const bytes = zlib.gzipSync(Buffer.from(text, "utf8"), { level: 9 });
  bytes.fill(0, MTIME_OFFSET, MTIME_OFFSET + 4);
  bytes[OS_OFFSET] = OS_UNKNOWN;
  return bytes;
}

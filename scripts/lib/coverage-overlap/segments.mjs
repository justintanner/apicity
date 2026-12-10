// V8 precise coverage reduced to what ast-v8-to-istanbul reads from it.
//
// ast-v8-to-istanbul flattens every range of a script (function grouping is
// ignored), paints them largest-first into one count per offset, and reads a
// unit's count at a single offset. paintRanges() repeats that painting, so a
// script's coverage is fully described by its non-zero painted segments.

// Painted counts of one script entry, as ast-v8-to-istanbul's normalize():
// ranges sorted by area descending, ties by end ascending, each filling
// [startOffset, endOffset] inclusive. Returns null when no range ran.
export function paintRanges(ranges) {
  let max = 0;
  let ran = false;
  for (const range of ranges) {
    if (range.endOffset > max) max = range.endOffset;
    if (range.count > 0) ran = true;
  }
  if (!ran) return null;
  const sorted = ranges
    .map((r) => ({
      start: r.startOffset,
      end: r.endOffset,
      count: r.count,
      area: r.endOffset - r.startOffset,
    }))
    .sort((a, b) => b.area - a.area || a.end - b.end);
  const painted = new Uint32Array(max + 1);
  for (const r of sorted) painted.fill(r.count, r.start, r.end + 1);
  return painted;
}

// Non-zero runs of a painted array as [start, end, count] (end inclusive).
export function toSegments(painted) {
  const segments = [];
  let i = 0;
  while (i < painted.length) {
    const count = painted[i];
    let j = i;
    while (j + 1 < painted.length && painted[j + 1] === count) j += 1;
    if (count > 0) segments.push([i, j, count]);
    i = j + 1;
  }
  return segments;
}

// { url: segments } for the in-scope scripts of one takePreciseCoverage
// result. A module evaluated twice in one worker shows up as two scripts with
// one URL: their painted counts are summed.
export function segmentsOf(result, inScope) {
  const byUrl = new Map();
  for (const entry of result) {
    if (!inScope(entry.url)) continue;
    const painted = paintRanges(entry.functions.flatMap((fn) => fn.ranges));
    if (!painted) continue;
    const previous = byUrl.get(entry.url);
    if (!previous) {
      byUrl.set(entry.url, painted);
      continue;
    }
    const sum = new Uint32Array(Math.max(previous.length, painted.length));
    sum.set(previous);
    for (let i = 0; i < painted.length; i += 1) sum[i] += painted[i];
    byUrl.set(entry.url, sum);
  }
  /** @type {Record<string, number[][]>} */
  const out = {};
  for (const [url, painted] of byUrl) out[url] = toSegments(painted);
  return out;
}

// Count at one offset of a sorted segment list (0 outside every segment).
export function countAt(segments, offset) {
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end, count] = segments[mid];
    if (offset < start) hi = mid - 1;
    else if (offset > end) lo = mid + 1;
    else return count;
  }
  return 0;
}

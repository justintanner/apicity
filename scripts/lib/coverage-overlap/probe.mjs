// Where ast-v8-to-istanbul reads each unit's count, found with one probe
// conversion per script.
//
// The probe paints offset o with count (o + 1) * M + 1, so the count the
// conversion reports for a unit encodes the offset it was read at. Units that
// ast-v8-to-istanbul de-duplicates by location are summed (functions,
// branches) or overwritten (statements, last one wins): a sum of k reads has
// remainder k mod M, so a remainder other than 1 marks a merged unit, whose
// separate offsets the probe cannot recover. An implicit else (an `if` with
// no `else`) is read as count(if) - count(consequent), which the probe
// reports as M * (p - c): remainder 0.
import { countAt } from "./segments.mjs";

export const M = 1024;

export function probeFunctions(length) {
  if ((length + 1) * M + 1 >= 2 ** 32) {
    throw new Error(`script of ${length} characters is too long to probe`);
  }
  const ranges = new Array(length);
  for (let i = 0; i < length; i += 1) {
    ranges[i] = { startOffset: i, endOffset: i, count: (i + 1) * M + 1 };
  }
  return [{ functionName: "", isBlockCoverage: true, ranges }];
}

const loc = (l) => [l.start.line, l.start.column, l.end.line, l.end.column];

// One read: the offset, or -1 when the conversion read outside the script
// (count 0: the unit can never be covered), or null when merged.
function decodeRead(value) {
  if (value === 0) return -1;
  if (value % M !== 1) return null;
  return (value - 1) / M - 1;
}

// Decode one file of a probe conversion into unit tables plus reads:
// s[i] / f[i] = offset (or -1 / null), b[ordinal] = offset, or
// { p, c } for an implicit else, or null.
export function decodeFile(data) {
  const statements = [];
  const functions = [];
  const branches = [];
  const reads = { s: [], f: [], b: [] };
  for (const id of Object.keys(data.statementMap)) {
    statements.push(loc(data.statementMap[id]));
    reads.s.push(decodeRead(data.s[id]));
  }
  for (const id of Object.keys(data.fnMap)) {
    functions.push([data.fnMap[id].name, ...loc(data.fnMap[id].loc)]);
    reads.f.push(decodeRead(data.f[id]));
  }
  for (const id of Object.keys(data.branchMap)) {
    const entry = data.branchMap[id];
    const counts = data.b[id] ?? [];
    branches.push([entry.type, ...loc(entry.loc), entry.locations.length]);
    entry.locations.forEach((location, i) => {
      const value = counts[i] ?? 0;
      if (location.start.line === undefined) {
        const previous = reads.b[reads.b.length - 1];
        const merged = ((value % M) + M) % M !== 0;
        reads.b.push(
          i > 0 && typeof previous === "number" && previous >= 0 && !merged
            ? { p: previous + value / M, c: previous }
            : null
        );
      } else {
        reads.b.push(decodeRead(value));
      }
    });
  }
  return { tables: { statements, functions, branches }, reads };
}

// Index of the reads of one script, for evaluating its segments quickly:
// plain reads sorted by offset, implicit-else reads listed apart.
export function indexReads(files) {
  const plain = [];
  const implicit = [];
  for (const [file, { reads }] of Object.entries(files)) {
    for (const kind of ["s", "f", "b"]) {
      reads[kind].forEach((read, id) => {
        if (typeof read === "number" && read >= 0) {
          plain.push([read, file, kind, id]);
        } else if (read && typeof read === "object") {
          implicit.push([read.p, read.c, file, kind, id]);
        }
      });
    }
  }
  plain.sort((a, b) => a[0] - b[0]);
  return {
    offsets: Int32Array.from(plain, (p) => p[0]),
    plain,
    implicit,
  };
}

function lowerBound(sorted, value) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Units covered by one script's segments, wrapper length `shift`:
// calls add(file, kind, id) for each.
export function coveredUnits(index, segments, shift, add) {
  for (const [start, end] of segments) {
    let i = lowerBound(index.offsets, start - shift);
    for (
      ;
      i < index.offsets.length && index.offsets[i] <= end - shift;
      i += 1
    ) {
      const [, file, kind, id] = index.plain[i];
      add(file, kind, id);
    }
  }
  for (const [p, c, file, kind, id] of index.implicit) {
    if (countAt(segments, p + shift) - countAt(segments, c + shift) > 0) {
      add(file, kind, id);
    }
  }
}

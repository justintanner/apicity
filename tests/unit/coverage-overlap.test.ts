import { describe, expect, it } from "vitest";
import {
  countAt,
  paintRanges,
  segmentsOf,
  toSegments,
} from "../../scripts/lib/coverage-overlap/segments.mjs";
import {
  M,
  coveredUnits,
  decodeFile,
  indexReads,
} from "../../scripts/lib/coverage-overlap/probe.mjs";
import {
  decodeIds,
  encodeIds,
} from "../../scripts/lib/coverage-overlap/units.mjs";

const range = (startOffset: number, endOffset: number, count: number) => ({
  startOffset,
  endOffset,
  count,
});
const loc = (line: number | undefined) => ({
  start: { line, column: 0 },
  end: { line, column: 1 },
});

describe("coverage-overlap painting", () => {
  it("paints nested ranges largest first, as ast-v8-to-istanbul does", () => {
    const painted = paintRanges([range(0, 10, 1), range(3, 5, 0)]);
    expect(toSegments(painted as Uint32Array)).toEqual([
      [0, 2, 1],
      [6, 10, 1],
    ]);
  });

  it("returns null for a script that did not run", () => {
    expect(paintRanges([range(0, 10, 0), range(3, 5, 0)])).toBeNull();
  });

  it("sums two scripts with one URL and drops out-of-scope ones", () => {
    const url = "file:///repo/packages/x/src/a.ts";
    const result = [
      { url, functions: [{ ranges: [range(0, 4, 1)] }] },
      { url, functions: [{ ranges: [range(2, 6, 2)] }] },
      { url: "node:fs", functions: [{ ranges: [range(0, 4, 1)] }] },
    ];
    const segments = segmentsOf(result, (u: string) => u.startsWith("file:"));
    expect(segments).toEqual({
      [url]: [
        [0, 1, 1],
        [2, 4, 3],
        [5, 6, 2],
      ],
    });
    expect(countAt(segments[url], 3)).toBe(3);
    expect(countAt(segments[url], 7)).toBe(0);
  });
});

describe("coverage-overlap probe decoding", () => {
  const read = (offset: number) => (offset + 1) * M + 1;
  const data = {
    statementMap: { 0: loc(1), 1: loc(2) },
    s: { 0: read(7), 1: 0 },
    fnMap: { 0: { name: "f", loc: loc(1) }, 1: { name: "g", loc: loc(3) } },
    f: { 0: read(4), 1: read(4) + read(9) },
    branchMap: {
      0: { type: "if", loc: loc(5), locations: [loc(5), loc(undefined)] },
    },
    b: { 0: [read(30), M * (20 - 30)] },
  };

  it("recovers read offsets, merged units and implicit-else pairs", () => {
    const { reads, tables } = decodeFile(data);
    expect(reads.s).toEqual([7, -1]);
    expect(reads.f).toEqual([4, null]);
    expect(reads.b).toEqual([30, { p: 20, c: 30 }]);
    expect(tables.branches).toEqual([["if", 5, 0, 5, 1, 2]]);
  });

  it("covers a unit when its read offset, shifted, falls in a segment", () => {
    const index = indexReads({ "a.ts": decodeFile(data) });
    const covered: string[] = [];
    const add = (file: string, kind: string, id: number) =>
      covered.push(`${file}:${kind}${id}`);
    // Wrapper of 100: the if (p 20) ran twice, its consequent (c 30) once.
    coveredUnits(
      index,
      [
        [100, 125, 2],
        [126, 140, 1],
      ],
      100,
      add
    );
    expect(covered.sort()).toEqual([
      "a.ts:b0",
      "a.ts:b1",
      "a.ts:f0",
      "a.ts:s0",
    ]);
  });
});

describe("coverage-overlap id lists", () => {
  it("round-trips sorted ids through runs", () => {
    const ids = [0, 1, 2, 5, 7, 8, 20];
    expect(encodeIds(ids)).toBe("0-2,5,7-8,20");
    expect(decodeIds(encodeIds(ids))).toEqual(ids);
    expect(decodeIds("")).toEqual([]);
  });
});

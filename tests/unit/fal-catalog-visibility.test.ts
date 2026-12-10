import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The endpoint walker behind lint:endpoints, gen:call-shapes and doc-gen reads
// endpoints written as property functions (`list: async function list() {}`)
// but skips method shorthand (`async list() {}`). A shorthand endpoint's URL
// comment goes unchecked, the README leaves it out, and a catalog row with a
// placeholder cannot get a call shape (ac-3ba9xb).
it("writes every fal endpoint as a property function the walker can see", () => {
  const source = readFileSync("packages/provider/fal/src/fal.ts", "utf8");
  const shorthand = source
    .split("\n")
    .map((line, i) => ({ line: i + 1, text: line.trim() }))
    .filter(({ text }) => /^async [A-Za-z0-9_]+\s*\(/.test(text));
  expect(shorthand).toEqual([]);
});

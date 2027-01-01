// Shared by every area's vector generator (the other files in this folder).
// rust/migrate/export-har-vectors.mjs is the entry point that runs them.
import path from "node:path";
import { pathToFileURL } from "node:url";

import { callHar } from "../../apicity-codegen/templates/test/har-calls.mjs";
import {
  randomSource,
  vectorAsync,
  writeVectorFile,
} from "../../../migrate/lib/vector-files.mjs";

export const REPO = path.resolve(import.meta.dirname, "../../../..");
const DIST = path.join(REPO, "packages/provider/har/dist/src");
const VECTOR_DIR = path.join(REPO, "rust/spec/har/vectors");

const load = (module) =>
  import(pathToFileURL(path.join(DIST, `${module}.js`)).href);

/** The package, with what only its own modules use. */
export const har = {
  ...(await load("index")),
  summarizeInputMedia: (await load("persist")).summarizeInputMedia,
};

/** A pattern as the text it is made of: only its source escapes a slash. */
const plain = (value) =>
  value instanceof RegExp ? value.source.replaceAll("\\/", "/") : value;

/** One call of the package with a copy of `input`. */
export const callVector = (id, fn, input) =>
  vectorAsync(id, fn, input, async () =>
    plain(await callHar(har, fn, structuredClone(input)))
  );

/** A list of vectors that are numbered as they are added. */
export function collection(name) {
  const lines = [];
  return {
    async add(fn, input) {
      lines.push(await callVector(`${name}-${lines.length}`, fn, input));
    },
    write: () => writeVectorFile(VECTOR_DIR, name, lines),
  };
}

/** Repeatable choices. */
export function chooser(seed) {
  const random = randomSource(seed);
  const below = (count) => Math.floor(random() * count);
  return {
    below,
    chance: (share) => random() < share,
    pick: (items) => items[below(items.length)],
    many: (most, make) => Array.from({ length: below(most + 1) }, make),
  };
}

// Shared by every area's vector generator (the other files in this folder).
// rust/migrate/export-cost-vectors.mjs is the entry point that runs them.
import path from "node:path";
import { pathToFileURL } from "node:url";

import { writeVectorFile } from "../../../migrate/lib/vector-files.mjs";

export {
  encode,
  randomSource,
  vector,
  vectorAsync,
} from "../../../migrate/lib/vector-files.mjs";

export const REPO = path.resolve(import.meta.dirname, "../../../..");
export const PACKAGES = path.join(REPO, "packages");
export const DIST = path.join(PACKAGES, "provider/cost/dist/src");
export const SPEC_DIR = path.join(REPO, "rust/spec/cost");
export const VECTOR_DIR = path.join(SPEC_DIR, "vectors");

/** Import one built module of @apicity/cost: "index", "actual/families". */
export function load(module) {
  return import(pathToFileURL(path.join(DIST, `${module}.js`)).href);
}

/** Import a built file of another package, by its path below packages/. */
export function loadPackageFile(file) {
  return import(pathToFileURL(path.join(PACKAGES, file)).href);
}

/** Write one vector file of this package. */
export const writeVectors = (name, lines) =>
  writeVectorFile(VECTOR_DIR, name, lines);

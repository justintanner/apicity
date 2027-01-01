// One isolated consumer per set of tarballs. Resolve from the consumer so
// that both Node and TypeScript see the package's actual export conditions.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { readProviderNames } from "../../scripts/lib/provider-inventory.mjs";

export const work = path.join(REPO, "rust/target/parity");
export const packages = path.join(work, "packages");
export const generated = path.join(work, "generated");
export const names = readProviderNames();
export const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
export const manifest = (dir) => read(path.join(dir, "package.json"));
export const installed = (dir, name) =>
  path.join(dir, "node_modules/@apicity", name);

export async function entries(dir) {
  const { resolve } = await import(
    pathToFileURL(path.join(dir, "resolve.mjs"))
  );
  const result = new Map();
  for (const name of names) {
    const location = installed(dir, name);
    const pkg = manifest(location);
    for (const key of Object.keys(pkg.exports)) {
      const specifier = pkg.name + key.slice(1);
      const file = fileURLToPath(resolve(specifier));
      if (!file.startsWith(location + path.sep) || !fs.existsSync(file)) {
        throw new Error("Missing packed entry " + specifier);
      }
      result.set(specifier, file);
    }
  }
  return result;
}

export function counts(stage, values) {
  fs.writeFileSync(
    path.join(work, stage + ".json"),
    JSON.stringify(values, null, 2) + "\n"
  );
  console.log(values);
}

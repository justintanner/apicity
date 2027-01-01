// Vite's load hook handles transformed modules. Also guard native Node
// imports (including createRequire) in every Vitest worker.
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

export function checkSource(file) {
  if (
    /\/packages\/(?:provider\/[^/]+|cli)\/src\//.test(
      file.replaceAll("\\", "/")
    )
  ) {
    throw new Error("Package source unavailable: " + file);
  }
}

registerHooks({
  resolve(specifier, context, next) {
    const result = next(specifier, context);
    if (result.url.startsWith("file:")) checkSource(fileURLToPath(result.url));
    return result;
  },
});

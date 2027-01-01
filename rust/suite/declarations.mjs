import path from "node:path";
import ts from "typescript";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import { entries, installed } from "./consumer.mjs";

export const project = path.join(REPO, "tests/tsconfig.json");
const config = ts.getParsedCommandLineOfConfigFile(
  project,
  {},
  {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic(diagnostic) {
      throw new Error(String(diagnostic.messageText));
    },
  }
);
if (config.errors.length) throw new Error(String(config.errors[0].messageText));
const options = { ...config.options, paths: undefined, baseUrl: undefined };

// Resolve as an ESM consumer *before* redirecting test imports. A path
// wildcard would skip the export map (and let missing entries fall through
// to the repository's own node_modules).
export async function declarations(dir) {
  const resolved = new Map();
  for (const [specifier, js] of await entries(dir)) {
    const { resolvedModule } = ts.resolveModuleName(
      specifier,
      path.join(dir, "consumer.ts"),
      options,
      ts.sys
    );
    const file = resolvedModule?.resolvedFileName;
    if (
      !file?.startsWith(installed(dir, specifier.split("/")[1]) + path.sep) ||
      !file.endsWith(".d.ts")
    ) {
      throw new Error("Missing packed declaration for " + specifier);
    }
    resolved.set(specifier, { js, types: file });
  }
  return resolved;
}

// Both installations deliberately have identical names AND versions.
// Otherwise TypeScript redirects the second copy of e.g. ./zod.js to the
// first one and compares that file with itself. Keep shared third-party
// types (zod, ws, etc.) unified as they would be in a consumer.
export function comparisonProgram(files, generated) {
  const host = ts.createCompilerHost(options);
  const cache = ts.createModuleResolutionCache(
    process.cwd(),
    host.getCanonicalFileName,
    options
  );
  host.resolveModuleNameLiterals = (imports, from) =>
    imports.map(({ text }) => {
      const result = ts.resolveModuleName(text, from, options, host, cache);
      const mod = result.resolvedModule;
      if (!mod?.resolvedFileName.startsWith(generated + path.sep))
        return result;
      return { ...result, resolvedModule: { ...mod, packageId: undefined } };
    });
  return ts.createProgram(files, options, host);
}

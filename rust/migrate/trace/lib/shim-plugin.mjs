// A provider shim stands in for `@apicity/<provider>` while the suite runs
// under the tracer. It re-exports the real source module unchanged, except
// for the factory, which it wraps so every function of the tree the factory
// returns records its calls.
//
// The shims are virtual modules: Vite asks this plugin for their source, so
// nothing is generated on disk and no absolute path is written anywhere.
import { WORKER_WRAP } from "./paths.mjs";

const VIRTUAL_PREFIX = "virtual:apicity-trace/";
const RESOLVED_PREFIX = `\0${VIRTUAL_PREFIX}`;

/** The id an import of the provider's package is sent to. */
function shimId(provider) {
  return `${VIRTUAL_PREFIX}${provider}`;
}

/**
 * Alias entries for the vitest config: each provider package to its shim.
 * `realTargets` is the suite's own alias map, which says where the real
 * source of each package is.
 */
export function shimAliases(targets, realTargets) {
  const aliases = {};
  for (const target of targets) {
    if (typeof realTargets[target.package] !== "string") {
      throw new Error(
        `trace: the suite has no alias for ${target.package}, so its ` +
          "factory cannot be wrapped"
      );
    }
    aliases[target.package] = shimId(target.provider);
  }
  return aliases;
}

/**
 * The shim's source. The real module is imported by its absolute path, which
 * no alias matches, so the shim never imports itself.
 */
function shimSource(target, realModule) {
  const real = JSON.stringify(realModule);
  const provider = JSON.stringify(target.provider);
  const factory = JSON.stringify(target.factory);
  return [
    `import * as real from ${real};`,
    `import { traceFactory } from ${JSON.stringify(WORKER_WRAP)};`,
    `export * from ${real};`,
    `export const ${target.factory} = traceFactory(`,
    `  ${provider}, ${factory}, real[${factory}]`,
    ");",
    "",
  ].join("\n");
}

/** The Vite plugin that serves the shims. */
export function shimPlugin(targets, realTargets) {
  const byProvider = new Map(
    targets.map((target) => [target.provider, target])
  );
  return {
    name: "apicity-trace-shims",
    enforce: "pre",
    resolveId(source) {
      if (source.startsWith(VIRTUAL_PREFIX)) return `\0${source}`;
      return undefined;
    },
    load(id) {
      if (!id.startsWith(RESOLVED_PREFIX)) return undefined;
      const target = byProvider.get(id.slice(RESOLVED_PREFIX.length));
      if (!target) throw new Error(`trace: no shim for ${id}`);
      return shimSource(target, realTargets[target.package]);
    },
  };
}

// The small functions a package exports beside its client, which send
// nothing: what each takes and gives, and its code as a tree.
import { spokenBy } from "./library.mjs";
import { declarationsOf, loadModule } from "./providers.mjs";
import { declaredFunctions } from "./types.mjs";

/** Written by hand in Rust: rust/crates/apicity-core/src/helpers.rs. */
const IN_THE_CORE = new Set([
  "buildOpenLigaDBQuery",
  "buildQueryString",
  "extractKieWebhookTaskId",
  "signKieWebhook",
  "verifyKieWebhookRequest",
  "verifyKieWebhookSignature",
]);

/**
 * Functions that take or give functions, clients, promises or streams. The
 * runtime of the bindings has them (rust/crates/apicity-codegen/templates).
 */
export const IN_THE_RUNTIME = new Set([
  "createRateLimiter",
  "parseAnthropicStream",
  "sseToIterable",
  "submitMediaJob",
  "uploadFile",
  "uploadToAnyHost",
  "withFallback",
  "withRateLimit",
  "withRetry",
  "withStreamFallback",
  "withStreamRetry",
]);

const isErrorClass = (value) => value.prototype instanceof Error;

/** `createKie`, or `createVeoProvider`: it makes a client. */
const isFactory = (name) => name.startsWith("create");

/** The exported functions of one module that are of this kind. */
function helpersIn(exported) {
  return Object.entries(exported).filter(
    ([name, value]) =>
      typeof value === "function" &&
      !isErrorClass(value) &&
      !isFactory(name) &&
      !IN_THE_RUNTIME.has(name)
  );
}

/**
 * The helpers of the provider, in the order it exports them, with their code
 * in `library`. `call` is the place of the code there, for those whose code
 * is not written by hand.
 */
export async function helpersOf(provider, spec, library) {
  const helpers = [];
  const known = new Set();
  for (const module of ["index", "zod"]) {
    const found = helpersIn(await loadModule(spec, module)).filter(
      ([, fn]) => !known.has(fn)
    );
    if (found.length === 0) continue;
    const names = found.map(([name]) => name);
    const declared = declaredFunctions(declarationsOf(spec, module), names);
    for (const [name, fn] of found) {
      known.add(fn);
      const call = IN_THE_CORE.has(name)
        ? undefined
        : library.function(spokenBy(fn), `${provider} ${name}`);
      helpers.push({ name, module, ...declared[name], call });
    }
  }
  return helpers;
}

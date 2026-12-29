// The environment a traced run gets: the caller's, without anything that
// could be a credential or could point the suite somewhere else.
//
// Replay needs no key. tests/integration-setup.ts already deletes every
// `op://` reference in replay, and each test falls back to a literal such as
// "test-key". The tracer goes further, because it writes the options every
// provider was built with into the trace: a real key left in the shell
// (say, by starting the tracer under `op run`) must never get that far.
import fs from "node:fs";
import path from "node:path";

import { REPO, WORK_ENV } from "./paths.mjs";
import { credentialEnvNames } from "./specs.mjs";

/** Names that look like a credential, whatever provider they are for. */
const CREDENTIAL_NAME =
  /TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE|APIKEY|_KEY$|_KEY_/i;

/** Variables that would make the harness record or read other recordings. */
const HARNESS_NAMES = ["POLLY_FORCE_ALL", "POLLY_RECORDINGS_DIR"];

/** The names the tracked .env assigns. Its values are not looked at. */
function trackedEnvNames() {
  const file = path.join(REPO, ".env");
  if (!fs.existsSync(file)) return [];
  const names = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match) names.push(match[1]);
  }
  return names;
}

/** Whether a variable is kept out of the traced run. */
function isWithheld(name, value, named) {
  if (named.has(name)) return true;
  if (name.startsWith("OP_")) return true;
  if (CREDENTIAL_NAME.test(name)) return true;
  return String(value).startsWith("op://");
}

/**
 * `env` is what the vitest process is started with. `withheld` lists what
 * was left out, so the finished trace can be checked for those values.
 */
export function tracedEnvironment(source, specs, work) {
  const named = new Set([
    ...credentialEnvNames(specs),
    ...trackedEnvNames(),
    ...HARNESS_NAMES,
  ]);
  const env = {};
  const withheld = [];
  for (const [name, value] of Object.entries(source)) {
    if (isWithheld(name, value, named)) withheld.push({ name, value });
    else env[name] = value;
  }
  env.POLLY_MODE = "replay";
  env[WORK_ENV] = work;
  return { env, withheld };
}

/** Short values prove nothing when found: "1", "true", "us-east-1". */
const MIN_LEAK_LENGTH = 12;

/**
 * The names of withheld variables whose value appears in `text`. A reference
 * (`op://…`) is looked for too: it is not a secret, but it is this machine's.
 */
export function leakedNames(text, withheld) {
  const names = [];
  for (const { name, value } of withheld) {
    if (String(value).length < MIN_LEAK_LENGTH) continue;
    if (text.includes(value)) names.push(name);
  }
  return names.sort();
}

// Answer many invocations of the TypeScript CLI from one Node process.
//
// Starting Node costs far more than answering a discovery command, so the
// tests that compare thousands of them hand their list over here. Each case
// goes through the CLI's own `runMain`, with its own environment, working
// directory, stdin and terminal state, and what it wrote is returned as
// text. `tests/cli/oracle_batch.rs` holds this shortcut to the real `bin.js`.
//
// Usage: node oracle_batch.mjs <path to dist/src/main.js> <cases.json>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { format } from "node:util";

const [mainPath, casesPath] = process.argv.slice(2);
const { runMain } = await import(pathToFileURL(mainPath).href);
const cases = JSON.parse(readFileSync(casesPath, "utf8"));

/** Give the process exactly this environment: the packages read it too. */
function takeEnvironment(env) {
  for (const name of Object.keys(process.env)) delete process.env[name];
  Object.assign(process.env, env);
}

async function answer({ args, env, cwd, stdin, tty, mark }) {
  let stdout = "";
  let stderr = "";
  process.chdir(cwd);
  takeEnvironment(env);
  // Tell the case's server that what it receives from here on is this case's.
  if (mark) await (await fetch(mark)).arrayBuffer();
  const writer = {
    out: (text) => void (stdout += `${text}\n`),
    err: (text) => void (stderr += `${text}\n`),
    raw: (text) => void (stdout += text),
  };
  try {
    const code = await runMain(args, writer, {
      env: process.env,
      cwd,
      stdoutIsTTY: tty,
      readStdin: async () => stdin ?? "",
    });
    return { stdout, stderr, code };
  } catch (error) {
    // What `bin.ts` does with an exception nothing expected.
    writer.err(format("[apicity] fatal:", error));
    return { stdout, stderr, code: 7 };
  }
}

const answers = [];
for (const item of cases) answers.push(await answer(item));
process.stdout.write(JSON.stringify(answers), () => process.exit(0));

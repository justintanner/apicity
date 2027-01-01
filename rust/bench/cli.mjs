// Time whole runs of the two command lines:
//
//   ts    `packages/cli/dist`, run by the Node that runs this script
//   rust  `rust/target/release/apicity`
//
//   node rust/bench/cli.mjs [--runs <n>] [--json]
//
// Both run the same commands, taking turns, so that whatever else the
// machine is doing falls on both alike. A figure is the time from the start
// of the process to its end. Calls go to a server on this machine that
// answers at once, so they hold no network. The commands see an empty
// environment and a key that is none.

import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const RUST_DIR = path.resolve(import.meta.dirname, "..");
const TS_CLI = path.resolve(RUST_DIR, "../packages/cli/dist/src/bin.js");
const RUST_CLI = path.join(RUST_DIR, "target/release/apicity");

const CLIS = {
  ts: (args) => [process.execPath, [TS_CLI, ...args]],
  rust: (args) => [RUST_CLI, args],
};

const DEFAULT_RUNS = 40;
/** Runs before the clock counts: they fill the disk's cache. */
const WARM_UP = 3;

const ANSWER = JSON.stringify({
  id: "bench",
  object: "chat.completion",
  choices: [
    { index: 0, message: { role: "assistant", content: "Hello." } },
    { index: 1, message: { role: "assistant", content: "Hi." } },
  ],
  usage: { prompt_tokens: 8, completion_tokens: 4, total_tokens: 12 },
});

const CHAT = JSON.stringify({
  model: "bench",
  messages: [{ role: "user", content: "Say hello." }],
});

/** What is timed: a name and the arguments, given the server's address. */
const COMMANDS = {
  version: () => ["version"],
  help: () => ["help"],
  "commands, one provider": () => ["commands", "--provider", "openai"],
  "commands, all": () => ["commands", "--json"],
  "describe, small": () => ["describe", "anthropic", "v1.messages"],
  "describe, large": () => ["describe", "fal", "v1.queue.submit"],
  "a GET": (server) => [
    ...["openai", "v1.models", "--method", "GET"],
    ...["--base-url", server],
  ],
  "a POST": (server) => [
    ...["openai", "v1.chat.completions", "--method", "POST"],
    ...["--data", CHAT, "--base-url", server],
  ],
};

/** A server that reads the whole request and answers at once. */
async function startServer() {
  const server = http.createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(ANSWER);
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

/** Run one command to its end: how long it took, in milliseconds. */
async function timed([program, args], env) {
  const start = performance.now();
  const child = spawn(program, args, { env, stdio: "ignore" });
  const [code] = await once(child, "exit");
  return { ms: performance.now() - start, code };
}

/** The most memory one run of the command held, in bytes. */
function peakMemory([program, args], env) {
  const measured = ["-l", program, ...args];
  const { stderr } = spawnSync("/usr/bin/time", measured, {
    env,
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });
  const found = /(\d+)\s+maximum resident set size/.exec(stderr);
  return found === null ? undefined : Number(found[1]);
}

function quantile(sorted, part) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))];
}

function summary(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return {
    medianMs: quantile(sorted, 0.5),
    p95Ms: quantile(sorted, 0.95),
    leastMs: sorted[0],
  };
}

/** Time one command on both sides, taking turns. */
async function compared(name, args, runs, env) {
  const times = { ts: [], rust: [] };
  for (let run = -WARM_UP; run < runs; run += 1) {
    for (const [cli, lineOf] of Object.entries(CLIS)) {
      const { ms, code } = await timed(lineOf(args), env);
      if (code !== 0) throw new Error(`${cli}: "${name}" ended with ${code}`);
      if (run >= 0) times[cli].push(ms);
    }
  }
  return { name, ts: summary(times.ts), rust: summary(times.rust) };
}

/** The most memory both held for the same command, which makes no call. */
function memory(args, env) {
  return Object.fromEntries(
    Object.entries(CLIS).map(([cli, lineOf]) => [
      cli,
      peakMemory(lineOf(args), env),
    ])
  );
}

function parseArguments(argv) {
  const at = argv.indexOf("--runs");
  return {
    runs: at < 0 ? DEFAULT_RUNS : Number(argv[at + 1]),
    json: argv.includes("--json"),
  };
}

function printTable({ runs, rows, peakBytes }) {
  const cell = (text, width) => String(text).padStart(width);
  console.log(`median of ${runs} runs, in milliseconds (95th percentile)`);
  for (const { name, ts, rust } of rows) {
    const side = ({ medianMs, p95Ms }) =>
      cell(`${medianMs.toFixed(1)} (${p95Ms.toFixed(1)})`, 16);
    const times = cell((ts.medianMs / rust.medianMs).toFixed(0), 5);
    console.log(`${name.padEnd(24)}${side(ts)}${side(rust)}${times}×`);
  }
  const megabytes = (bytes) => (bytes / 2 ** 20).toFixed(1);
  console.log(
    `peak memory, "commands --json": ${megabytes(peakBytes.ts)} MB and ` +
      `${megabytes(peakBytes.rust)} MB`
  );
}

async function main() {
  const { runs, json } = parseArguments(process.argv.slice(2));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-bench-"));
  const env = { HOME: home, PATH: "/usr/bin:/bin", OPENAI_API_KEY: "none" };
  const server = await startServer();
  const address = `http://127.0.0.1:${server.address().port}`;
  const rows = [];
  for (const [name, argumentsFor] of Object.entries(COMMANDS)) {
    rows.push(await compared(name, argumentsFor(address), runs, env));
  }
  server.close();
  const peakBytes = memory(COMMANDS["commands, all"](), env);
  fs.rmSync(home, { recursive: true, force: true });
  const report = { runs, rows, peakBytes };
  if (json) console.log(JSON.stringify(report));
  else printTable(report);
}

await main();

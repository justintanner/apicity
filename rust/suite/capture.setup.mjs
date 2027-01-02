import { pin } from "./capture-pins.mjs";
import fs from "node:fs";
import path from "node:path";
import { Server } from "node:net";
import { afterAll, expect, inject } from "vitest";
import { getCurrentTest } from "vitest/suite";
import { repoRelative } from "../migrate/trace/lib/paths.mjs";
import { exportRecorder } from "./capture-exports.mjs";

const { work, strict, trace } = inject("capture");
const file = repoRelative(expect.getState().testPath);
if (trace) {
  const { observe, report } = exportRecorder(() => getCurrentTest()?.id);
  globalThis.__apicityObserve = observe;
  afterAll(() => {
    const target = path.join(
      work,
      "exports",
      file + (strict ? ".strict" : ".fallback")
    );
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(report()));
  });
}
// These two files also probe for optional host tools (claude and ffmpeg).
// Provide just the utilities the portable tests use. The normal package
// suite still exercises every tool installed on its runner.
if (
  file === "tests/unit/cli-plugin.test.ts" ||
  file === "tests/unit/tiktok-clip-helpers.test.ts"
) {
  const bin = fs.mkdtempSync(path.join(work, "bin-"));
  const dirs = process.env.PATH.split(path.delimiter);
  for (const name of ["bash", "cat", "dirname", "git"]) {
    const dir = dirs.find((d) => fs.existsSync(path.join(d, name)));
    if (!dir) throw new Error(`Missing ${name} for ${file}`);
    fs.symlinkSync(path.resolve(dir, name), path.join(bin, name));
  }
  process.env.PATH = bin;
}

// S6 compares the programs themselves. Count the calls but never spool the
// huge catalog walks performed by the TypeScript command line.
const command =
  file.startsWith("tests/unit/cli-") ||
  [
    "unit/ids-in-addresses",
    "unit/frontier-cli",
    "unit/flow2api-cli",
    "integration/google-veo",
    "integration/captured-failures",
    "unit/cost-recording-accuracy",
    "unit/fal-queue-catalog",
    "unit/har-capture",
    "unit/har-cost-evidence",
    "unit/har-promote",
    "unit/har-report-golden",
  ].some((name) => file === `tests/${name}.test.ts`);

// The release script tests compare Date.now() with a shell's wall clock.
// Neither those tests nor the command-line cases supply replay payloads.
if (!command && file !== "tests/unit/release-publish-via.test.ts") pin(file);
// Polly and the S3 and B2 signers hash the complete URL. Bind known ports
// in the network jail before that happens, while other files use port 0.
const fixed = {
  "tests/unit/harness-interrupted-recording.test.ts": 9876,
  "tests/unit/abort-while-answering.test.ts": 9877,
}[file];
if (fixed) {
  const listen = Server.prototype.listen;
  Server.prototype.listen = function (port, ...args) {
    return listen.call(this, port === 0 ? fixed : port, ...args);
  };
}
if (file === "tests/unit/cost-paygate-cli.test.ts") {
  // The token travels back from a child process into parseOtp.
  process.env.APICITY_PIN_CHILD = file;
  process.env.NODE_OPTIONS =
    "--import=" + new URL("./capture-pins.mjs", import.meta.url).href;
}
if (strict) {
  const prefix = path.join(work, file);
  fs.mkdirSync(path.dirname(prefix), { recursive: true });
  const counts = {};
  const fd = fs.openSync(prefix + ".calls", "w");
  globalThis.__apicityCapture = (module, name, lead, args, answer) => {
    const id = getCurrentTest()?.id ?? "";
    counts[id] = (counts[id] ?? 0) + 1;
    if (command) return;
    const blocks = args.map((value) =>
      typeof value === "string"
        ? value
        : { base64: Buffer.from(value).toString("base64") }
    );
    fs.writeSync(
      fd,
      JSON.stringify({ id, module, name, lead, blocks, answer }) + "\n"
    );
  };
  afterAll(() => {
    // A finalizer can drop an abandoned stream after Vitest has left this
    // file. Such a drop belongs to no test and the sink is about to close.
    globalThis.__apicityCapture = () => {};
    fs.closeSync(fd);
    fs.writeFileSync(prefix + ".json", JSON.stringify({ command, counts }));
  });
}

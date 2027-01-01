// Run through capture.mjs in a loopback-only namespace.
import "../migrate/lib/clean-env.mjs";
import fs from "node:fs";
import path from "node:path";
import base from "./vitest.config.mjs";

const work = process.env.APICITY_SPEC_OUT;
delete process.env.APICITY_SPEC_OUT;
if (!work) throw new Error("Run node rust/suite/capture.mjs");
const strict = process.env.APICITY_SUITE_STRICT === "1";
const moduleFile = path.join(base.root, "rust/bindings/js/runtime/module.js");
const coreFile = path.join(base.root, "rust/bindings/js/runtime/core.js");

// These CLI tests each scan the entire HAR corpus through the bindings.
// Their explicit two-minute limits override testTimeout even when running
// alone. Give the instrumented scans more time, keeping the package run
// and the test bodies unchanged.
const scans = new Set(
  ["cli-har-report-smoke", "har-capture", "har-cost-evidence"].map((name) =>
    path.join(base.root, "tests/unit", name + ".test.ts")
  )
);
const scanTimeout = {
  name: "apicity-capture-timeout",
  enforce: "pre",
  transform(source, id) {
    if (scans.has(id.split("?")[0])) {
      return source.replace(/}, 120_?000\);/g, "}, 600000);");
    }
  },
};

// Save the answer from take *before* JSON.parse loses spelling, key order
// and precision. Fail closed if the generated bridge changes.
function recorder() {
  return {
    name: "apicity-capture",
    enforce: "pre",
    transform(source, id) {
      const file = id.split("?")[0];
      if (file === coreFile) {
        // The abandoned-stream finalizer can issue another drop long
        // after a stream was closed, even in a different test. Hold the
        // streams for this module's lifetime to keep GC out of the trace.
        // Explicit drop calls still go through the bridge as usual.
        const register = "abandoned.register(step.stream, { call, watch });";
        if (source.split(register).length !== 2)
          throw new Error("Stream registration changed");
        return (
          "const capturedStreams = new Set();\n" +
          source.replace(
            register,
            "capturedStreams.add(step.stream); " + register
          )
        );
      }
      if (file !== moduleFile) return;
      const ask =
        "return take(own[`apicity_${name}`](...lead, ...places.flat()));";
      const tell = "tell: (name, number) => own[`apicity_${name}`](number),";
      const parse = "return JSON.parse(text);";
      for (const part of [ask, tell, parse]) {
        if (source.split(part).length !== 2)
          throw new Error("moduleAt changed");
      }
      return source
        .replace(parse, "return text;")
        .replace(
          ask,
          `
          const text = take(own["apicity_" + name](...lead, ...places.flat()));
          globalThis.__apicityCapture(url, name, lead, blocks, text);
          return JSON.parse(text);`
        )
        .replace(
          tell,
          `
          tell(name, number) {
            own["apicity_" + name](number);
            globalThis.__apicityCapture(url, name, [number], [], null);
          },`
        );
    },
  };
}

function report(modules, errors, reason) {
  if (errors.length || reason === "interrupted") {
    throw new Error(`Incomplete capture: ${errors[0]?.stack ?? reason}`);
  }
  const files = modules.map((mod) => {
    const tests = Array.from(mod.children.allTests(), (test) => {
      const { state, errors } = test.result();
      const timeout = errors?.some((error) =>
        /^Test timed out in \d+ms/.test(error.message)
      );
      return { id: test.id, name: test.fullName, result: state, timeout };
    });
    const error =
      mod.errors()[0] ??
      Array.from(mod.children.allSuites()).flatMap((s) => s.errors())[0];
    if (error || !tests.length || tests.some((t) => t.result === "pending")) {
      throw new Error(
        `${mod.relativeModuleId}: ${error?.message ?? "incomplete"}`
      );
    }
    return { file: mod.relativeModuleId, tests };
  });
  fs.writeFileSync(
    path.join(work, strict ? "strict.json" : "fallback.json"),
    JSON.stringify(files)
  );
}

export default {
  ...base,
  envDir: false,
  plugins: [...base.plugins, scanTimeout, ...(strict ? [recorder()] : [])],
  test: {
    ...base.test,
    testTimeout: 120_000,
    hookTimeout: 120_000,
    provide: { capture: { work, strict } },
    env: { POLLY_MODE: "replay", TZ: "UTC" },
    setupFiles: [...base.test.setupFiles, "rust/suite/capture.setup.mjs"],
    reporters: [{ onTestRunEnd: report }],
  },
};

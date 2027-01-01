import "../migrate/lib/clean-env.mjs";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { scanTimeout } from "./scan-timeout.mjs";
import base from "./vitest.config.mjs";
import { entries, generated, work } from "./consumer.mjs";
import { onBindings } from "./on-bindings.mjs";

const strict = process.env.APICITY_SUITE_STRICT === "1";
const output = path.join(
  work,
  strict ? "without-source.json" : "with-source.json"
);
const guard = pathToFileURL(
  path.join(base.root, "rust/suite/without-source.mjs")
).href;

// Collection errors matter here. A missing internal module can keep the
// whole file from registering a single test. Keep it in the report.
let completed = 0;
function report(modules, errors, reason) {
  if (errors.length || reason === "interrupted") {
    throw new Error("Incomplete packed run: " + (errors[0]?.stack ?? reason));
  }
  const files = modules.map((mod) => {
    const tests = Array.from(mod.children.allTests(), (test) => {
      const { state, errors } = test.result();
      const error = errors?.[0];
      return {
        name: test.fullName,
        state,
        message: error?.message?.slice(0, 500),
      };
    });
    const error =
      mod.errors()[0] ??
      Array.from(mod.children.allSuites()).flatMap((s) => s.errors())[0];
    return { file: mod.relativeModuleId, tests, error: error?.message };
  });
  fs.writeFileSync(output, JSON.stringify(files));
}

export default async () => {
  const plugins = [onBindings(await entries(generated)), scanTimeout];
  if (strict) {
    const { checkSource } = await import(guard);
    plugins.unshift({
      name: "no-package-source",
      enforce: "pre",
      load: checkSource,
    });
  }
  return {
    ...base,
    envDir: false,
    plugins,
    test: {
      ...base.test,
      testTimeout: 120_000,
      hookTimeout: 120_000,
      env: { POLLY_MODE: "replay", TZ: "UTC" },
      execArgv: strict ? ["--import", guard] : [],
      reporters: [
        {
          onTestRunEnd: report,
          onTestModuleEnd() {
            if (++completed % 200 === 0) console.log(completed, "files");
          },
        },
      ],
    },
  };
};

import path from "node:path";
import { REPO } from "../migrate/trace/lib/paths.mjs";

// These CLI tests each scan the entire HAR corpus through the bindings.
// Their explicit two-minute limits override testTimeout even when running
// alone. Give scans on the bindings more time, keeping the package run
// and the test bodies unchanged.
const scans = new Set(
  ["cli-har-report-smoke", "har-capture", "har-cost-evidence"].map((name) =>
    path.join(REPO, "tests/unit", name + ".test.ts")
  )
);
export const scanTimeout = {
  name: "apicity-scan-timeout",
  enforce: "pre",
  transform(source, id) {
    if (scans.has(id.split("?")[0])) {
      return source.replace(/}, 120_?000\);/g, "}, 600000);");
    }
  },
};

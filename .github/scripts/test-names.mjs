// Run alongside Vitest's regular reporter. Only test names leave the runner.
import fs from "node:fs";

export default class TestNames {
  onTestRunEnd(modules, errors, reason) {
    if (errors.length || reason === "interrupted")
      throw new Error("Incomplete test run");
    const rows = modules.map((mod) => ({
      file: mod.relativeModuleId,
      tests: Array.from(mod.children.allTests(), (test) => ({
        name: test.fullName,
      })),
    }));
    fs.writeFileSync("test-names.json", JSON.stringify(rows));
  }
}

/**
 * The TypeScript test suite, on the JavaScript the Rust generator wrote:
 *
 *   npx vitest run --config rust/suite/vitest.config.mjs [file…]
 *
 * It needs the built packages (`pnpm run build`) and the generated bindings.
 */
import "../migrate/lib/clean-env.mjs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

import { onBindings } from "./on-bindings.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");

// Some tests run pnpm. The caller's `.npmrc` may name a variable that is gone
// now, which pnpm would warn about; and it is nothing a test should read.
process.env.NPM_CONFIG_USERCONFIG = os.devNull;

export default defineConfig({
  root: REPO,
  plugins: [onBindings()],
  test: {
    globals: true,
    environment: "node",
    include: ["tests/{integration,functional,unit}/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", "dist"],
    testTimeout: 30_000,
    fileParallelism: true,
    setupFiles: ["tests/integration-setup.ts"],
  },
});

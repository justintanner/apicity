// The suite's own config, with coverage switched to the per-test overlap
// provider over every source the suite can reach in-process: the packages'
// src trees and the repository scripts. No thresholds, no `changed` filter.
import base from "../../../tests/vitest.integration.ts";

export default {
  ...base,
  test: {
    ...base.test,
    setupFiles: [
      ...base.test.setupFiles,
      "scripts/lib/coverage-overlap/setup.mjs",
    ],
    coverage: {
      enabled: true,
      provider: "custom",
      customProviderModule: "scripts/lib/coverage-overlap/provider.mjs",
      include: [
        "packages/**/src/**/*.{ts,mts,cts,js,mjs,cjs}",
        "scripts/**/*.{ts,mts,cts,js,mjs,cjs}",
      ],
      exclude: [
        "**/node_modules/**",
        "**/dist/**",
        "tests/**",
        "scripts/lib/coverage-overlap/**",
      ],
      reporter: [],
      reportOnFailure: true,
      reportsDirectory:
        process.env.COVERAGE_OVERLAP_TMP ?? "coverage-overlap/.vitest",
    },
  },
};

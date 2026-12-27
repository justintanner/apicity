/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: [
      "tests/integration/**/*.test.{ts,tsx}",
      "tests/functional/**/*.test.{ts,tsx}",
      "tests/unit/**/*.test.{ts,tsx}",
    ],
    exclude: ["node_modules", "dist"],
    testTimeout: 30000,
    fileParallelism: true,
    setupFiles: ["tests/integration-setup.ts"],
    alias: {
      "@apicity/har": path.resolve(__dirname, "../packages/provider/har/src"),
      "@apicity/kimicoding/zod": path.resolve(
        __dirname,
        "../packages/provider/kimicoding/src/zod"
      ),
      "@apicity/kimicoding": path.resolve(
        __dirname,
        "../packages/provider/kimicoding/src"
      ),
      "@apicity/kie/zod": path.resolve(
        __dirname,
        "../packages/provider/kie/src/zod"
      ),
      "@apicity/kie": path.resolve(__dirname, "../packages/provider/kie/src"),
      "@apicity/zaicoding/zod": path.resolve(
        __dirname,
        "../packages/provider/zaicoding/src/zod"
      ),
      "@apicity/zaicoding": path.resolve(
        __dirname,
        "../packages/provider/zaicoding/src"
      ),
      "@apicity/xai/zod": path.resolve(
        __dirname,
        "../packages/provider/xai/src/zod"
      ),
      "@apicity/xai": path.resolve(__dirname, "../packages/provider/xai/src"),
      "@apicity/openai/zod": path.resolve(
        __dirname,
        "../packages/provider/openai/src/zod"
      ),
      "@apicity/openai": path.resolve(
        __dirname,
        "../packages/provider/openai/src"
      ),
      "@apicity/fal/zod": path.resolve(
        __dirname,
        "../packages/provider/fal/src/zod"
      ),
      "@apicity/fal": path.resolve(__dirname, "../packages/provider/fal/src"),
      "@apicity/fireworks/zod": path.resolve(
        __dirname,
        "../packages/provider/fireworks/src/zod"
      ),
      "@apicity/fireworks": path.resolve(
        __dirname,
        "../packages/provider/fireworks/src"
      ),
      "@apicity/anthropic/zod": path.resolve(
        __dirname,
        "../packages/provider/anthropic/src/zod"
      ),
      "@apicity/anthropic": path.resolve(
        __dirname,
        "../packages/provider/anthropic/src"
      ),
      "@apicity/alibaba/zod": path.resolve(
        __dirname,
        "../packages/provider/alibaba/src/zod"
      ),
      "@apicity/alibaba": path.resolve(
        __dirname,
        "../packages/provider/alibaba/src"
      ),
      "@apicity/binance/zod": path.resolve(
        __dirname,
        "../packages/provider/binance/src/zod"
      ),
      "@apicity/binance": path.resolve(
        __dirname,
        "../packages/provider/binance/src"
      ),
      "@apicity/dropbox/zod": path.resolve(
        __dirname,
        "../packages/provider/dropbox/src/zod"
      ),
      "@apicity/dropbox": path.resolve(
        __dirname,
        "../packages/provider/dropbox/src"
      ),
      "@apicity/openligadb/zod": path.resolve(
        __dirname,
        "../packages/provider/openligadb/src/zod"
      ),
      "@apicity/openligadb": path.resolve(
        __dirname,
        "../packages/provider/openligadb/src"
      ),
      "@apicity/openf1/zod": path.resolve(
        __dirname,
        "../packages/provider/openf1/src/zod"
      ),
      "@apicity/openf1": path.resolve(
        __dirname,
        "../packages/provider/openf1/src"
      ),
      "@apicity/endless/zod": path.resolve(
        __dirname,
        "../packages/provider/endless/src/zod"
      ),
      "@apicity/endless": path.resolve(
        __dirname,
        "../packages/provider/endless/src"
      ),
      "@apicity/tiktok-creative-center/zod": path.resolve(
        __dirname,
        "../packages/provider/tiktok-creative-center/src/zod"
      ),
      "@apicity/tiktok-creative-center": path.resolve(
        __dirname,
        "../packages/provider/tiktok-creative-center/src"
      ),
      "@apicity/omkar/zod": path.resolve(
        __dirname,
        "../packages/provider/omkar/src/zod"
      ),
      "@apicity/omkar": path.resolve(
        __dirname,
        "../packages/provider/omkar/src"
      ),
      "@apicity/nunchux/zod": path.resolve(
        __dirname,
        "../packages/provider/nunchux/src/zod"
      ),
      "@apicity/nunchux": path.resolve(
        __dirname,
        "../packages/provider/nunchux/src"
      ),
      "@apicity/wavespeed/zod": path.resolve(
        __dirname,
        "../packages/provider/wavespeed/src/zod"
      ),
      "@apicity/wavespeed": path.resolve(
        __dirname,
        "../packages/provider/wavespeed/src"
      ),
      "@apicity/agnes/zod": path.resolve(
        __dirname,
        "../packages/provider/agnes/src/zod"
      ),
      "@apicity/agnes": path.resolve(
        __dirname,
        "../packages/provider/agnes/src"
      ),
      "@apicity/bach/zod": path.resolve(
        __dirname,
        "../packages/provider/bach/src/zod"
      ),
      "@apicity/bach": path.resolve(__dirname, "../packages/provider/bach/src"),
      "@apicity/firecrawl/zod": path.resolve(
        __dirname,
        "../packages/provider/firecrawl/src/zod"
      ),
      "@apicity/firecrawl": path.resolve(
        __dirname,
        "../packages/provider/firecrawl/src"
      ),
      "@apicity/flow2api/zod": path.resolve(
        __dirname,
        "../packages/provider/flow2api/src/zod"
      ),
      "@apicity/flow2api": path.resolve(
        __dirname,
        "../packages/provider/flow2api/src"
      ),
      "@apicity/s3/zod": path.resolve(
        __dirname,
        "../packages/provider/s3/src/zod"
      ),
      "@apicity/s3": path.resolve(__dirname, "../packages/provider/s3/src"),
      "@apicity/b2/zod": path.resolve(
        __dirname,
        "../packages/provider/b2/src/zod"
      ),
      "@apicity/b2": path.resolve(__dirname, "../packages/provider/b2/src"),
      "@apicity/google/zod": path.resolve(
        __dirname,
        "../packages/provider/google/src/zod"
      ),
      "@apicity/google": path.resolve(
        __dirname,
        "../packages/provider/google/src"
      ),
      "@apicity/googleflow/zod": path.resolve(
        __dirname,
        "../packages/provider/googleflow/src/zod"
      ),
      "@apicity/googleflow": path.resolve(
        __dirname,
        "../packages/provider/googleflow/src"
      ),
      "@apicity/free-media-upload/zod": path.resolve(
        __dirname,
        "../packages/provider/free-media-upload/src/zod"
      ),
      "@apicity/free-media-upload": path.resolve(
        __dirname,
        "../packages/provider/free-media-upload/src"
      ),
      "@apicity/elevenlabs/zod": path.resolve(
        __dirname,
        "../packages/provider/elevenlabs/src/zod"
      ),
      "@apicity/elevenlabs": path.resolve(
        __dirname,
        "../packages/provider/elevenlabs/src"
      ),
      "@apicity/x/zod": path.resolve(
        __dirname,
        "../packages/provider/x/src/zod"
      ),
      "@apicity/x": path.resolve(__dirname, "../packages/provider/x/src"),
      "@apicity/meta/zod": path.resolve(
        __dirname,
        "../packages/provider/meta/src/zod"
      ),
      "@apicity/meta": path.resolve(__dirname, "../packages/provider/meta/src"),
      "@apicity/polymarket/zod": path.resolve(
        __dirname,
        "../packages/provider/polymarket/src/zod"
      ),
      "@apicity/polymarket": path.resolve(
        __dirname,
        "../packages/provider/polymarket/src"
      ),
      "@apicity/cost": path.resolve(__dirname, "../packages/provider/cost/src"),
      "@apicity/youtube/zod": path.resolve(
        __dirname,
        "../packages/provider/youtube/src/zod"
      ),
      "@apicity/youtube": path.resolve(
        __dirname,
        "../packages/provider/youtube/src"
      ),
      "@apicity/telegram/zod": path.resolve(
        __dirname,
        "../packages/provider/telegram/src/zod"
      ),
      "@apicity/telegram": path.resolve(
        __dirname,
        "../packages/provider/telegram/src"
      ),
      "@apicity/thesportsdb/zod": path.resolve(
        __dirname,
        "../packages/provider/thesportsdb/src/zod"
      ),
      "@apicity/thesportsdb": path.resolve(
        __dirname,
        "../packages/provider/thesportsdb/src"
      ),
      "@apicity/dolthub/zod": path.resolve(
        __dirname,
        "../packages/provider/dolthub/src/zod"
      ),
      "@apicity/dolthub": path.resolve(
        __dirname,
        "../packages/provider/dolthub/src"
      ),
      "@apicity/simplefunctions/zod": path.resolve(
        __dirname,
        "../packages/provider/simplefunctions/src/zod"
      ),
      "@apicity/simplefunctions": path.resolve(
        __dirname,
        "../packages/provider/simplefunctions/src"
      ),
      "@apicity/machgen/zod": path.resolve(
        __dirname,
        "../packages/provider/machgen/src/zod"
      ),
      "@apicity/machgen": path.resolve(
        __dirname,
        "../packages/provider/machgen/src"
      ),
      "@apicity/quo/zod": path.resolve(
        __dirname,
        "../packages/provider/quo/src/zod"
      ),
      "@apicity/quo": path.resolve(__dirname, "../packages/provider/quo/src"),
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      // Scope the shared coverage gate to branch changes so stale provider
      // baselines do not block unrelated implementation work.
      include: ["packages/provider/*/src/**/*"],
      changed: process.env.APICITY_COVERAGE_BASE ?? "origin/main",
      exclude: ["node_modules", "dist", "tests"],
      thresholds: {
        "packages/provider/fireworks/src/sse.ts": {
          lines: 100,
          functions: 100,
          branches: 100,
          statements: 100,
        },
      },
    },
  },
});

/**
 * README.md and CONTRIBUTING.md once named Node 18, Cloudflare Workers, Deno
 * and Bun while CI ran only Node 22 (ac-qqn00p). `check:runtimes` now runs the
 * packages on each of them; this ties the names, versions and `engines` to it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  REPO_ROOT,
  readProviderNames,
} from "../../scripts/lib/provider-inventory.mjs";
import {
  KNOWN_GAPS,
  NODEJS_COMPAT_DEFAULT_DATE,
  NODE_BUILTIN_PACKAGES,
  RUNTIMES,
} from "../../scripts/lib/runtimes.mjs";

function read(file: string): string {
  return readFileSync(path.join(REPO_ROOT, file), "utf8");
}

function nodeEngine(dir: string): string {
  const manifest = JSON.parse(read(`${dir}/package.json`)) as {
    engines: { node: string };
  };
  return manifest.engines.node;
}

describe("supported runtimes", () => {
  it("runs the oldest Node every engines field allows", () => {
    const providers = readProviderNames().map((name) =>
      nodeEngine(`packages/provider/${name}`)
    );

    expect([...new Set(providers)]).toEqual([`>=${RUNTIMES.node18.version}`]);
    expect(nodeEngine("packages/cli")).toBe(`>=${RUNTIMES.node20.version}`);
  });

  it("is a CI step", () => {
    expect(read(".github/workflows/ci.yml")).toContain(
      "run: pnpm run check:runtimes\n"
    );
  });

  for (const file of ["README.md", "CONTRIBUTING.md"]) {
    it(`is what ${file} names, with a link to the gaps`, () => {
      const text = read(file).replace(/\s+/g, " ");

      expect(text).toMatch(/Node 18\+, Cloudflare Workers, Deno(,| and) Bun/);
      expect(text).toMatch(/Node\.js 20 or newer/);
      expect(text).toContain("(docs/runtimes.md#known-gaps)");
    });
  }

  it("has its versions and gaps in docs/runtimes.md", () => {
    const doc = read("docs/runtimes.md");

    for (const { version } of Object.values(RUNTIMES)) {
      expect(doc).toContain(version);
    }
    expect(doc).toContain(NODEJS_COMPAT_DEFAULT_DATE);
    for (const name of NODE_BUILTIN_PACKAGES) {
      expect(doc).toContain(`\`${name.replace("@apicity/", "")}\``);
    }
    expect(Object.keys(KNOWN_GAPS)).toEqual(Object.keys(RUNTIMES));
  });
});

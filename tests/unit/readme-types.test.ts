import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkReadmeTypes,
  composeModules,
  extractTypeScriptBlocks,
  readmeTypeDocuments,
  UNCHECKED_DOCUMENTS,
} from "../../scripts/lib/readme-types.mjs";
import { REPO_ROOT } from "../../scripts/lib/provider-inventory.mjs";

/**
 * `pnpm run check:readme-types` turns README blocks into modules and
 * type-checks them against provider source (`ac-1d2qnp`). This file holds
 * the composition rules on synthetic Markdown, and the end-to-end cases
 * compile synthetic READMEs against the real youtube factory: its options
 * schema has `accessToken` and no `apiKey`, the Quick Start regression
 * `ac-qcm9g1` fixed by hand.
 */

const fence = (code: string, language = "typescript"): string =>
  ["```" + language, code, "```"].join("\n");

const QUICK_START = [
  'import { createYouTube } from "@apicity/youtube";',
  "",
  "const youtube = createYouTube({ accessToken: process.env.TOKEN! });",
].join("\n");

const readme = (...sections: Array<[string, ...string[]]>): string =>
  ["# @apicity/example", "", "## Quick Start", "", fence(QUICK_START)]
    .concat(
      sections.flatMap(([heading, ...blocks]) => [
        "",
        `## ${heading}`,
        "",
        ...blocks.flatMap((block) => [fence(block), ""]),
      ])
    )
    .join("\n");

describe("composeModules", () => {
  it("hoists a nested block's declare statements to the top level", () => {
    const [, flow] = composeModules(
      "README.md",
      readme(["Flow", "declare const url: string;\nconst a = url;"])
    ).modules;
    expect(flow.text.startsWith("declare const url: string;\n")).toBe(true);
    expect(flow.text).toContain("{\n\nconst a = url;\n}");
    const declareLine = flow.text.split("\n").indexOf("const a = url;") - 1;
    expect(flow.origins[0]).toBe(flow.origins[declareLine]);
  });
});

// Tracked regular files only: `-s` prints `<mode> <object> <stage>\t<path>`,
// and a symlink (mode 120000) can point outside the checkout. `git ls-files`
// keeps the untracked plans/ tree out.
function trackedMarkdown(): string[] {
  return execFileSync(
    "git",
    ["ls-files", "-s", "-z", "--", "*.md", ":(exclude)rust/"],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
    }
  )
    .split("\0")
    .filter((entry) => entry.startsWith("100"))
    .map((entry) => entry.slice(entry.indexOf("\t") + 1));
}

const checkedBlocks = (document: string): number =>
  extractTypeScriptBlocks(
    fs.readFileSync(path.join(REPO_ROOT, document), "utf8")
  ).length;

describe("documents and module paths", () => {
  it("covers or lists every tracked Markdown file with a checked block outside rust/", () => {
    const covered = new Set(readmeTypeDocuments());
    const unchecked = Object.keys(UNCHECKED_DOCUMENTS);
    const unclassified = trackedMarkdown().filter(
      (document) =>
        !covered.has(document) &&
        !unchecked.includes(document) &&
        checkedBlocks(document) > 0
    );
    expect(unclassified).toEqual([]);
    for (const document of unchecked) {
      expect(covered.has(document), document).toBe(false);
      expect(checkedBlocks(document), document).toBeGreaterThan(0);
    }
  });
});

describe("checkReadmeTypes", () => {
  it("reports each failing sample once, against its README line", () => {
    const documents = [
      {
        path: "ok.md",
        text: readme(
          [
            "API Reference",
            "const res = await youtube.channels.list({ /* ... */ });",
          ],
          ["Flow", "const id = 1;", "console.log(id);"]
        ),
      },
      {
        path: "option.md",
        text: readme().replace(
          "accessToken: process.env.TOKEN!",
          "apiKey: process.env.KEY!"
        ),
      },
      {
        path: "path.md",
        text: readme([
          "API Reference",
          "const res = await youtube.v3.channels.list({ /* ... */ });",
        ]),
      },
      {
        path: "scope.md",
        text: readme(
          ["API Reference", "const a = 1;", "console.log(a);"],
          ["Other", "console.log(a);"]
        ),
      },
    ];
    const { blocks, problems } = checkReadmeTypes({ documents });
    expect(blocks).toBe(11);
    const found = problems.map(
      (p) => `${p.document}:${p.line} TS${p.code} ${p.source.trim()}`
    );
    expect(found).toEqual([
      "option.md:8 TS2353 const youtube = createYouTube({ apiKey: process.env.KEY! });",
      "path.md:14 TS2339 const res = await youtube.v3.channels.list({ /* ... */ });",
      "scope.md:18 TS2304 console.log(a);",
      "scope.md:25 TS2304 console.log(a);",
    ]);
  }, 60_000);
});

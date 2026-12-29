import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Har } from "@apicity/har";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const BASELINE = "tests/unit/retired-input-images.txt";

// Old commit URLs predate the move to legacy/ (ac-jq2uia). Upload hosts
// sometimes prefix a file name with an id and an underscore.
const IMAGE =
  /(?:\b|_)(?:cat[12]\.jpg|man\.jpg|charsheet\.png|beach\.png|studio-bg\.jpg)\b/i;
const LEGACY = /\bfixtures(?:[/\\]+|["'`]\s*,\s*["'`])legacy(?=[/\\"'`]|$)/i;

function namesRetiredImage(text: string): boolean {
  const decoded = text.replace(/%2f/gi, "/");
  return IMAGE.test(decoded) || LEGACY.test(decoded);
}

// A helper such as CHARSHEET_URL can hide the name from the integration
// file. Only requests identify inputs. A response can name an output.
function requestNamesRetiredImage(text: string): boolean {
  const har = JSON.parse(text) as Har;
  return har.log.entries.some(({ request }) =>
    namesRetiredImage(JSON.stringify(request))
  );
}

function matchingFiles(
  dir: string,
  matches: (text: string) => boolean,
  suffix = ""
): string[] {
  const files = readdirSync(path.resolve(import.meta.dirname, dir), {
    recursive: true,
    withFileTypes: true,
  });
  return files
    .filter((file) => file.isFile() && file.name.endsWith(suffix))
    .map((file) => path.join(file.parentPath, file.name))
    .filter((file) => matches(readFileSync(file, "utf8")))
    .map((file) => path.relative(ROOT, file).split(path.sep).join("/"));
}

describe("retired input images", () => {
  it("allows only the remaining legacy tests and recorded requests", () => {
    const baseline = readFileSync(path.join(ROOT, BASELINE), "utf8")
      .split(/\r?\n/)
      .filter(Boolean);
    const actual = [
      ...matchingFiles("../integration", namesRetiredImage),
      ...matchingFiles("../recordings", requestNamesRetiredImage, ".har"),
    ];
    expect(
      actual.sort(),
      "Use tests/street-scene-helpers.ts for new image inputs. " +
        `Remove stale paths from ${BASELINE} after migrating a test`
    ).toEqual(baseline);
  });

  it.each([
    "https://raw.githubusercontent.com/owner/repo/old-sha/tests/fixtures/cat1.jpg",
    "https://cdn.example/id_cat2.jpg?size=small",
    "https%3A%2F%2Fcdn.example%2Fcat1.jpg",
    "man.jpg",
    "charsheet.png",
    "beach.png",
    "studio-bg.jpg",
    "tests/fixtures/legacy/other.png",
    'path.join("fixtures", "legacy", file)',
  ])("recognizes %s", (text) => {
    expect(namesRetiredImage(text)).toBe(true);
  });

  it("allows street stills and unrelated names", () => {
    expect(namesRetiredImage("tests/fixtures/stills/soi-wires.jpg")).toBe(
      false
    );
    expect(namesRetiredImage("human.jpg")).toBe(false);
  });

  it("checks every request and ignores response-only matches", () => {
    const first = { request: {}, response: { url: "cat1.jpg" } };
    const recording = (...entries: unknown[]) =>
      JSON.stringify({ log: { entries } });
    expect(requestNamesRetiredImage(recording(first))).toBe(false);
    const text = '{"image":"https://cdn.example/charsheet.png"}';
    const second = { request: { postData: { text } } };
    expect(requestNamesRetiredImage(recording(first, second))).toBe(true);
  });
});

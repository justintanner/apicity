import { describe, expect, it } from "vitest";
import {
  classifyChangedFiles,
  detectProviderForChangedFile,
  normalizeProjectPath,
} from "../../scripts/lib/affected-provider-tests.mjs";

const providers = [
  "anthropic",
  "free-media-upload",
  "google",
  "googleflow",
  "kie",
  "openai",
  "x",
  "xai",
];

describe("normalizeProjectPath", () => {
  it("normalizes dot-prefixed and Windows-style paths", () => {
    expect(
      normalizeProjectPath(".\\packages\\provider\\openai\\src\\openai.ts")
    ).toBe("packages/provider/openai/src/openai.ts");
    expect(
      normalizeProjectPath(" ./tests\\integration\\xai-image.test.ts ")
    ).toBe("tests/integration/xai-image.test.ts");
  });

  it("trims blank changed paths to empty strings", () => {
    expect(normalizeProjectPath("")).toBe("");
    expect(normalizeProjectPath("   \t  ")).toBe("");
  });
});

describe("detectProviderForChangedFile", () => {
  it("maps provider recording directories", () => {
    expect(
      detectProviderForChangedFile(
        "tests/recordings/openai_3991279299/chat-hello/recording.har",
        providers
      )
    ).toBe("openai");
    expect(
      detectProviderForChangedFile(
        "tests/recordings/google-flow_3038927025/contracts/recording.har",
        providers
      )
    ).toBe("googleflow");
    expect(
      detectProviderForChangedFile(
        "tests/recordings/xai_3038927025/image/recording.har",
        providers
      )
    ).toBe("xai");
    expect(
      detectProviderForChangedFile(
        "tests/recordings/free-media-upload_3991279299/upload/recording.har",
        providers
      )
    ).toBe("free-media-upload");
  });
});

describe("classifyChangedFiles", () => {
  it("scopes a nested unit test edit to its provider", () => {
    expect(
      classifyChangedFiles(["tests/unit/kie/validate.test.ts"], providers)
    ).toEqual({
      mode: "providers",
      providers: ["kie"],
      fullReasons: [],
    });
  });

  it("preserves scoped providers when ambiguous files require full mode", () => {
    expect(
      classifyChangedFiles(
        [
          "packages/provider/openai/src/openai.ts",
          "packages/provider/x-tools/src/index.ts",
          "tests/integration/xylophone.test.ts",
        ],
        providers
      )
    ).toEqual({
      mode: "full",
      providers: ["openai"],
      fullReasons: [
        "packages/provider/x-tools/src/index.ts",
        "tests/integration/xylophone.test.ts",
      ],
    });
  });

  it("ignores blank changed paths", () => {
    expect(
      classifyChangedFiles(
        ["", "   ", "\t", "./packages/provider/openai/src/openai.ts"],
        providers
      )
    ).toEqual({
      mode: "providers",
      providers: ["openai"],
      fullReasons: [],
    });
  });
});

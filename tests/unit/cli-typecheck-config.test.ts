import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// ac-avdkwk: `tsc -p packages/cli/tsconfig.json` read @apicity/har through its
// package `types` entry, dist/src/index.d.ts, so `pnpm run typecheck` failed
// with TS2307 on a new checkout until something built that package. These cases
// read configs and resolve modules only, so they hold with or without dist/.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const cliDir = path.join(repoRoot, "packages/cli");
const providerDir = path.join(repoRoot, "packages/provider");

function loadConfig(name: string): ts.ParsedCommandLine {
  const file = path.join(cliDir, name);
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
  expect(error).toBeUndefined();
  const parsed = ts.parseJsonConfigFileContent(
    config,
    ts.sys,
    cliDir,
    undefined,
    file
  );
  expect(parsed.errors).toEqual([]);
  return parsed;
}

/** Every `@apicity/*` specifier the CLI source imports, with its importer. */
function workspaceImports(): { importer: string; specifier: string }[] {
  const srcDir = path.join(cliDir, "src");
  return readdirSync(srcDir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts"))
    .flatMap((file) => {
      const importer = path.join(srcDir, file);
      const { importedFiles } = ts.preProcessFile(
        readFileSync(importer, "utf8")
      );
      return importedFiles
        .filter(({ fileName }) => fileName.startsWith("@apicity/"))
        .map(({ fileName }) => ({ importer, specifier: fileName }));
    });
}

describe("CLI typecheck config", () => {
  it("resolves every workspace import to source, never to dist", () => {
    const { options } = loadConfig("tsconfig.json");
    const imports = workspaceImports();
    expect(imports.map(({ specifier }) => specifier)).toContain("@apicity/har");

    for (const { importer, specifier } of imports) {
      const { resolvedModule } = ts.resolveModuleName(
        specifier,
        importer,
        options,
        ts.sys
      );
      expect(
        resolvedModule?.resolvedFileName,
        `${specifier} from ${importer}`
      ).toBe(
        path.join(
          providerDir,
          specifier.slice("@apicity/".length),
          "src/index.ts"
        )
      );
    }
  });

  it("checks the files the build compiles, as strictly, without emitting", () => {
    const typecheck = loadConfig("tsconfig.json");
    const build = loadConfig("tsconfig.build.json");

    expect(typecheck.options.noEmit).toBe(true);
    expect(typecheck.options.strict).toBe(true);
    expect(typecheck.options.lib).toEqual(build.options.lib);
    expect([...typecheck.fileNames].sort()).toEqual(
      [...build.fileNames].sort()
    );
  });

  it("builds against the packages' own declarations", () => {
    const { options } = loadConfig("tsconfig.build.json");
    const pkg = JSON.parse(
      readFileSync(path.join(cliDir, "package.json"), "utf8")
    ) as { scripts: { build: string } };

    expect(pkg.scripts.build).toMatch(/^tsc -p tsconfig\.build\.json /);
    expect(options.noEmit).toBeUndefined();
    expect(options.paths).toBeUndefined();
    expect(options.rootDir).toBe(cliDir);
  });
});

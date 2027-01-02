// Like check:packed-types, install actual tarballs and link the lockfile's
// copies of their external dependencies. Never run package lifecycle scripts.
import "../migrate/lib/clean-env.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { linkDependency } from "../../scripts/lib/packed-packages.mjs";
import { REPO } from "../migrate/trace/lib/paths.mjs";
import {
  counts,
  entries,
  generated,
  installed,
  manifest,
  names,
  packages,
  work,
} from "./consumer.mjs";

const bindings = path.join(REPO, "rust/bindings/js");
const { version, dependencies, engines, sideEffects, imports } =
  manifest(bindings);
const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { "copy-core": { type: "boolean" } },
});
const local = values["copy-core"];
const core = "@apicity/core";
const copy = (from, to) => fs.cpSync(from, to, { recursive: true });

// Keep the generator's conditions and their order. Only the directory of
// each target changes when splitting @apicity/rust-bindings into packages.
function importsFor(dirs) {
  const result = {};
  for (const [key, choices] of Object.entries(imports)) {
    const dir = choices.default.split("/")[1];
    if (!Object.hasOwn(dirs, dir)) continue;
    result[key] = Object.fromEntries(
      Object.entries(choices).map(([condition, file]) => [
        condition,
        file.replace(`./${dir}/`, dirs[dir]),
      ])
    );
  }
  return result;
}

function layout(name, pkg) {
  const dirs = { [name]: "./dist/src/" };
  if (local) dirs.runtime = "./dist/runtime/";
  const imports = importsFor(dirs);
  return {
    ...pkg,
    ...(Object.keys(imports).length && { imports }),
    dependencies: {
      ...pkg.dependencies,
      ...(local ? dependencies : { [core]: version }),
    },
  };
}

function writeManifest(dir, fields) {
  fs.mkdirSync(dir, { recursive: true });
  // npm 10 skips its private check on --dry-run. Refuse there too.
  const scripts = {
    prepublishOnly: `node -e "if (require('./package.json').private) throw Error('private: true')"`,
  };
  const json = { ...fields, private: true, scripts, publishConfig: undefined };
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(json, null, 2) + "\n"
  );
}

function stage(name, dir, reference) {
  if (name === "core") {
    copy(path.join(bindings, "runtime"), dir);
    writeManifest(dir, {
      name: core,
      version,
      type: "module",
      engines,
      sideEffects,
      dependencies,
      imports: importsFor({ runtime: "./" }),
      exports: {
        ".": { types: "./core.d.ts", import: "./core.js" },
        "./*.js": "./*.js",
      },
    });
    return;
  }
  const original = path.join(REPO, "packages/provider", name);
  const pkg = manifest(original);
  for (const leaf of ["README.md", "LICENSE", "bin"]) {
    const source = path.join(original, leaf);
    if (fs.existsSync(source)) copy(source, path.join(dir, leaf));
  }
  if (reference) {
    copy(path.join(original, "dist"), path.join(dir, "dist"));
  } else {
    const dist = path.join(dir, "dist/src");
    copy(path.join(bindings, name), dist);
    if (local) {
      copy(path.join(bindings, "runtime"), path.join(dir, "dist/runtime"));
    } else {
      for (const file of fs.globSync("**/*.{js,ts}", { cwd: dist })) {
        const dest = path.join(dist, file);
        const source = fs.readFileSync(dest, "utf8");
        const linked = source.replaceAll('"../runtime/', '"' + core + "/");
        if (linked !== source) fs.writeFileSync(dest, linked);
      }
    }
    // The paygate-bin wrapper and argument parser stay JavaScript. Give
    // them the generated library's public exports in place of its internals.
    if (name === "cost") {
      const file = "dist/src/paygate-cli.js";
      const cli = fs.readFileSync(path.join(original, file), "utf8");
      fs.writeFileSync(
        path.join(dir, file),
        cli.replace(/from "\.\/[^"]+"/g, 'from "./index.js"')
      );
    }
  }
  writeManifest(dir, reference ? pkg : layout(name, pkg));
}

function pack(dir, list) {
  writeManifest(dir, { type: "module" });
  fs.writeFileSync(
    path.join(dir, "resolve.mjs"),
    "export const resolve = import.meta.resolve;\n"
  );
  const tarballs = path.join(dir, "tarballs");
  fs.mkdirSync(tarballs);
  const dirs = list.map((name) => {
    const source = path.join(dir, "stage", name);
    stage(name, source, dir === packages);
    return source;
  });
  execFileSync(
    "npm",
    [
      "pack",
      "--offline",
      "--ignore-scripts",
      "--silent",
      "--pack-destination",
      tarballs,
      ...dirs,
    ],
    {
      cwd: dir,
      env: { ...process.env, NPM_CONFIG_USERCONFIG: os.devNull },
    }
  );
  assert.equal(fs.readdirSync(tarballs).length, list.length);
  const external = new Set();
  for (const source of dirs) {
    const pkg = manifest(source);
    const name = path.basename(source);
    const target = installed(dir, name);
    fs.mkdirSync(target, { recursive: true });
    const archive = path.join(
      tarballs,
      "apicity-" + name + "-" + pkg.version + ".tgz"
    );
    execFileSync("tar", [
      "-xzf",
      archive,
      "-C",
      target,
      "--strip-components=1",
    ]);
    const packed = manifest(target);
    assert.equal(packed.private, true);
    assert.equal(packed.name, "@apicity/" + name);
    for (const file of Object.values(packed.bin ?? {})) {
      fs.accessSync(path.join(target, file), fs.constants.X_OK);
    }
    for (const dep of Object.keys(packed.dependencies ?? {})) {
      if (dep !== core) external.add(dep);
    }
  }
  for (const dep of external) linkDependency(dir, dep);
  console.log(path.relative(REPO, dir), list.length, "tarballs");
}

fs.rmSync(work, { recursive: true, force: true });
pack(packages, names);
pack(generated, local ? names : [...names, "core"]);
const reference = await entries(packages);
const candidate = await entries(generated);
assert.deepEqual([...candidate.keys()], [...reference.keys()]);
const mismatches = [];
for (const name of names) {
  const pkg = manifest(installed(packages, name));
  const other = manifest(installed(generated, name));
  const expected = layout(name, pkg);
  if (!isDeepStrictEqual(other, expected)) mismatches.push(name);
}
console.log(reference.size, "entry points per consumer");
if (mismatches.length) console.error("Manifest differences:", mismatches);
counts("pack", { "manifest.mismatched": mismatches.length });

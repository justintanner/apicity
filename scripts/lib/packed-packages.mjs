/**
 * Pack workspace packages and unpack the tarballs into a scratch
 * `node_modules`, so a check sees the files a consumer installs. Shared by
 * `check:packed-types` and `check:runtimes`. Both need a built `dist/`.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { REPO_ROOT, readProviderNames } from "./provider-inventory.mjs";

const execFileAsync = promisify(execFile);
const PACK_CONCURRENCY = 6;

/** Every provider directory, relative to the repository root. */
export function providerDirs() {
  return readProviderNames().map((name) =>
    path.join("packages", "provider", name)
  );
}

/** Every `exports` key as an import specifier (`"."` is the bare name). */
function exportSpecifiers(manifest) {
  const keys = manifest.exports ? Object.keys(manifest.exports) : ["."];
  return keys.map((key) =>
    key === "." ? manifest.name : `${manifest.name}${key.slice(1)}`
  );
}

async function packAll(dirs, destination) {
  const queue = [...dirs];
  const workers = Array.from({ length: PACK_CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const dir = queue.shift();
      await execFileAsync("pnpm", ["pack", "--pack-destination", destination], {
        cwd: path.join(REPO_ROOT, dir),
      });
    }
  });
  await Promise.all(workers);
}

/** Link a package of the repository's own `node_modules`; no network. */
export function linkDependency(work, name) {
  const source = path.join(REPO_ROOT, "node_modules", name);
  if (!fs.existsSync(source)) {
    throw new Error(`dependency ${name} is not installed at the root`);
  }
  const target = path.join(work, "node_modules", name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.symlinkSync(source, target, "dir");
}

/**
 * Pack `dirs` and unpack them into `work/node_modules`, with their runtime
 * dependencies linked. Returns the unpacked manifests and every entry point.
 */
export async function installPacked(dirs, work, preinstalled = []) {
  const unbuilt = dirs.filter(
    (dir) => !fs.existsSync(path.join(REPO_ROOT, dir, "dist", "src"))
  );
  if (unbuilt.length > 0) {
    throw new Error(
      `no dist/ for ${unbuilt.join(", ")}; run pnpm run build first`
    );
  }

  const tarballs = path.join(work, "tarballs");
  fs.mkdirSync(tarballs);
  await packAll(dirs, tarballs);
  const packed = fs.readdirSync(tarballs).filter((f) => f.endsWith(".tgz"));
  if (packed.length !== dirs.length) {
    throw new Error(
      `packed ${packed.length} tarballs for ${dirs.length} packages`
    );
  }

  const manifests = [];
  for (const [index, tarball] of packed.entries()) {
    const stage = path.join(work, "stage", String(index));
    fs.mkdirSync(stage, { recursive: true });
    await execFileAsync("tar", [
      "-xzf",
      path.join(tarballs, tarball),
      "-C",
      stage,
      "--strip-components=1",
    ]);
    const manifest = JSON.parse(
      fs.readFileSync(path.join(stage, "package.json"), "utf8")
    );
    const target = path.join(work, "node_modules", manifest.name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(stage, target);
    manifests.push(manifest);
  }

  const own = new Set([...preinstalled, ...manifests.map((pkg) => pkg.name)]);
  const dependencies = new Set(
    manifests.flatMap((manifest) => Object.keys(manifest.dependencies ?? {}))
  );
  for (const name of dependencies) {
    if (!own.has(name)) linkDependency(work, name);
  }
  return { manifests, specifiers: manifests.flatMap(exportSpecifiers) };
}

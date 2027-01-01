// Reads rust/spec/providers/<provider>.json, the declarative spec extracted
// from the TypeScript providers. The tracer needs three things from it: which
// export is the factory, which environment variables carry credentials, and
// which function of the provider tree each catalog endpoint is.
import fs from "node:fs";
import path from "node:path";

import { SPEC_DIR } from "./paths.mjs";

function readSpecFile(file) {
  return JSON.parse(fs.readFileSync(path.join(SPEC_DIR, file), "utf8"));
}

/** Every provider spec, sorted by provider name. */
export function readProviderSpecs() {
  return fs
    .readdirSync(SPEC_DIR)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map(readSpecFile);
}

/** What a shim needs: the package to stand in for and its factory export. */
export function shimTargets(specs) {
  return specs.map((spec) => ({
    provider: spec.provider,
    package: spec.package,
    factory: spec.factory,
  }));
}

/** Every environment variable a provider reads a credential or setting from. */
export function credentialEnvNames(specs) {
  const names = new Set();
  for (const spec of specs) {
    if (spec.envVar) names.add(spec.envVar);
    for (const name of spec.extraEnvVars ?? []) names.add(name);
    for (const name of spec.settingsEnvVars ?? []) names.add(name);
  }
  return [...names].sort();
}

function endpointKey(record) {
  return `${record.method} ${record.dotPath}`;
}

/**
 * Catalog endpoints by the access path of their function. Two records under
 * one access path are the same function serving two catalog rows: the first
 * is the endpoint a call is given, the rest are listed as collisions.
 */
function endpointsByAccessPath(spec) {
  const byPath = new Map();
  for (const record of spec.endpoints) {
    if (typeof record.accessPath !== "string") continue;
    const list = byPath.get(record.accessPath) ?? [];
    list.push({ method: record.method, dotPath: record.dotPath });
    byPath.set(record.accessPath, list);
  }
  return byPath;
}

/** Catalog endpoints by `dotPath`: one entry per method that has it. */
function endpointsByDotPath(spec) {
  const byPath = new Map();
  for (const record of spec.endpoints) {
    const list = byPath.get(record.dotPath) ?? [];
    list.push({ method: record.method, dotPath: record.dotPath });
    byPath.set(record.dotPath, list);
  }
  return byPath;
}

/** For every alias node of the tree, the first path its function sits at. */
function firstPaths(spec) {
  const same = new Map();
  for (const node of spec.tree ?? []) {
    if (typeof node.same === "string") same.set(node.path, node.same);
  }
  return same;
}

/** The tree paths that hold a function. */
function callablePaths(spec) {
  const paths = new Set();
  for (const node of spec.tree ?? []) if (node.callable) paths.add(node.path);
  return paths;
}

/** What the merge step needs to turn an access path into an endpoint. */
export function endpointIndex(spec) {
  const byAccessPath = endpointsByAccessPath(spec);
  const collisions = [];
  for (const [accessPath, records] of byAccessPath) {
    if (records.length < 2) continue;
    collisions.push({
      provider: spec.provider,
      accessPath,
      endpoints: records.map(endpointKey),
    });
  }
  return {
    provider: spec.provider,
    byAccessPath,
    byDotPath: endpointsByDotPath(spec),
    same: firstPaths(spec),
    callable: callablePaths(spec),
    collisions,
  };
}

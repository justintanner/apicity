// Which catalog endpoint a traced function is.
//
// A call is recorded under the first path its function sits at in the
// provider tree, the same path the spec gives an endpoint as `accessPath`.
// So the lookup is direct. A path that is not an endpoint's is looked up
// among the tree nodes, where `same` names the first path of an alias.
//
// What is left is a function the catalog has no row for. Such a call gets
// `endpoint: null`, and one of two hints when there is one to give:
//
//   - `variantOf`: one of its paths, with one `stream` segment removed, is
//     an endpoint (`post.stream.v1.messages` is the stream variant of
//     `POST v1.messages`);
//   - `legacyOf`: one of its paths is the `dotPath` of exactly one catalog
//     endpoint. Some providers keep an older namespace without the method
//     root (`fal.v1.queue.status`) next to the catalog's function
//     (`fal.get.v1.queue.status`): two function objects for one endpoint.
import { endpointIndex } from "./specs.mjs";

/** How a call's function relates to the catalog. */
export const KIND = {
  /** Its access path is an endpoint's. */
  endpoint: "endpoint",
  /** An alias node of the tree whose `same` is an endpoint's access path. */
  alias: "alias",
  /** No endpoint, but the stream variant of one. */
  variant: "variant",
  /** No endpoint, but an older spelling of exactly one. */
  legacy: "legacy",
  /** A function of the spec's tree that no catalog row names. */
  helper: "helper",
  /** A function the spec's tree does not have at all. */
  unknown: "unknown",
};

/** The endpoint at `path`, directly or through an alias node. */
function lookUp(index, path) {
  const direct = index.byAccessPath.get(path);
  if (direct) return { endpoint: direct[0], kind: KIND.endpoint };
  const first = index.same.get(path);
  const aliased =
    first === undefined ? undefined : index.byAccessPath.get(first);
  if (aliased) return { endpoint: aliased[0], kind: KIND.alias };
  return undefined;
}

/** `path` once for each `stream` segment, with that segment removed. */
function withoutOneStream(path) {
  const segments = path.split(".");
  const results = [];
  segments.forEach((segment, at) => {
    if (segment !== "stream") return;
    results.push(
      [...segments.slice(0, at), ...segments.slice(at + 1)].join(".")
    );
  });
  return results;
}

/** Every path the function is known by: the worker's, then the spec's. */
function knownPaths(index, accessPath, paths) {
  const known = new Set([accessPath, ...paths]);
  for (const [alias, first] of index.same) {
    if (known.has(first)) known.add(alias);
  }
  return [...known];
}

/** The endpoint a function is the stream variant of, if any. */
function streamSibling(index, paths) {
  for (const path of paths) {
    for (const candidate of withoutOneStream(path)) {
      const found = lookUp(index, candidate);
      if (found) return found.endpoint;
    }
  }
  return undefined;
}

/** The one endpoint whose `dotPath` is a path of the function, if any. */
function dotPathTwin(index, paths) {
  for (const path of paths) {
    const rows = index.byDotPath.get(path);
    if (rows && rows.length === 1) return rows[0];
  }
  return undefined;
}

/**
 * `resolve(provider, accessPath, paths)` returns `{ endpoint, kind }`, plus
 * `variantOf` for a stream variant or `legacyOf` for an older spelling. `collisions` lists every access path two
 * catalog rows share: such a call is given the first row.
 */
export function createEndpointResolver(specs) {
  const indexes = new Map();
  const collisions = [];
  for (const spec of specs) {
    const index = endpointIndex(spec);
    indexes.set(spec.provider, index);
    collisions.push(...index.collisions);
  }

  function resolve(provider, accessPath, paths) {
    const index = indexes.get(provider);
    if (!index) return { endpoint: null, kind: KIND.unknown };
    const found = lookUp(index, accessPath);
    if (found) return found;
    const known = knownPaths(index, accessPath, paths);
    const variantOf = streamSibling(index, known);
    if (variantOf) return { endpoint: null, kind: KIND.variant, variantOf };
    const legacyOf = dotPathTwin(index, known);
    if (legacyOf) return { endpoint: null, kind: KIND.legacy, legacyOf };
    const inTree = known.some((path) => index.callable.has(path));
    return { endpoint: null, kind: inTree ? KIND.helper : KIND.unknown };
  }

  return { resolve, collisions };
}

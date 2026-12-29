// Wraps a provider factory so that every function of the tree it returns
// records its calls.
//
// Each function is replaced, where it sits in the tree, by a Proxy with an
// `apply` trap. A Proxy is the function as far as a test can tell: the same
// name, length and properties (`.schema`, `.example`, child endpoints hung on
// it with `Object.assign`), and a write through it lands on the function.
// One function gets one Proxy however many paths lead to it, so two paths
// that held the same function still compare equal.
//
// The replacement is made in the provider's own objects, not in a copy. A
// provider that reaches a sibling through the tree (anthropic's
// `v1.messages.countTokens` calls `post.v1.messages.countTokens`) therefore
// makes a recorded, nested call; one that calls a function it holds in a
// closure does not, and its requests are listed under the outer call.
import { snapshot } from "./encode.mjs";
import { observeResult, recordFailure } from "./outcome.mjs";
import { openPins } from "./pins.mjs";
import { safely } from "./safely.mjs";
import { writeLine } from "./sink.mjs";
import { addClient, callScope, openCall, pendingReads } from "./state.mjs";

/** Properties that describe an endpoint and hold none (as extract.mjs). */
const METADATA_KEYS = new Set(["schema", "example"]);

/** A tree function to its Proxy. */
const proxyOf = new WeakMap();

/** A Proxy back to its function. */
const functionOf = new WeakMap();

/** A tree function to what its calls are recorded with. */
const metaOf = new WeakMap();

/** A function or a plain object: the nodes a provider tree is made of. */
function isPlainContainer(value) {
  if (value === null) return false;
  if (typeof value === "function") return true;
  if (typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Open the record of a call that is about to run. */
function openStore(target, args) {
  const meta = metaOf.get(target);
  const parent = callScope.getStore();
  const signals = [];
  const fields = {
    provider: meta.provider,
    accessPath: meta.paths[0],
    paths: meta.paths,
    client: meta.client,
    args: snapshot(args, { inline: true, pending: pendingReads(), signals }),
    signals,
    pins: openPins(),
    pinned: undefined,
  };
  return { record: openCall(fields, parent), parent };
}

/** Run one endpoint function and record the call. */
function traceCall(target, thisArg, args) {
  const store = safely("open a call", () => openStore(target, args));
  if (!store) return Reflect.apply(target, thisArg, args);
  let result;
  try {
    result = callScope.run(store, () => Reflect.apply(target, thisArg, args));
  } catch (error) {
    safely("record a throw", () => recordFailure(store.record, error));
    throw error;
  }
  safely("watch a result", () => observeResult(store, result));
  return result;
}

const callHandler = {
  apply: traceCall,
};

/** The one Proxy of a tree function. */
function proxyFor(fn) {
  let proxy = proxyOf.get(fn);
  if (!proxy) {
    proxy = new Proxy(fn, callHandler);
    proxyOf.set(fn, proxy);
    functionOf.set(proxy, fn);
  }
  return proxy;
}

function note(kind, provider, detail) {
  writeLine({ t: "note", kind, provider, ...detail });
}

/**
 * Every function of the tree with the paths it sits at, and every place a
 * function is held. Breadth first over `Object.keys`, skipping the metadata
 * keys, exactly as `indexTree` in rust/migrate/extract.mjs walks it: the
 * first path found for a function is the `accessPath` the spec gives it. A
 * getter is never called.
 */
function indexTree(root, provider) {
  const paths = new Map();
  const slots = [];
  const seen = new Set();
  const queue = [[root, []]];
  while (queue.length > 0) {
    const [node, trail] = queue.shift();
    if (seen.has(node)) continue;
    seen.add(node);
    for (const key of Object.keys(node)) {
      if (METADATA_KEYS.has(key)) continue;
      const here = [...trail, key];
      const descriptor = Object.getOwnPropertyDescriptor(node, key);
      if (!descriptor || !("value" in descriptor)) {
        note("accessor-not-wrapped", provider, { path: here.join(".") });
        continue;
      }
      // A node shared with an earlier instance already holds a Proxy.
      const child = functionOf.get(descriptor.value) ?? descriptor.value;
      if (!isPlainContainer(child)) continue;
      if (typeof child === "function") {
        const known = paths.get(child) ?? [];
        known.push(here.join("."));
        paths.set(child, known);
        slots.push({ node, key, descriptor, fn: child, path: here.join(".") });
      }
      queue.push([child, here]);
    }
  }
  return { paths, slots };
}

/** Put the Proxy where the function was. */
function fillSlot(slot, provider) {
  const proxy = proxyFor(slot.fn);
  if (slot.descriptor.value === proxy) return;
  if (slot.descriptor.writable) {
    slot.node[slot.key] = proxy;
    return;
  }
  if (slot.descriptor.configurable) {
    Object.defineProperty(slot.node, slot.key, {
      ...slot.descriptor,
      value: proxy,
    });
    return;
  }
  note("locked-not-wrapped", provider, { path: slot.path });
}

/**
 * Run the factory while noting every function it uses as a WeakMap or
 * WeakSet key. Two providers keep a per-instance value under a tree function
 * (`providerFetch.set(storage.upload.initiate, fetch)`) and look it up later
 * with the function read from the tree, which is then the Proxy.
 */
function runNotingWeakKeys(run) {
  const realSet = WeakMap.prototype.set;
  const realAdd = WeakSet.prototype.add;
  const mapKeys = [];
  const setKeys = [];
  WeakMap.prototype.set = function set(key, value) {
    if (typeof key === "function") mapKeys.push([this, key]);
    return Reflect.apply(realSet, this, [key, value]);
  };
  WeakSet.prototype.add = function add(key) {
    if (typeof key === "function") setKeys.push([this, key]);
    return Reflect.apply(realAdd, this, [key]);
  };
  try {
    return { root: run(), mapKeys, setKeys };
  } finally {
    WeakMap.prototype.set = realSet;
    WeakSet.prototype.add = realAdd;
  }
}

/** Let a lookup by Proxy find what was stored under the function. */
function aliasWeakKeys(mapKeys, setKeys) {
  for (const [map, key] of mapKeys) {
    const proxy = proxyOf.get(key);
    if (proxy && map.has(key)) map.set(proxy, map.get(key));
  }
  for (const [set, key] of setKeys) {
    const proxy = proxyOf.get(key);
    if (proxy && set.has(key)) set.add(proxy);
  }
}

/** Record how each function is called, then swap in the Proxies. */
function wrapInstance(provider, client, root) {
  const { paths, slots } = indexTree(root, provider);
  for (const [fn, fnPaths] of paths) {
    if (metaOf.has(fn)) {
      // One function in two instances: its calls keep the first instance.
      note("function-shared-by-instances", provider, { path: fnPaths[0] });
      continue;
    }
    metaOf.set(fn, { provider, client: client.index, paths: fnPaths });
  }
  for (const slot of slots) fillSlot(slot, provider);
}

function makeInstance(provider, factoryName, target, thisArg, args) {
  const { root, mapKeys, setKeys } = runNotingWeakKeys(() =>
    Reflect.apply(target, thisArg, args)
  );
  if (!isPlainContainer(root) || typeof root === "function") {
    note("root-not-wrapped", provider, { kind: typeof root });
    return root;
  }
  const options = snapshot(args, { inline: true, pending: pendingReads() });
  const client = addClient(provider, factoryName, options);
  wrapInstance(provider, client, root);
  aliasWeakKeys(mapKeys, setKeys);
  return root;
}

/**
 * The factory a shim exports in place of the real one. It returns the very
 * object the real factory built, with its functions wrapped.
 */
export function traceFactory(provider, factoryName, realFactory) {
  if (typeof realFactory !== "function") {
    throw new Error(
      `trace: @apicity/${provider} does not export ${factoryName}`
    );
  }
  return new Proxy(realFactory, {
    apply(target, thisArg, args) {
      return makeInstance(provider, factoryName, target, thisArg, args);
    },
  });
}

// Only names cross the worker boundary. A test can call a function saved
// at collection time, so record calls as well as reads of live imports.
export function exportRecorder(currentId) {
  const uses = new Map();
  const functions = new WeakMap();
  function record(key, action) {
    const id = currentId() ?? "";
    if (!uses.has(id)) uses.set(id, new Set());
    uses.get(id).add(action + " " + key);
  }
  // Re-exports must compare equal. Once a function has been read via
  // multiple paths there is no way to distinguish a saved reference.
  // Keep the paths of reads exact and mark aliases together on a call.
  function callable(value, key) {
    let entry = functions.get(value);
    if (!entry) {
      const aliases = new Set();
      const names = () => [...aliases].sort().join(" = ");
      const wrapper = new Proxy(value, {
        apply(target, receiver, args) {
          record(names(), "call");
          return Reflect.apply(target, receiver, args);
        },
        construct(target, args, newTarget) {
          record(names(), "new");
          return Reflect.construct(target, args, newTarget);
        },
      });
      entry = { wrapper, aliases };
      functions.set(value, entry);
    }
    entry.aliases.add(key);
    return entry.wrapper;
  }
  function observe(namespace, module, missing) {
    const fallback = new Set(missing);
    for (const name of Object.keys(namespace)) {
      const { get } = Object.getOwnPropertyDescriptor(namespace, name);
      if (!get) throw new Error(`Expected a live export: ${module}#${name}`);
      const from = fallback.has(name) ? "typescript" : "generated";
      const key = `${from} ${module}#${name}`;
      Object.defineProperty(namespace, name, {
        get() {
          record(key, "read");
          const value = get.call(this);
          return typeof value === "function" ? callable(value, key) : value;
        },
      });
    }
  }
  function report() {
    return Object.fromEntries(
      Array.from(uses, ([id, names]) => [id, [...names].sort()])
    );
  }
  return { observe, report };
}

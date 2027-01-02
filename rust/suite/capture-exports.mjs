// Only names cross the worker boundary. A test can call a function saved
// at collection time, so record calls as well as reads of live imports.
export function exportRecorder(currentId) {
  const uses = new Map();
  function record(key, action) {
    const id = currentId() ?? "";
    if (!uses.has(id)) uses.set(id, new Set());
    uses.get(id).add(action + " " + key);
  }
  function observe(namespace, module, missing) {
    const fallback = new Set(missing);
    for (const name of Object.keys(namespace)) {
      const { get } = Object.getOwnPropertyDescriptor(namespace, name);
      if (!get) throw new Error(`Expected a live export: ${module}#${name}`);
      const from = fallback.has(name) ? "typescript" : "generated";
      const key = `${from} ${module}#${name}`;
      // Cache per binding: two paths may expose the very same function.
      // A call through one must not be attributed to the first path read.
      let previous, wrapper;
      Object.defineProperty(namespace, name, {
        get() {
          record(key, "read");
          const value = get.call(this);
          if (typeof value !== "function") return value;
          if (previous !== value) {
            previous = value;
            wrapper = new Proxy(value, {
              apply(target, receiver, args) {
                record(key, "call");
                return Reflect.apply(target, receiver, args);
              },
              construct(target, args, newTarget) {
                record(key, "new");
                return Reflect.construct(target, args, newTarget);
              },
            });
          }
          return wrapper;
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

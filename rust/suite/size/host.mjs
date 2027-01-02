// EXPERIMENT ac-1see66. What the module built without the feature `own` asks
// its host for. `own()` gives the instance's exports.
export function hostFor(own) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const regexes = [];
  const text = (ptr, length) =>
    decoder.decode(new Uint8Array(own().memory.buffer, ptr, length));
  const give = (value) => {
    const bytes = encoder.encode(JSON.stringify(value));
    const block = own().apicity_alloc(4 + bytes.length);
    new DataView(own().memory.buffer).setUint32(block, bytes.length, true);
    new Uint8Array(own().memory.buffer, block + 4).set(bytes);
    return block;
  };
  return {
    url(ptr, length) {
      try {
        const u = new URL(text(ptr, length));
        return give([
          u.href,
          u.origin,
          u.protocol,
          u.username,
          u.password,
          u.host,
          u.hostname,
          u.port,
          u.pathname,
          u.search,
          u.hash,
        ]);
      } catch {
        return 0;
      }
    },
    regex(ptr, length, flags, flagsLength) {
      try {
        return regexes.push(
          new RegExp(
            text(ptr, length),
            text(flags, flagsLength).replace("g", "") + "gd"
          )
        );
      } catch {
        return 0;
      }
    },
    exec(handle, ptr, length, from) {
      const whole = text(ptr, length);
      const regex = regexes[handle - 1];
      // Places are counted in code points on the other side.
      const points = (at) => [...whole.slice(0, at)].length;
      regex.lastIndex = from && [...whole].slice(0, from).join("").length;
      const match = regex.exec(whole);
      return match
        ? give(
            match.indices.map(
              (span) => span && [points(span[0]), points(span[1])]
            )
          )
        : 0;
    },
  };
}

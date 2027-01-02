// EXPERIMENT ac-1see66. Undo raw deflate, synchronously, in any browser.
export function inflate(source, size) {
  const out = new Uint8Array(size);
  const base = (bits, step, start) => {
    const list = [];
    for (let i = 0, at = start; i < bits.length; i++)
      (list.push(at), (at += 1 << bits[i]));
    return list;
  };
  const many = (count, of) => Array.from({ length: count }, (_, i) => of(i));
  const lengthBits = many(29, (i) => (i < 4 || i === 28 ? 0 : (i >> 2) - 1));
  const lengthBase = base(lengthBits, 1, 3);
  lengthBase[28] = 258;
  const farBits = many(30, (i) => (i < 2 ? 0 : (i >> 1) - 1));
  const farBase = base(farBits, 1, 1);
  const ORDER = [
    16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
  ];
  let hold = 0;
  let held = 0;
  let from = 0;
  let to = 0;
  const need = (n) => {
    while (held < n) {
      hold |= source[from++] << held;
      held += 8;
    }
  };
  const take = (n) => {
    need(n);
    const value = hold & ((1 << n) - 1);
    hold >>>= n;
    held -= n;
    return value;
  };
  /** A table by the next 15 bits: the symbol and the bits it takes. */
  function tree(lengths) {
    const table = new Uint16Array(32768);
    let code = 0;
    for (let bits = 1; bits < 16; bits++) {
      for (let symbol = 0; symbol < lengths.length; symbol++) {
        if (lengths[symbol] !== bits) continue;
        let back = 0;
        for (let i = 0; i < bits; i++)
          back |= ((code >> i) & 1) << (bits - 1 - i);
        for (let at = back; at < 32768; at += 1 << bits)
          table[at] = (symbol << 4) | bits;
        code++;
      }
      code <<= 1;
    }
    return table;
  }
  const next = (table) => {
    need(15);
    const entry = table[hold & 32767];
    hold >>>= entry & 15;
    held -= entry & 15;
    return entry >> 4;
  };
  const fixed = [
    tree(many(288, (i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))),
    tree(many(30, () => 5)),
  ];
  for (let last = 0; !last; ) {
    last = take(1);
    const kind = take(2);
    if (kind === 0) {
      from -= held >> 3;
      hold = held = 0;
      const length = source[from] | (source[from + 1] << 8);
      out.set(source.subarray(from + 4, from + 4 + length), to);
      from += 4 + length;
      to += length;
      continue;
    }
    let [symbols, fars] = fixed;
    if (kind === 2) {
      const count = take(5) + 257;
      const farCount = take(5) + 1;
      const own = new Uint8Array(19);
      for (let i = 0, n = take(4) + 4; i < n; i++) own[ORDER[i]] = take(3);
      const lengths = [];
      for (const table = tree(own); lengths.length < count + farCount; ) {
        const symbol = next(table);
        if (symbol < 16) lengths.push(symbol);
        else {
          const value = symbol === 16 ? lengths.at(-1) : 0;
          for (
            let n =
              symbol === 16
                ? 3 + take(2)
                : symbol === 17
                  ? 3 + take(3)
                  : 11 + take(7);
            n;
            n--
          )
            lengths.push(value);
        }
      }
      symbols = tree(lengths.slice(0, count));
      fars = tree(lengths.slice(count));
    }
    for (let symbol; (symbol = next(symbols)) !== 256; ) {
      if (symbol < 256) {
        out[to++] = symbol;
        continue;
      }
      const length = lengthBase[symbol - 257] + take(lengthBits[symbol - 257]);
      const far = next(fars);
      const back = farBase[far] + take(farBits[far]);
      for (const end = to + length; to < end; to++) out[to] = out[to - back];
    }
  }
  return out;
}

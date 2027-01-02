// EXPERIMENT ac-1see66. What a WebAssembly module is made of.
//   inspect.mjs strip <named.wasm> <out.wasm>   take the custom sections out
//   inspect.mjs parts <named.wasm> <map>        bytes by crate and purpose
//   inspect.mjs top <named.wasm> [n]            the largest functions
import fs from "node:fs";

const KINDS =
  "custom type import function table memory global export start element code data datacount".split(
    " "
  );

function reader(bytes, at = 0) {
  const r = {
    at,
    leb() {
      let value = 0;
      let scale = 1;
      let byte;
      do {
        byte = bytes[r.at++];
        value += (byte & 127) * scale;
        scale *= 128;
      } while (byte & 128);
      return value;
    },
    text() {
      const length = r.leb();
      r.at += length;
      return bytes.toString("utf8", r.at - length, r.at);
    },
  };
  return r;
}

export function sections(bytes) {
  const r = reader(bytes, 8);
  const found = [];
  while (r.at < bytes.length) {
    const start = r.at;
    const kind = KINDS[bytes[r.at++]];
    const size = r.leb();
    const body = r.at;
    const name = kind === "custom" ? r.text() : kind;
    found.push({ kind, name, start, body, at: r.at, end: body + size });
    r.at = body + size;
  }
  return found;
}

export function strip(bytes) {
  const keep = sections(bytes).filter(({ kind }) => kind !== "custom");
  return Buffer.concat([
    bytes.subarray(0, 8),
    ...keep.map(({ start, end }) => bytes.subarray(start, end)),
  ]);
}

/** Every function with its name and the bytes of its body. */
export function functions(bytes) {
  const all = sections(bytes);
  let imported = 0;
  const imports = all.find(({ kind }) => kind === "import");
  if (imports) imported = reader(bytes, imports.body).leb();
  const names = new Map();
  const named = all.find(({ name }) => name === "name");
  const r = reader(bytes, named.at);
  while (r.at < named.end) {
    const id = bytes[r.at++];
    const size = r.leb();
    const end = r.at + size;
    if (id === 1) {
      for (let n = r.leb(); n > 0; n--) names.set(r.leb(), r.text());
    }
    r.at = end;
  }
  const code = reader(bytes, all.find(({ kind }) => kind === "code").body);
  const list = [];
  const count = code.leb();
  for (let i = 0; i < count; i++) {
    const before = code.at;
    const size = code.leb();
    code.at += size;
    list.push({ name: names.get(imported + i) ?? "?", size: code.at - before });
  }
  return list;
}

const STD = new Set(["core", "alloc", "std", "compiler_builtins", "dlmalloc"]);

/** The crate and module a function is there for: ours before others'. */
export function ownerOf(name) {
  const paths = [
    ...name.matchAll(/(?<![\w:])([a-z_]\w*)((?:::[a-z_]\w*)*)::/g),
  ];
  const own = paths.filter(([, crate]) => crate.startsWith("apicity"));
  const other = paths.filter(([, crate]) => !STD.has(crate));
  const [, crate, rest] = own[0] ??
    other[0] ??
    paths[0] ?? [, name.slice(0, 24), ""];
  const parts = rest.split("::").filter(Boolean);
  const depth = parts[0] === "drivers" ? 2 : 1;
  return own.length ? [crate, ...parts.slice(0, depth)].join("::") : crate;
}

const sum = (list) => list.reduce((total, { size }) => total + size, 0);

function table(rows, total) {
  for (const [name, size] of [...rows].sort((a, b) => b[1] - a[1]))
    console.log(
      `${String(size).padStart(9)}  ${((100 * size) / total).toFixed(1).padStart(5)}%  ${name}`
    );
}

const [command, file, other] = process.argv.slice(2);
if (command === "strip") {
  fs.writeFileSync(other, strip(fs.readFileSync(file)));
} else if (command === "top") {
  const list = functions(fs.readFileSync(file)).sort((a, b) => b.size - a.size);
  for (const { name, size } of list.slice(0, Number(other ?? 40)))
    console.log(String(size).padStart(9), name.slice(0, 220));
} else if (command === "parts") {
  const bytes = fs.readFileSync(file);
  console.log("sections");
  const whole = strip(bytes).length;
  table(
    sections(bytes)
      .filter(({ kind }) => kind !== "custom")
      .map(({ kind, start, end }) => [kind, end - start]),
    whole
  );
  const list = functions(bytes);
  const code = sum(list);
  const by = (key) => {
    const rows = new Map();
    for (const { name, size } of list)
      rows.set(key(name), (rows.get(key(name)) ?? 0) + size);
    return rows;
  };
  console.log(`\ncode by crate (${list.length} functions, ${code} bytes)`);
  table(
    by((name) => ownerOf(name).split("::")[0]),
    code
  );
  console.log("\ncode by module of ours");
  table(
    [...by(ownerOf)]
      .filter(([name]) => name.startsWith("apicity"))
      .slice(0, 400),
    code
  );
  if (other) {
    // wasm-ld's map: "addr off size <indent> file:(symbol)" per data piece.
    const rows = new Map();
    for (const line of fs.readFileSync(other, "utf8").split("\n")) {
      const match =
        /^\s*[0-9a-f-]+\s+[0-9a-f]+\s+([0-9a-f]+)\s{9,}(?!\s)(.*)$/.exec(line);
      if (!match || !/\.rodata|\.data|\.bss/.test(match[2])) continue;
      const name = match[2].replace(/^.*:\(/, "").replace(/\)$/, "");
      rows.set(name, (rows.get(name) ?? 0) + parseInt(match[1], 16));
    }
    console.log("\nlargest pieces of data");
    table([...rows].sort((a, b) => b[1] - a[1]).slice(0, 25), whole);
  }
}

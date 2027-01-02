// EXPERIMENT ac-1see66, on a CI runner only. Time from import() to the
// verdict in Chromium for each bundle ways.mjs kept, in a new context each
// time, from loopback: no network time is in these numbers.
//   browser-start.mjs <dir of bundles> <dir of modules> [rounds]
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

assert.equal(process.env.GITHUB_ACTIONS, "true", "Run on the CI runner");
const [dir, modules, rounds = "11"] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((file) => file.endsWith(".mjs"));
const coreOf = (file) =>
  file.includes("-file-") ? file.split("-file-")[0] + ".wasm" : undefined;
const worker = `self.onmessage = async ({ data: { file, core } }) => {
  try {
    if (core) self.apicityCore = fetch(core);
    self.postMessage({ verdict: (await import(file)).verdict });
  } catch (error) { self.postMessage({ error: String(error) }); }
};`;
const server = http.createServer((req, res) => {
  const send = (type, body) => (
    res.writeHead(200, { "content-type": type }),
    res.end(body)
  );
  if (req.url === "/")
    return send("text/html", "<!doctype html><title>size</title>");
  if (req.url === "/worker.js") return send("text/javascript", worker);
  const name = path.basename(req.url);
  if (name.endsWith(".wasm"))
    return send("application/wasm", fs.readFileSync(path.join(modules, name)));
  if (files.includes(name))
    return send("text/javascript", fs.readFileSync(path.join(dir, name)));
  res.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ headless: true });
console.log("Chromium", browser.version());
const times = new Map(files.map((file) => [file, []]));
try {
  for (let round = 0; round < Number(rounds); round++) {
    for (const file of files) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(base);
      const core = coreOf(file);
      const { verdict, ms } = await page.evaluate(
        async ([file, core]) => {
          const before = performance.now();
          if (core) globalThis.apicityCore = fetch(core);
          const { verdict } = await import(file);
          return { verdict, ms: performance.now() - before };
        },
        ["/" + file, core && "/" + core]
      );
      assert.equal(verdict, "ETH", file);
      times.get(file).push(ms);
      if (round === 0) {
        const reply = await page.evaluate(
          ([file, core]) =>
            new Promise((resolve) => {
              const thread = new Worker("/worker.js", { type: "module" });
              thread.onmessage = ({ data }) => resolve(data);
              thread.onerror = ({ message }) => resolve({ error: message });
              thread.postMessage({ file, core });
            }),
          ["/" + file, core && "/" + core]
        );
        assert.deepEqual(reply, { verdict: "ETH" }, file + " in a worker");
      }
      await context.close();
    }
  }
  console.log(
    "bundle\tmedian ms\tfastest\tslowest\t(main thread; a module worker gave the same verdict)"
  );
  for (const [file, list] of times) {
    list.sort((a, b) => a - b);
    console.log(
      [file, list[list.length >> 1], list[0], list.at(-1)]
        .map((cell) => (typeof cell === "number" ? cell.toFixed(1) : cell))
        .join("\t")
    );
  }
} finally {
  await browser.close();
  server.close();
}

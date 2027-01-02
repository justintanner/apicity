// CI only, after bundles.mjs. Serve exactly the moved ESM files from
// loopback, with no fallback path to package files. Use a fresh context.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import { work } from "./consumer.mjs";

assert.equal(process.env.GITHUB_ACTIONS, "true", "Run on the CI runner");
const dir = path.join(work, "browser");
const files = fs.readdirSync(dir).filter((file) => file.endsWith(".mjs"));
for (const tool of ["browser", "vite"]) {
  assert.ok(files.includes(tool + "-generated-schema.mjs"));
}
const worker = `
self.onmessage = async ({ data }) => {
  try {
    const { verdict } = await import(data);
    self.postMessage({ result: await verdict });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
`;
const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.writeHead(200, { "content-type": "text/html" });
    return res.end("<!doctype html><title>Apicity bundle test</title>");
  }
  res.setHeader("content-type", "text/javascript");
  if (req.url === "/worker.js") return res.end(worker);
  const file = req.url.slice(1);
  if (files.includes(file))
    return res.end(fs.readFileSync(path.join(dir, file)));
  res.writeHead(404);
  res.end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort()
  );
  console.log("Chromium", browser.version());
  const failures = [];
  for (const file of files) {
    await page.goto(base);
    const results = await page.evaluate(async (file) => {
      const url = "/" + file;
      const main = async () => {
        try {
          const { verdict } = await import(url);
          return { result: await verdict };
        } catch (error) {
          return { error: String(error) };
        }
      };
      const worker = new globalThis.Worker("/worker.js", { type: "module" });
      try {
        const reply = new Promise((resolve) => {
          worker.onmessage = (event) => resolve(event.data);
          worker.onerror = (event) => resolve({ error: event.message });
          worker.postMessage(url);
        });
        return await Promise.race([
          Promise.all([main(), reply]),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("timeout: " + file)), 30000)
          ),
        ]);
      } finally {
        worker.terminate();
      }
    }, file);
    for (const [i, thread] of ["main", "worker"].entries()) {
      const { result, error } = results[i];
      console.log(file, thread, error ?? result);
      if (
        error ||
        result === undefined ||
        (file.endsWith("-schema.mjs") && result !== "ETH")
      ) {
        failures.push({ file, thread, error, result });
      }
    }
  }
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  server.close();
}

// Import this first: it empties the environment before a provider package is
// loaded, and keeps the process on this machine.
//
// A dozen packages read their key from the environment when none is given.
// What they do then is written to disk by the scripts here, so nothing the
// caller's shell holds may reach them.
import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";

const KEPT = new Set([
  "PATH",
  "HOME",
  "TMPDIR",
  "LANG",
  "APICITY_SPEC_OUT",
  "APICITY_SUITE_STRICT",
]);

for (const name of Object.keys(process.env)) {
  if (!KEPT.has(name)) delete process.env[name];
}

// Nor may anything here reach a provider: no name is looked up but this
// machine's own, which leaves a socket nowhere else to go.
const { lookup } = dns;
const THIS_MACHINE = new Set(["localhost", "127.0.0.1", "::1"]);
dns.lookup = (hostname, ...rest) => {
  if (THIS_MACHINE.has(hostname)) return lookup(hostname, ...rest);
  const message = `getaddrinfo ENOTFOUND ${hostname} (kept on this machine)`;
  const failure = { code: "ENOTFOUND", syscall: "getaddrinfo", hostname };
  process.nextTick(rest.at(-1), Object.assign(new Error(message), failure));
};
syncBuiltinESMExports();

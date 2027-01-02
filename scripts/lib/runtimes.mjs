/**
 * The runtimes README.md and CONTRIBUTING.md name, the exact build of each
 * that `check:runtimes` runs, and what is known not to work there.
 *
 * `tests/unit/runtime-claims.test.ts` ties this file to the docs and to
 * `engines`; `check:runtimes` ties it to what the packages do.
 */

/**
 * Prebuilt binaries from the npm registry, linux-x64 only. The Node versions
 * are the floors that `engines` states: providers `>=18.0.0`, CLI `>=20.0.0`.
 */
export const RUNTIMES = {
  node18: {
    label: "Node 18.0.0",
    package: "node-linux-x64",
    version: "18.0.0",
    integrity:
      "sha512-8Ae5Sgd+RxqBNLMM/8g9nJ3ofnXkDOjUI6E+xJkECE3f8OT7Nt+rPvps27l0ouakUefCnasIjRvVzOCPDXde5w==",
    bin: "bin/node",
  },
  node20: {
    label: "Node 20.0.0",
    package: "node-linux-x64",
    version: "20.0.0",
    integrity:
      "sha512-CqTTD0yNmrI11aqmI+AB1VWX4AuBcxNul+dWnhCyOmAl1aMzCs7/Sac92dti1rmKKt4C/zvCrxhPa5XueoPl6g==",
    bin: "bin/node",
  },
  bun: {
    label: "Bun 1.5.0",
    package: "@oven/bun-linux-x64",
    version: "1.5.0",
    integrity:
      "sha512-D42dKQKqEJGGJ7ECSHkF8BV2M/nTP6ZJPr1p1ph3LHo79R4WPicLRDewd9O7yLRnExExNmr033YebWE8INHAPg==",
    bin: "bin/bun",
  },
  deno: {
    label: "Deno 2.9.10",
    package: "@deno/linux-x64-glibc",
    version: "2.9.10",
    integrity:
      "sha512-Tb1+MxuGrPT3T7E+tiG0C9W/hbgakzvbkJHI9xPEWlmafODo8S+3FSHxpAQcrXG67/MCpTpB2TR6Lye1xT9S/w==",
    bin: "deno",
    args: ["run", "-A", "--no-lock", "--node-modules-dir=manual"],
  },
  workers: {
    label: "Cloudflare Workers (workerd 1.20261223.1)",
    package: "@cloudflare/workerd-linux-64",
    version: "1.20261223.1",
    integrity:
      "sha512-zJVTrFy0KpVYHv3nxiOwHVgHs6a47PFPh2IFoQYDSHKVdqBmWQHYQl4ZSvDaEia0oR/Ek4Av8YTIZRRatn5HXA==",
    bin: "bin/workerd",
  },
};

/**
 * The checks of `runtime-checks.mjs` that fail on a runtime, each with a part
 * of its error, so a check that fails for another reason is not taken for the
 * gap. docs/runtimes.md lists the same gaps. `check:runtimes` fails when a
 * check fails that is not here, and when one here passes.
 */
export const KNOWN_GAPS = {
  node18: {
    "kie file upload": "File is not defined",
    "polymarket signed call": "requires Web Crypto",
    "xai ws.v1.realtime": "WebSocket is not defined",
    "xai ws.v1.realtime sign-in": "WebSocket is not defined",
  },
  node20: {
    "xai ws.v1.realtime": "WebSocket is not defined",
    "xai ws.v1.realtime sign-in": "WebSocket is not defined",
  },
  bun: {},
  deno: {},
  workers: { "realtime subpath": "WebSocket is not a constructor" },
};

/**
 * Workers offers Node's built-in modules by default from this compatibility
 * date. An earlier one needs the `nodejs_compat` flag.
 */
export const NODEJS_COMPAT_DEFAULT_DATE = "2026-08-04";

/** The packages that import a Node built-in module. */
export const NODE_BUILTIN_PACKAGES = [
  "@apicity/b2",
  "@apicity/cost",
  "@apicity/har",
  "@apicity/kie",
  "@apicity/s3",
  "@apicity/xai",
];

// Generated KIE passes a Blob through FormData and the Rust core signs
// Polymarket calls. Neither needs the missing Node 18 globals. The feed
// wrapper tries to construct the selected WebSocket implementation.
const missingSocket = {
  "xai ws.v1.realtime": "Socket is not a constructor",
  "xai ws.v1.realtime sign-in": "Socket is not a constructor",
};

export const GENERATED_GAPS = {
  ...KNOWN_GAPS,
  node18: missingSocket,
  node20: missingSocket,
};

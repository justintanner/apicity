// The built provider packages, as the scripts here load them: with made-up
// options, and with the environment emptied first.
import "./clean-env.mjs";

import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "../../..");
const CLI_DIST = path.join(REPO, "packages/cli/dist/src");
export const PROBE_KEY = "probe-key";
const NO_HOME = { HOME: "/nonexistent-apicity-migrate" };

const { PROVIDERS, isCredentialOptional } = await import(
  path.join(CLI_DIST, "providers.js")
);
const catalogModule = await import(path.join(CLI_DIST, "catalog.js"));
const { resolveEndpoint, ownsMethodLeaf } = await import(
  path.join(CLI_DIST, "registry.js")
);

export { NO_HOME, PROVIDERS, isCredentialOptional };

/** Every endpoint the CLI knows. */
export function loadCatalog() {
  return catalogModule.loadCatalog({ env: NO_HOME });
}

/**
 * Whether the CLI calls a row only when it is told `--method DELETE`: it
 * deletes something, and its name does not say so.
 */
export function isUnsaidDelete(entry) {
  try {
    catalogModule.assertDeleteIsNamed(entry);
    return false;
  } catch (error) {
    if (error.code === "ambiguous") return true;
    throw error;
  }
}

function providerDir(spec) {
  return path.join(
    REPO,
    "packages/provider",
    spec.importPath.slice("@apicity/".length)
  );
}

/** The type declarations of a module of a provider package. */
export function declarationsOf(spec, name = "index") {
  return path.join(providerDir(spec), "dist/src", `${name}.d.ts`);
}

/** One built module of a provider package. */
export function loadModule(spec, name) {
  return import(path.join(providerDir(spec), "dist/src", `${name}.js`));
}

/**
 * What makes a client of its own, beside the package's: `createXOAuth` one
 * that trades a code for a token, with other options; `createOpenLigaDBRequest`
 * a function that sends any request, which carries the signal that ends it.
 * `needs` names the options such a client cannot do without.
 */
export const OTHER_FACTORIES = {
  openligadb: { createOpenLigaDBRequest: { needs: [], ownSignal: true } },
  x: { createXOAuth: { needs: ["clientId", "clientSecret"] } },
};

/**
 * `factory`, what its package's others make hanging on its client under their
 * names, so that every script finds it: on the client that `createX` makes,
 * `createXOAuth.post.v2.oauth2.token`. `exported` is the module they are in.
 */
export function withOthers(provider, exported, factory) {
  const others = Object.keys(OTHER_FACTORIES[provider] ?? {});
  if (others.length === 0) return factory;
  return (options) => {
    const made = others.map((name) => [name, exported[name](options)]);
    return Object.assign(factory(options), Object.fromEntries(made));
  };
}

/** The factory of a package, with what its others make. */
export async function loadFactory(spec) {
  const exported = await loadModule(spec, "index");
  const factory = exported[spec.factoryName];
  if (typeof factory !== "function") {
    throw new Error(`${spec.importPath} does not export ${spec.factoryName}`);
  }
  const provider = spec.importPath.slice("@apicity/".length);
  return withOthers(provider, exported, factory);
}

/** The options a probe instance is built with: fake but well-formed. */
export function probeOptions(name, spec) {
  if (name === "free-media-upload") return {};
  if (name === "polymarket") {
    return {
      clobApiKey: "00000000-0000-4000-8000-0000000000aa",
      clobApiSecret: Buffer.from("probe-clob-secret-probe-clob-sec").toString(
        "base64"
      ),
      clobApiPassphrase: "probe-passphrase",
      clobAddress: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
      clobPrivateKey:
        "0x1111111111111111111111111111111111111111111111111111111111111111",
      clobFunderAddress: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
      clobSignatureType: 0,
    };
  }
  if (name === "s3") {
    return {
      accessKeyId: "AKIAPROBEPROBEPROBE0",
      secretAccessKey: "probeSecretAccessKey0123456789abcdefghij",
      region: "us-east-1",
    };
  }
  if (name === "b2") {
    return {
      accessKeyId: "004probeprobeprobe0000000001",
      secretAccessKey: "K004probeSecretAccessKey0123456",
      region: "us-west-004",
    };
  }
  if (spec.envVar === "") return {};
  const key = { [spec.optionKey]: PROBE_KEY };
  // The other two are for `createXOAuth`.
  if (name === "x") {
    return { ...key, clientId: "zz_client:id", clientSecret: "zz secret" };
  }
  return key;
}

/** The function of one catalog row, or why there is none. */
export function functionOf(instance, entry, catalog) {
  return resolveEndpoint(instance, entry.method, entry.dotPath, {
    skipMethodLeaf: ownsMethodLeaf(catalog, entry),
  });
}

/** What sits at a dotted path below `root`. */
export function nodeAt(root, at) {
  return at.split(".").reduce((node, key) => node?.[key], root);
}

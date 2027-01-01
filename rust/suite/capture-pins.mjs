// Only used in a capture worker and in the local pay-gate CLI it spawns.
// Separate streams keep incidental Math.random calls from changing OTPs.
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";

export function pin(file) {
  const clock = 1767225600000;
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [clock]));
    }
    static now() {
      return clock;
    }
  };
  function source(label) {
    let count = 0;
    return (size) =>
      crypto
        .createHash("shake256", { outputLength: size })
        .update(`${file}:${label}:${count++}`)
        .digest();
  }
  const bytes = source("entropy");
  const random = source("math");
  Math.random = () => random(4).readUInt32LE() / 2 ** 32;
  globalThis.crypto.getRandomValues = (out) => {
    new Uint8Array(out.buffer, out.byteOffset, out.byteLength).set(
      bytes(out.byteLength)
    );
    return out;
  };
  const id = source("uuid");
  globalThis.crypto.randomUUID = () => {
    const b = id(16);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return b
      .toString("hex")
      .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
  };
  crypto.randomUUID = globalThis.crypto.randomUUID;
  const nodeBytes = source("node");
  const original = crypto.randomBytes;
  crypto.randomBytes = (size, callback) =>
    callback ? original(size, callback) : nodeBytes(size);
  syncBuiltinESMExports();
}

if (process.env.APICITY_PIN_CHILD) pin(process.env.APICITY_PIN_CHILD);

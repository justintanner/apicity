// Made-up bodies: JSON written in every way JSON may be written, streams,
// forms and prose, with the names and URLs the rules of the package look for.

const NAMES = [
  "api_key",
  "apiKey",
  "API-KEY",
  "access_token",
  "accessToken",
  "refresh_token",
  "authToken",
  "client_secret",
  "secretAccessKey",
  "private_key",
  "password",
  "pass-word",
  "key",
  "token",
  "signature",
  "Signature",
  "secret",
  "passphrase",
  "policy",
  "OSSAccessKeyId",
  "upload_host",
  "oss_access_key_id",
  "guestToken",
  "checkpoint",
  "create_api_key_id",
  "apiKeys",
  "displayName",
  "email",
  "keyId",
  "prefix",
  "file_id",
  "fileUniqueId",
  "file_unique_id",
  "invoice_payload",
  "payload",
  "provider_token",
  "secret_token",
  "telegram_payment_charge_id",
  "data_hash",
  "elementHashes",
  "builderApiKey",
  "relayer_token",
  "POLY_BUILDER_SIGNATURE",
  "relay_nonce",
  "model",
  "prompt",
  "text",
  "url",
  "name",
  "data",
  "7",
  "a b",
  "schl\u00fcssel",
  "constructor",
  "toString",
];

const WORDS = [
  "",
  "***",
  "value-1",
  "one two",
  "gr\u00fc\u00dfe",
  "\u{1f600}",
  'say "hi"',
  "back\\slash",
  "line\nbreak",
  "tab\there",
  "a:b",
  "[]",
  "key=value",
  "password=hunter",
  "user%5Bpassword%5D=x&b=2",
  "access_token=t1&next=%2Fhome",
  "a=1&api_key=k&c",
  "%zz=1&password=p",
];

const URLS = [
  "https://media.test/clip.mp4",
  "https://media.test/clip.mp4?a=1&b=two%20words",
  "https://bucket.test/k?X-Amz-Credential=c1%2Fus&X-Amz-Date=2&X-Amz-Signature=s1",
  "https://bucket.test/k?x-amz-signature=***&a=b",
  "http://oss.test/o?OSSAccessKeyId=id1&Expires=5&Signature=s%2B1&security-token=t",
  "https://oss.test/o?x-oss-credential=c&x-oss-signature=s&x=1#part",
  "https://tos.test/o?X-Tos-Signature=s&X-Tos-Credential=c",
  "https://gcs.test/o?X-Goog-Credential=c&X-Goog-Signature=s&generation=7",
  "https://api.telegram.org/bot123:token/sendMessage",
  "https://api.telegram.org/file/bot123:token/a.jpg",
  "https://www.thesportsdb.com/api/v1/json/998/all.php",
  "https://thesportsdb.com/api/v1/json/998",
  "https://proxy.test/?u=https%3A%2F%2Fbucket.test%2Fk%3FX-Amz-Signature%3Ds1%26a%3Db",
  "https%3A%2F%2Fapi.telegram.org%2Fbot123%3Atoken%2Fcall",
  "https://bucket.test/k?Signature=s1\\u0026a=b",
  "https://[bad/?signature=s1",
  "HTTPS://Bucket.TEST/K?SIGNATURE=S&b=%7E",
];

const NUMBERS = [
  "0",
  "-0",
  "1.0",
  "1e3",
  "1E-7",
  "0.1",
  "12345678901234567890",
  "9007199254740993",
  "1e21",
  "-2.50",
];

/** Values and texts, made with the choices of `choose`. */
export function textMaker(choose) {
  const { below, chance, pick } = choose;

  const space = () => (chance(0.9) ? "" : pick([" ", "\n", "\t", "\r\n  "]));

  const escaped = (character) =>
    `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;

  /** A string as JSON, some characters written as escapes. */
  function quoted(text) {
    const plain = JSON.stringify(text);
    if (chance(0.9)) return plain;
    return `"${plain
      .slice(1, -1)
      .replace(/[a-z/](?![^\\]*$)/g, (c) => (chance(0.1) ? escaped(c) : c))
      .replace(/\//g, () => (chance(0.5) ? "\\/" : "/"))}"`;
  }

  const word = () =>
    pick([
      () => pick(WORDS),
      () => pick(URLS),
      () => `see ${pick(URLS)} and ${pick(URLS)}`,
      () => `value-${below(1000)}`,
    ])();

  function list(depth) {
    const items = Array.from({ length: below(4) }, () => json(depth - 1));
    return `[${items.join(",")}${space()}]`;
  }

  function object(depth) {
    const count = below(5);
    const names = Array.from({ length: count }, () => pick(NAMES));
    // A name can come twice; a reader keeps the last value.
    const fields = names.map(
      (name) => `${space()}${quoted(name)}${space()}:${json(depth - 1)}`
    );
    return `{${fields.join(",")}${space()}}`;
  }

  /** One JSON value as text. */
  function json(depth) {
    const kinds = [
      () => quoted(word()),
      () => quoted(word()),
      () => pick(NUMBERS),
      () => pick(["true", "false", "null"]),
      ...(depth > 0
        ? [
            () => object(depth),
            () => object(depth),
            () => object(depth),
            () => list(depth),
          ]
        : []),
    ];
    return `${space()}${pick(kinds)()}${space()}`;
  }

  const document = () => pick([() => object(4), () => list(4)])().trim();

  /** A stream of server-sent events, some of its frames no JSON. */
  function stream() {
    const end = pick(["\n", "\r\n"]);
    const frames = Array.from({ length: below(5) + 1 }, () => {
      const data = chance(0.8) ? document().replace(/\s*\n\s*/g, " ") : word();
      const event = chance(0.3) ? `event: message${end}` : "";
      return `${event}data:${chance(0.8) ? " " : ""}${data}${end}`;
    });
    return `${frames.join(end)}${chance(0.5) ? `${end}data: [DONE]${end}` : ""}`;
  }

  function form() {
    const fields = Array.from(
      { length: below(4) + 1 },
      () => `${encodeURIComponent(pick(NAMES))}=${encodeURIComponent(word())}`
    );
    return fields.join("&");
  }

  /** The start of a text, without half of a character at its end. */
  const cut = (text) =>
    text.slice(0, below(text.length + 1)).replace(/[\ud800-\udbff]$/, "");

  /** Any body: whole, or cut off somewhere. */
  function body() {
    const text = pick([document, document, document, stream, form, word])();
    const whole = chance(0.1) ? `${text}\n` : text;
    return chance(0.12) ? cut(whole) : whole;
  }

  return { body, document, form, json, name: () => pick(NAMES), stream, word };
}

export { URLS };

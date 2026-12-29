// AUTO-GENERATED from shared/provider-src/guard-headers.ts; do not edit.
// Edit the canonical file and run `pnpm run gen:shared`.
// HTTP allows neither a line break nor a NUL character inside a header value.
// fetch trims line breaks off the ends, along with spaces and tabs.
const LINE_BREAK_OR_NUL = /[\0\r\n]/;
const OUTER_WHITESPACE = /^[\t\n\r ]+|[\t\n\r ]+$/g;

// WHATWG URL strips ASCII tabs and line breaks and trims outer C0 controls and
// spaces, treats backslashes as slashes in special schemes, and resolves `.`
// and `..` path segments (including percent-encoded `%2e` / `%2E` forms).
const ASCII_TAB_OR_NEWLINE = /[\t\r\n]/g;
const AUTHORITY_PREFIX = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:)?\/\//;
const DOT_SEGMENT = /^(?:\.|%2e){1,2}$/i;

function isRefusedValue(value: unknown): boolean {
  return LINE_BREAK_OR_NUL.test(String(value).replace(OUTER_WHITESPACE, ""));
}

function findRefusedHeader(headers: RequestInit["headers"]): string | null {
  // A Headers object checked its values when it was built.
  if (!headers || headers instanceof Headers) return null;
  const entries = Array.isArray(headers) ? headers : Object.entries(headers);
  const refused = entries.find(([, value]) => isRefusedValue(value));
  return refused ? String(refused[0]) : null;
}

function rawPathOf(address: string): string {
  let start = 0;
  let end = address.length;
  while (start < end && address.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && address.charCodeAt(end - 1) <= 0x20) end -= 1;
  const cleaned = address.slice(start, end).replace(ASCII_TAB_OR_NEWLINE, "");
  const queryOrHash = cleaned.search(/[?#]/);
  const withoutQuery =
    queryOrHash === -1 ? cleaned : cleaned.slice(0, queryOrHash);
  const authority = AUTHORITY_PREFIX.exec(withoutQuery);
  if (!authority) return withoutQuery;
  const afterAuthority = withoutQuery.slice(authority[0].length);
  const pathStart = afterAuthority.search(/[/\\]/);
  return pathStart === -1 ? "" : afterAuthority.slice(pathStart);
}

function hasDotSegment(address: string): boolean {
  return rawPathOf(address)
    .split(/[/\\]/)
    .some((segment) => DOT_SEGMENT.test(segment));
}

/**
 * Throw if a request would refuse one of these headers.
 *
 * Node's `fetch` and `WebSocket` quote a refused value in their error, and the
 * value is often a credential, such as an API key read from a file that has two
 * lines. The error given here names the header and leaves the value out.
 */
export function checkHeaders(headers: RequestInit["headers"]): void {
  const refused = findRefusedHeader(headers);
  if (refused === null) return;
  throw new TypeError(
    `The ${refused} header was not sent: its value has a line break or NUL ` +
      "character inside, which HTTP does not allow"
  );
}

/**
 * Throw if a raw address string has a `.` or `..` path segment (including
 * percent-encoded `%2e` / `%2E` forms).
 *
 * `encodeURIComponent` leaves `.` and `..` untouched, and `fetch` resolves
 * them as steps in the path, so an id of `.` or `..` moves the request onto
 * another resource. The error leaves the address out so credentials in a URL
 * cannot leak into logs.
 */
export function checkAddress(input: RequestInfo | URL): void {
  if (typeof input !== "string" || !hasDotSegment(input)) return;
  throw new TypeError(
    'The request was not sent: its address has a "." or ".." path segment'
  );
}

/** Wrap `fetch` so that `checkHeaders` and `checkAddress` run before every request. */
export function guardHeaders(fetchImpl: typeof fetch): typeof fetch {
  return async (...args: Parameters<typeof fetch>): Promise<Response> => {
    checkHeaders(args[1]?.headers);
    checkAddress(args[0]);
    return await fetchImpl(...args);
  };
}

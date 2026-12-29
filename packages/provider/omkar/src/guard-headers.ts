// AUTO-GENERATED from shared/provider-src/guard-headers.ts; do not edit.
// Edit the canonical file and run `pnpm run gen:shared`.
// HTTP allows neither a line break nor a NUL character inside a header value.
// fetch trims line breaks off the ends, along with spaces and tabs.
const LINE_BREAK_OR_NUL = /[\0\r\n]/;
const OUTER_WHITESPACE = /^[\t\n\r ]+|[\t\n\r ]+$/g;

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

/**
 * Wrap `fetch` so that it never gets a header value it would refuse.
 *
 * Node's `fetch` quotes a refused value in its error, and the value is often a
 * credential, such as an API key read from a file that has two lines. The error
 * given here names the header and leaves the value out.
 */
export function guardHeaders(fetchImpl: typeof fetch): typeof fetch {
  return async (...args: Parameters<typeof fetch>): Promise<Response> => {
    const refused = findRefusedHeader(args[1]?.headers);
    if (refused !== null) {
      throw new TypeError(
        `The ${refused} header was not sent: its value has a line break or ` +
          "NUL character inside, which HTTP does not allow"
      );
    }
    return await fetchImpl(...args);
  };
}

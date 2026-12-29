# @apicity/b2

## Unreleased

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- A key with `..` as one of its parts is now refused before it is sent. It reached another object: in `my-bucket`, the key `../another-bucket/a.sql` was `a.sql` in `another-bucket`. A `.` part is still dropped, so `./a.png` reaches `a.png` (ac-jc5etk).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

## 0.3.2

- Initial Backblaze B2 S3-compatible wrapper package.

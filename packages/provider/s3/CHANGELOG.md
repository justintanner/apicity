# @apicity/s3

## Unreleased

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- A request, or a presigned URL, now reaches the bucket and the key that it names, or none. A bucket name that a host name cannot hold was dropped, changed or cut there: deleting `backups/db.sql` from `my bucket` reached `db.sql` in a bucket called `backups`, `MyBucket` became `mybucket`, and `a/b` sent the signed request to the host `a`. With `forcePathStyle: false`, an `endpoint` at an IP address dropped every name. Such a name now goes in the path. S3 takes an old name with capitals there and refuses the others, so write a name as the bucket has it: `MyBucket` no longer reaches `mybucket`. A key with `..` as one of its parts reached another object and is now refused before it is sent. A `.` part is still dropped, so `./a.png` reaches `a.png`. An Object Lambda `requestRoute` that would change the host is refused too (ac-jc5etk).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

## 0.3.2

- Initial S3-compatible object storage provider.

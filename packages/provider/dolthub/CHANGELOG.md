# Changelog

## Unreleased

### Fixed

- `v1alpha1.sql.read` escapes `ref`, as `sql.write` does with its branches. A branch such as `feature/x` was sent as two parts of the address. If you escaped it yourself, pass it as it is now (ac-hs6fqf).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

## 0.1.0

- Initial release

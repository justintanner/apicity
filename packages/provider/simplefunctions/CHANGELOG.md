# @apicity/simplefunctions

## Unreleased

### Fixed

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

## 0.5.2

- Initial SimpleFunctions Query API provider.
- Add public market, index/regime, gov/econ, daily content, catalog, calibration, and edges endpoints.

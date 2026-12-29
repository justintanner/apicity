# @apicity/openligadb

## [Unreleased]

### Fixed

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

## 0.5.4

- Initial OpenLigaDB provider scaffold with public transport helpers, core
  model interfaces, and Swagger smoke endpoint.
- Added OpenLigaDB public standings and scorer endpoints.
- Added next/last match lookup and team-window match endpoints.

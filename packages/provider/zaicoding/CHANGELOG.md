# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- A `timeout` that you set now also ends a call that has its own `signal`. It had no effect there. A call with a `signal` and no `timeout` still has no time limit of its own. A `timeout` of `0` is no limit (ac-ds6sey).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

### Changed

- Renamed package from `@apicity/zai` to `@apicity/zaicoding` and refocused it
  on the Z.ai GLM Coding Plan. Chat completions now target the coding endpoint
  (`/api/coding/paas/v4/chat/completions`). Factory renamed `createZai` →
  `createZaiCoding`; error/types renamed `Zai*` → `ZaiCoding*`. Credential env
  var is `ZAI_CODING_PLAN_API_KEY`.

### Added

- Coding-plan usage monitoring endpoints: `get.api.monitor.usage.quota.limit`,
  `get.api.monitor.usage.modelUsage`, and `get.api.monitor.usage.toolUsage`.

## [0.1.0] - 2026-05-16

### Added

- Initial release.

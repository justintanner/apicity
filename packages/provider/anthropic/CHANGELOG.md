# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`, and leaving a stream early now closes the connection so the provider stops sending. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

### Added

- Add `output_config` to the `v1.messages` request (`AnthropicOutputConfigSchema`): `effort` (`low` | `medium` | `high` | `xhigh` | `max`, nullable) and `format` (`{ type: "json_schema", schema }`, nullable), with the exported types `AnthropicOutputConfig`, `AnthropicEffort` and `AnthropicJsonOutputFormat`. Batch `params` inherit it. A recorded `claude-opus-5-5` call with adaptive thinking and `effort: "low"` returned HTTP 200 (ac-u0yigu).

## [0.1.0] - 2026-05-16

### Added

- Initial release.

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Finished and failed requests now remove their abort listener from the caller's `AbortSignal` in `finally`. Before, `attachAbortHandler` registered an anonymous listener that was never detached, so reusing one long-lived `AbortSignal` accumulated one listener and `AbortController` closure per call (ac-nr4d2c).

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- `filebin.upload` escapes the bin and the file name. A name with a `#` or a `?` in it was cut there. If you escaped one yourself, pass it as it is now (ac-hs6fqf).

### Added

- Add `storageBackend?: string` to `TflinkUploadResponse` (`tflink.upload`): all 4 uploads in the videobook capture corpus returned it, as `"r2"` (capture `2026-10-29T16-18-19.578Z-816c696d-903b-4b66-a6f7-b20f31d92866`, HAR learning pass 2, ac-11lqw3).

## [0.1.0] - 2026-05-16

### Added

- Initial release.

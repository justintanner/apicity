# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

### Added

- `api.vdr.video.v2(req)` (`POST https://api-gen-na.bach.art/api/vdr/video/v2`) creates asynchronous Bach 1.0 Pro video generation tasks (`t2v`, `i2v`, `r2v`, and `r2v` with `task_mode: "edit"`) across `Bach-1.0-Pro`, `Bach-1.0-Pro-Ads`, and `Bach-1.0-Pro-Film`, with full cross-field request validation attached at `.schema` (`BachVideoV2RequestSchema`, `.shape` preserved). `api.vdr.video.v2.retrieve(taskId)` remains on the callable namespace for polling. Recorded a 5 s `480p` `i2v` task to `TASK_SUCCEEDED` (`usage.video_output: 5`) and a free `400` (`code: 1000`) validation refusal (ac-1mcwan).

- New package for Video Rebirth's BACH API, which serves the model the leaderboards list as Bach 1.0 Pro. `createBach` reads its `sk-bach-` key from `BACH_API_KEY`. `api.vdr.video.v2.retrieve(taskId)` reads one video task for free: its `status` and, once it succeeded, its `video_url` and billed seconds (`usage.video_output`). Errors reject with `BachError`, whose `code` is Bach's own: 1200 for an unknown task, 1100 for a rejected key. The call that creates a task is not in this version (ac-2ag26y).

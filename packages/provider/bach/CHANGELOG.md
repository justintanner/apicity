# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- New package for Video Rebirth's BACH API, which serves the model the leaderboards list as Bach 1.0 Pro. `createBach` reads its `sk-bach-` key from `BACH_API_KEY`. `api.vdr.video.v2.retrieve(taskId)` reads one video task for free: its `status` and, once it succeeded, its `video_url` and billed seconds (`usage.video_output`). Errors reject with `BachError`, whose `code` is Bach's own: 1200 for an unknown task, 1100 for a rejected key. The call that creates a task is not in this version (ac-2ag26y).

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- A `timeout` that you set now also ends a call that has its own `signal`. It had no effect there. A call with a `signal` and no `timeout` still has no time limit of its own. `getUpdates` gets the seconds it asks Telegram to hold the call open on top, so a 50-second long poll is no longer cut off after 30 (ac-ds6sey).

- An error answer that is not JSON, such as an HTML `502` page, keeps its status and text. It was reported as status 500 with "Body is unusable", because the answer was read a second time. The bot token is taken out of an error answer that repeats the address (ac-np0pmi).

- An error no longer quotes the bot token. It is part of the address, and Node's `fetch` quotes an address it cannot read, such as one from a `baseURL` without `https://` (ac-xe33p6).

## [0.2.3] - 2026-06-06

### Added

- Initial Telegram Bot API provider with sendMessage, sendPhoto, sendVideo, and sendAudio.

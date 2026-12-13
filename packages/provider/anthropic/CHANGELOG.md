# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add `output_config` to the `v1.messages` request (`AnthropicOutputConfigSchema`): `effort` (`low` | `medium` | `high` | `xhigh` | `max`, nullable) and `format` (`{ type: "json_schema", schema }`, nullable), with the exported types `AnthropicOutputConfig`, `AnthropicEffort` and `AnthropicJsonOutputFormat`. Batch `params` inherit it. A recorded `claude-opus-5-5` call with adaptive thinking and `effort: "low"` returned HTTP 200 (ac-u0yigu).

## [0.1.0] - 2026-05-16

### Added

- Initial release.

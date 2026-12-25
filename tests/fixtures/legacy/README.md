# Retired input images

Kept only because committed recordings replay against these exact bytes.
Never use them in a new test: a new recording takes its inputs from
`tests/fixtures/photos/` through `tests/street-scene-helpers.ts`.

- This folder: the `cat1.jpg`, `cat2.jpg` and `man.jpg` replaced on
  2026-10-27.
- `2026-12/`: the `cat1.jpg`, `cat2.jpg`, `man.jpg`, `charsheet.png`,
  `beach.png`, `studio-bg.jpg` and `openai-image-edits.png` replaced on
  2026-12-25. A recording that fetched one of them by URL pins a commit that
  still serves it from `tests/fixtures/`.

When you re-record a test that reads from this folder, move it to a street
scene instead of recording these bytes again.

# Scene stills: first frames for video recordings

One picture per street: the man from `../photos/danang.jpg` standing in that
street with water monitor lizards behind him. They are generated images, not
photographs: `google/nano-banana-3/edit` drew each one from `danang`, the
street photo and the street's `scenePhotoPrompt`, 4:5 at 1k.

A recording that makes a video starts from one of them, so the man, the street
and the lizards are already in the first frame and the prompt only says what
happens next. Use them through `tests/street-scene-helpers.ts`:
`stillUrl(street)` for an endpoint that fetches its inputs,
`stillDataUrl(street)` for one that takes bytes, and `stillClipPrompt(street)`
for the prompt.

`tests/unit/street-scene-fixtures.test.ts` holds this folder to
`STREET_STILLS`: exact bytes, a baseline JPEG with no metadata segment, and a
committed recording that asked for exactly that scene.

## Why the files are committed

A WaveSpeed output link stops answering some days after the call (a link nine
days old is dead, one two days old still answers). A video recording made
next month could not fetch its first frame from the still's recording, so the
bytes live here and `stillUrl` pins them to the commit that added them.

## Replacing a still

A still that a video recording starts from does not change: the recorded
request holds its pinned URL. To replace one, re-record every recording that
uses it as well.

1. Re-record the street's test in
   `tests/integration/wavespeed-google-nano-banana-3-edit-street-scene.test.ts`.
2. Download the output while its link answers and look at it at full size: the
   street as photographed, his face, the outfit, the lizards, and no added
   person, plate or house number.
3. Convert it with the photos' script, which keeps the 895x1120 frame and
   removes every metadata segment:

   ```bash
   SIDES="1120" tests/fixtures/photos/prepare.sh <output.png> \
     tests/fixtures/stills/<street>.jpg
   ```

4. Set the entry's `bytes` and `sha256` in `STREET_STILLS` and its `commit` to
   `null`. As for a photo, a second pull request sets `commit` to the commit
   on `main` that added the file.

#!/usr/bin/env bash
# tiktok-clip-trim.sh <source> <start-seconds> <seconds> <output.mp4>
#
# Cuts the trim of a Thai TikTok post that a recording feeds to a video
# endpoint: 720x1280 at 30 fps, H.264, no sound and no metadata. Prints what a
# TIKTOK_TRIMS entry needs and writes a sheet of the trim's frames beside it.
# Look at the sheet before the trim goes anywhere: one adult, no other
# person's face, nothing written on the picture.
#
# The output has to be outside the repository. Footage is another creator's
# work and is never committed (tests/tiktok-clip-helpers.ts).
set -euo pipefail

usage() {
  echo "usage: $0 <source> <start-seconds> <seconds> <output.mp4>" >&2
  exit 2
}

[ "$#" -eq 4 ] || usage
src="$1"
start="$2"
seconds="$3"
out="$4"

[ -f "$src" ] || { echo "no such source: $src" >&2; exit 2; }
case "$out" in
  *.mp4) ;;
  *) echo "the output must end in .mp4: $out" >&2; exit 2 ;;
esac

repo="$(cd "$(dirname "$0")/.." && pwd -P)"
out_dir="$(cd "$(dirname "$out")" && pwd -P)"
case "$out_dir/" in
  "$repo"/*)
    echo "refusing to write footage inside the repository: $out_dir" >&2
    exit 2
    ;;
esac

frames="$(awk -v s="$seconds" 'BEGIN { printf "%d", s * 30 + 0.5 }')"
[ "$frames" -ge 1 ] || usage

# Cover 720x1280 and crop the overhang, so a post that is only close to 9:16
# is not squeezed. No audio, subtitle or data stream; no container or stream
# tags; a bit rate a provider can fetch quickly.
ffmpeg -v error -y -ss "$start" -i "$src" -frames:v "$frames" -an -sn -dn \
  -vf "fps=30,scale=720:1280:force_original_aspect_ratio=increase:flags=lanczos,crop=720:1280,setsar=1,format=yuv420p" \
  -c:v libx264 -preset slow -crf 23 -maxrate 4000k -bufsize 8000k \
  -profile:v high -level 4.0 \
  -map_metadata -1 -map_chapters -1 -fflags +bitexact -flags:v +bitexact \
  -movflags +faststart "$out"

sheet="${out%.mp4}-frames.jpg"
columns="$(awk -v s="$seconds" 'BEGIN { n = int(s * 2 + 0.5); print (n < 1 ? 1 : n) }')"
ffmpeg -v error -y -i "$out" \
  -vf "fps=2,scale=216:-1,tile=${columns}x1" -frames:v 1 "$sheet"

printf 'trim=%s\n' "$out"
printf 'sheet=%s\n' "$sheet"
printf 'bytes=%s\n' "$(wc -c <"$out" | tr -d ' ')"
printf 'sha256=%s\n' "$(shasum -a 256 "$out" | cut -d' ' -f1)"
ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames:format=duration,nb_streams \
  -of default=noprint_wrappers=1 "$out"

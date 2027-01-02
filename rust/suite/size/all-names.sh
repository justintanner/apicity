#!/usr/bin/env bash
# EXPERIMENT ac-1see66. Every schema the six /zod entries export, and those
# @apicity/nunchux exports from its index, in the form ways.mjs --names
# reads. Only names the published package has too.
#   all-names.sh <dir of published tarballs>
set -euo pipefail
js=$(cd "$(dirname "$0")/../../bindings/js" && pwd)
names() { grep -oP '^export const \K\w+Schema(?= )' | sort -u; }
for p in alibaba google kie machgen openai wavespeed nunchux; do
  spec=@apicity/$p/zod
  [ $p = nunchux ] && spec=@apicity/nunchux
  comm -12 <(names < "$js/$p/zod.js") \
    <(tar -xzOf "$1"/apicity-$p-*.tgz --wildcards 'package/dist/src/*.js' | names) |
    sed "s|^|$spec\tV:|"
done

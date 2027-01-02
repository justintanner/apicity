#!/usr/bin/env bash
# Run inside CI's loopback-only namespace, from rust/, after cargo fetch.
# Never shard a write. Each writer would have only part of the answers.
set -euo pipefail

if [[ ${APICITY_ORACLE:-} != node || $# != 2 || ! $1 =~ ^[1-9][0-9]*$ || ! $2 =~ ^[1-9][0-9]*$ ]] || (( $1 > $2 )); then
  echo "usage: APICITY_ORACLE=node bash suite/oracle.sh <shard> <count>" >&2
  exit 2
fi

run=(cargo test --release --locked --offline -p apicity-cli -p apicity-paygate)
# A name present in more than one binary must be assigned only once.
# --exact runs every occurrence of that name across the binaries.
list="$("${run[@]}" -- --list --format terse | LC_ALL=C sort -u)"
selected=()
index=0
while IFS= read -r line; do
  [[ -n $line ]] || continue
  case "$line" in
    *": test"|*": benchmark") ;;
    *) echo "Unexpected libtest entry: $line" >&2; exit 1 ;;
  esac
  if (( index % $2 == $1 - 1 )); then
    selected+=("${line%: *}")
  fi
  index=$(( index + 1 ))
done <<< "$list"
(( ${#selected[@]} > 0 )) || { echo "Empty oracle shard" >&2; exit 1; }
echo "Oracle shard $1/$2 selected ${#selected[@]} of $index names"
"${run[@]}" -- --exact "${selected[@]}"

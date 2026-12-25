#!/bin/bash
# tools/shots.sh <outDir> <view>... : render several viewpoints in parallel (3 at a time)
out=$1; shift; i=0; for v in "$@"; do i=$((i+1)); echo "$((4180+i)) $v"; done | xargs -P 3 -L 1 bash -c 'PORT=$0 timeout 170 node "'"$(dirname "$0")"'/shots.mjs" "'"$out"'" "$1" 2>&1 | cut -c1-700'

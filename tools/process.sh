#!/usr/bin/env bash
# Reproducible sound pipeline for Name That Engine.
#   1. download the original recordings from Wikimedia Commons into sounds/raw/
#   2. cut each one to its chosen window, loudness-normalise (EBU R128, two-pass) and encode to MP3
#
# Usage:  tools/process.sh download      # fetch originals from Commons (slow on purpose: Commons rate-limits)
#         tools/process.sh from-branch   # or: take the audio tracks the GitHub Action saved on the raw-audio branch
#         tools/process.sh build         # make sounds/<id>.mp3 from sounds/raw/
#         tools/process.sh all           # download + build
#
# The cut points (start, duration in seconds) live in the CLIPS table below.
# Licences and authors are recorded in sounds/SOURCES.md and data/engines.json.
set -euo pipefail
cd "$(dirname "$0")/.."

UA="NameThatEngine/0.1 (educational browser game; static site)"
RAW=sounds/raw
OUT=sounds
TARGET_I=-16     # integrated loudness, LUFS
TARGET_TP=-1.5   # true peak, dBTP
TARGET_LRA=20   # wide on purpose: keeps loudnorm in linear mode (no compression of launch vs fade)

# id | Commons upload URL | start (s) | duration (s)
CLIPS=$(cat <<'EOF'
v10-fw18|https://upload.wikimedia.org/wikipedia/commons/c/cd/Williams-Renault_FW18_%281996%29.ogg|1.5|9
v10-rb1|https://upload.wikimedia.org/wikipedia/commons/8/86/Red_Bull-Cosworth_RB1_%282005%29.ogg|13.5|9
v8-f60|https://upload.wikimedia.org/wikipedia/commons/a/aa/Ferrari_F60_%282009%29.ogg|2.5|9
v8-bgp001|https://upload.wikimedia.org/wikipedia/commons/9/95/Brawn-Mercedes_BGP_001_%282009%29.ogg|0.5|9
v8-rb5|https://upload.wikimedia.org/wikipedia/commons/3/32/Red_Bull-Renault_RB5_%282009%29.ogg|10.0|9
v8-fw32|https://upload.wikimedia.org/wikipedia/commons/f/f5/Williams-Cosworth_FW32_%282010%29.ogg|12.0|9
v8-mp423|https://upload.wikimedia.org/wikipedia/commons/c/cf/McLaren-Mercedes_MP4_23_%282008%29.ogg|2.0|9
v6h-turkey21a|https://upload.wikimedia.org/wikipedia/commons/0/0e/Formula_1_Turkish_GP_2021.ogg|2.0|9
v6h-turkey21b|https://upload.wikimedia.org/wikipedia/commons/c/c1/Formula_1_Turkish_GP_2021_-_2.ogg|1.0|9
v10-suzuka03-ferrari|https://cdn.freesound.org/previews/14/14830_21830-hq.mp3|0|5.7
v10-suzuka03-mclaren|https://cdn.freesound.org/previews/14/14829_21830-hq.mp3|0|4.4
EOF
)

download() {
  mkdir -p "$RAW"
  while IFS='|' read -r id url _ _; do
    [ -z "$id" ] && continue
    ext="${url##*.}"
    dest="$RAW/$id.$ext"
    if [ -s "$dest" ]; then echo "have $dest"; continue; fi
    echo "get  $id"
    for try in 1 2 3 4; do
      if curl -fsSL -A "$UA" --retry 2 -o "$dest.part" "$url"; then mv "$dest.part" "$dest"; break; fi
      echo "  retry $try"; sleep $((try * 20))
    done
    sleep 5
  done <<<"$CLIPS"
}

build() {
  mkdir -p "$OUT"
  while IFS='|' read -r id url start dur; do
    [ -z "$id" ] && continue
    ext="${url##*.}"
    src="$RAW/$id.$ext"
    out="$OUT/$id.mp3"
    fade_out_start=$(python3 -c "print(max(0, $dur - 0.3))")
    pre="atrim=start=$start:duration=$dur,asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo"
    # pass 1: measure
    stats=$(ffmpeg -nostdin -hide_banner -nostats -i "$src" -vn -af "$pre,loudnorm=I=$TARGET_I:TP=$TARGET_TP:LRA=$TARGET_LRA:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
    mi=$(echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['input_i'])")
    mtp=$(echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['input_tp'])")
    mlra=$(echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['input_lra'])")
    mth=$(echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['input_thresh'])")
    off=$(echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['target_offset'])")
    # pass 2: apply (linear where possible), fade, encode
    ffmpeg -nostdin -hide_banner -loglevel error -y -i "$src" -vn \
      -af "$pre,loudnorm=I=$TARGET_I:TP=$TARGET_TP:LRA=$TARGET_LRA:measured_I=$mi:measured_TP=$mtp:measured_LRA=$mlra:measured_thresh=$mth:offset=$off:linear=true,afade=t=in:d=0.05,afade=t=out:st=$fade_out_start:d=0.3,aresample=44100" \
      -c:a libmp3lame -b:a 192k -map_metadata -1 "$out"
    echo "made $out  (from ${start}s, ${dur}s; source loudness ${mi} LUFS)"
  done <<<"$CLIPS"
}

from_branch() {
  git fetch -q --depth 1 origin raw-audio
  mkdir -p "$RAW"
  git --work-tree="$RAW" checkout origin/raw-audio -- . && git reset -q
  ls -la "$RAW"
}

case "${1:-all}" in
  download) download ;;
  from-branch) from_branch ;;
  build) build ;;
  all) download; build ;;
  *) echo "usage: $0 [download|from-branch|build|all]"; exit 1 ;;
esac

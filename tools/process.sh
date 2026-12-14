#!/usr/bin/env bash
# Reproducible sound pipeline for Name That Engine.
#   1. download the original recordings into sounds/raw/   (SOURCES table)
#   2. cut each clip from its source, loudness-normalise (EBU R128, two-pass, linear) and encode to MP3   (CLIPS table)
#
# Usage:  tools/process.sh download [commons]  # fetch originals; "commons" = only Wikimedia Commons files
#                                              # (Commons rate-limits shared cloud IPs; the GitHub Action fetches those)
#         tools/process.sh from-branch         # take the audio tracks the GitHub Action saved on the raw-audio branch
#         tools/process.sh build               # make sounds/<clip>.mp3 from sounds/raw/
#         tools/process.sh all                 # download + build
#
# One source can feed several clips (different car passes from one long recording).
# Licences and authors: sounds/SOURCES.md and data/engines.json.
set -euo pipefail
cd "$(dirname "$0")/.."

UA="NameThatEngine/0.3 (educational browser game; static site)"
RAW=sounds/raw
OUT=sounds
TARGET_I=-16     # integrated loudness, LUFS
TARGET_TP=-1.5   # true peak, dBTP
TARGET_LRA=20    # wide on purpose: keeps loudnorm in linear mode (no compression of launch vs fade)

# source key | download URL
SOURCES=$(cat <<'EOF'
v10-fw18|https://upload.wikimedia.org/wikipedia/commons/c/cd/Williams-Renault_FW18_%281996%29.ogg
v10-rb1|https://upload.wikimedia.org/wikipedia/commons/8/86/Red_Bull-Cosworth_RB1_%282005%29.ogg
v10-str1-2006|https://upload.wikimedia.org/wikipedia/commons/1/18/Red-Bull-Cosworth-STR1-2006-David-Coulthard.ogg
v8-f60|https://upload.wikimedia.org/wikipedia/commons/a/aa/Ferrari_F60_%282009%29.ogg
v8-bgp001|https://upload.wikimedia.org/wikipedia/commons/9/95/Brawn-Mercedes_BGP_001_%282009%29.ogg
v8-rb5|https://upload.wikimedia.org/wikipedia/commons/3/32/Red_Bull-Renault_RB5_%282009%29.ogg
v8-fw32|https://upload.wikimedia.org/wikipedia/commons/f/f5/Williams-Cosworth_FW32_%282010%29.ogg
v8-mp423|https://upload.wikimedia.org/wikipedia/commons/c/cf/McLaren-Mercedes_MP4_23_%282008%29.ogg
v8-b192-cosworth|https://upload.wikimedia.org/wikipedia/commons/4/4d/Benetton-Cosworth_B192_%281992%29.ogg
v8-b192-ford|https://upload.wikimedia.org/wikipedia/commons/5/5b/Benetton-Ford_B192_%281992%29.ogg
v6h-turkey21a|https://upload.wikimedia.org/wikipedia/commons/0/0e/Formula_1_Turkish_GP_2021.ogg
v6h-turkey21b|https://upload.wikimedia.org/wikipedia/commons/c/c1/Formula_1_Turkish_GP_2021_-_2.ogg
v6h-russia21-start|https://upload.wikimedia.org/wikipedia/commons/1/1e/2021_Russian_Grand_Prix_-_start_for_warm-up.webm
v10-suzuka03-ferrari|https://cdn.freesound.org/previews/14/14830_21830-hq.mp3
v10-suzuka03-mclaren|https://cdn.freesound.org/previews/14/14829_21830-hq.mp3
v10-suzuka03-bar|https://cdn.freesound.org/previews/14/14832_21830-hq.mp3
v10-suzuka03-minardi|https://cdn.freesound.org/previews/14/14828_21830-hq.mp3
v10-suzuka03-practice|https://cdn.freesound.org/previews/14/14833_21830-hq.mp3
v8-rb8demo|https://cdn.freesound.org/previews/181/181187_2214631-hq.mp3
v8-rb5-rotterdam|https://cdn.freesound.org/previews/77/77667_36188-hq.mp3
v8-suzuka12-start|https://cdn.freesound.org/previews/167/167101_21830-hq.mp3
v6h-monza14|https://cdn.freesound.org/previews/410/410894_7987814-hq.mp3
v12-cd94|https://archive.org/download/formula-1-sounds-17.500-rpm-1995-geluidseffecten/01.%20Unknown%20Artist%20-%20Track01.flac
EOF
)

# clip id | source key | start (s) | duration (s) | optional extra ffmpeg filter (applied before loudness normalisation)
CLIPS=$(cat <<'EOF'
v12-ferrari94-a|v12-cd94|19|9|highpass=f=100,treble=g=4:f=2500
v12-ferrari94-b|v12-cd94|94|9|highpass=f=100,treble=g=4:f=2500
v12-ferrari94-c|v12-cd94|172|9|highpass=f=100,treble=g=4:f=2500
v12-ferrari94-d|v12-cd94|206|9|highpass=f=100,treble=g=4:f=2500
v12-ferrari94-e|v12-cd94|337|9|highpass=f=100,treble=g=4:f=2500
v10-fw18|v10-fw18|1.5|9
v10-rb1|v10-rb1|13.5|9
v10-suzuka03-ferrari|v10-suzuka03-ferrari|0|5.7
v10-suzuka03-mclaren|v10-suzuka03-mclaren|0|4.4
v10-suzuka03-bar|v10-suzuka03-bar|0|4.4
v10-suzuka03-minardi|v10-suzuka03-minardi|0|5.4
v10-suzuka03-practice-a|v10-suzuka03-practice|7.5|5.5
v10-suzuka03-practice-b|v10-suzuka03-practice|17.5|5.5
v10-str1-2006|v10-str1-2006|15|9
v8-fw32|v8-fw32|12.0|9
v8-f60|v8-f60|2.5|9
v8-bgp001|v8-bgp001|0.5|9
v8-rb5|v8-rb5|10.0|9
v8-mp423|v8-mp423|2.0|9
v8-rb8demo|v8-rb8demo|3|9
v8-rb5-rotterdam|v8-rb5-rotterdam|0|9
v8-suzuka12-start|v8-suzuka12-start|78|9
v8-b192-cosworth|v8-b192-cosworth|0|9
v8-b192-ford|v8-b192-ford|13|9
v6h-turkey21a|v6h-turkey21a|2.0|9
v6h-turkey21a-2|v6h-turkey21a|40|9
v6h-turkey21a-3|v6h-turkey21a|80|9
v6h-turkey21b|v6h-turkey21b|1.0|9
v6h-turkey21b-2|v6h-turkey21b|22|9
v6h-monza14|v6h-monza14|0.5|9
v6h-monza14-2|v6h-monza14|11|9
v6h-russia21-start|v6h-russia21-start|0.5|9
EOF
)

download() {
  local only="${1:-}"
  mkdir -p "$RAW"
  while IFS='|' read -r key url; do
    [ -z "$key" ] && continue
    if [ "$only" = "commons" ] && [[ "$url" != *upload.wikimedia.org* ]]; then continue; fi
    ext="${url##*.}"
    dest="$RAW/$key.$ext"
    if [ -s "$dest" ]; then echo "have $dest"; continue; fi
    echo "get  $key"
    for try in 1 2 3 4; do
      if curl -fsSL -A "$UA" --retry 2 -o "$dest.part" "$url"; then mv "$dest.part" "$dest"; break; fi
      echo "  retry $try"; sleep $((try * 20))
    done
    sleep 5
  done <<<"$SOURCES"
}

from_branch() {
  git fetch -q --depth 1 origin raw-audio
  mkdir -p "$RAW"
  git --work-tree="$RAW" checkout origin/raw-audio -- . && git reset -q
  ls -la "$RAW"
}

build() {
  mkdir -p "$OUT"
  while IFS='|' read -r id key start dur extra; do
    [ -z "$id" ] && continue
    src=$(ls "$RAW/$key".* 2>/dev/null | grep -v '\.part$' | head -1 || true)
    if [ -z "$src" ]; then echo "MISSING source $key for $id" >&2; continue; fi
    out="$OUT/$id.mp3"
    fade_out_start=$(python3 -c "print(max(0, $dur - 0.3))")
    pre="atrim=start=$start:duration=$dur,asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo${extra:+,$extra}"
    # pass 1: measure
    stats=$(ffmpeg -nostdin -hide_banner -nostats -i "$src" -vn -af "$pre,loudnorm=I=$TARGET_I:TP=$TARGET_TP:LRA=$TARGET_LRA:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
    get() { echo "$stats" | python3 -c "import sys,json; print(json.load(sys.stdin)['$1'])"; }
    mi=$(get input_i); mtp=$(get input_tp); mlra=$(get input_lra); mth=$(get input_thresh); off=$(get target_offset)
    # pass 2: apply (linear), fade, encode
    ffmpeg -nostdin -hide_banner -loglevel error -y -i "$src" -vn \
      -af "$pre,loudnorm=I=$TARGET_I:TP=$TARGET_TP:LRA=$TARGET_LRA:measured_I=$mi:measured_TP=$mtp:measured_LRA=$mlra:measured_thresh=$mth:offset=$off:linear=true,afade=t=in:d=0.05,afade=t=out:st=$fade_out_start:d=0.3,aresample=44100" \
      -c:a libmp3lame -b:a 192k -map_metadata -1 "$out"
    echo "made $out  (from $key at ${start}s, ${dur}s; source loudness ${mi} LUFS)"
  done <<<"$CLIPS"
}

case "${1:-all}" in
  download) download "${2:-}" ;;
  from-branch) from_branch ;;
  build) build ;;
  all) download; build ;;
  *) echo "usage: $0 [download [commons]|from-branch|build|all]"; exit 1 ;;
esac

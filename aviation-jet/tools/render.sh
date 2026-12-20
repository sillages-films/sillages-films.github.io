#!/usr/bin/env bash
# Rend les vidéos de 10 s (16:9 et 9:16, + versions "scroll" toutes en images clés) et les images clés.
# Prérequis : node + playwright (chromium), ffmpeg. Lancer depuis aviation-jet/ :  bash tools/render.sh
set -e
cd "$(dirname "$0")/.."
python3 -m http.server 8765 >/dev/null 2>&1 & SRV=$!
trap 'kill $SRV' EXIT
sleep 1
TMP=$(mktemp -d)
for o in 16x9:1920:1080:1600 9x16:1080:1920:900; do
  IFS=: read tag w h sw <<< "$o"
  node tools/video.js $w $h $TMP/$tag 10 30
  ffmpeg -y -loglevel error -framerate 30 -i $TMP/$tag/f%04d.jpg -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -movflags +faststart jet-10s-$tag.mp4
  ffmpeg -y -loglevel error -framerate 30 -i $TMP/$tag/f%04d.jpg -vf scale=$sw:-2 -c:v libx264 -preset slow -crf 23 -g 1 -pix_fmt yuv420p -movflags +faststart jet-10s-$tag-scroll.mp4
  mkdir -p muse/$tag && node tools/keys2.js $w $h muse/$tag
  echo "$tag OK"
done
rm -rf $TMP

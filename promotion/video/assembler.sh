#!/usr/bin/env bash
# Assemble les images en mp4 (H.264, 30 i/s, 1080x1350, sans son), lisible par LinkedIn.
# Usage : promotion/video/assembler.sh <dossier-images> <sortie.mp4>
set -euo pipefail
ffmpeg -y -loglevel error -framerate 30 -pattern_type glob -i "$1/f*.jpg" \
  -vf "scale=1080:1350:flags=lanczos,format=yuv420p" \
  -c:v libx264 -preset slow -crf 19 -profile:v high -movflags +faststart "$2"
echo "$2"

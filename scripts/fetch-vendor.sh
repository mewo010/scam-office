#!/usr/bin/env bash
# Fetch the two free browser libraries that Scam Office serves from its own /vendor folder.
# The deployed site never calls a CDN at runtime. Run this once after a fresh clone if vendor/ is empty.
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p vendor

if [ ! -s vendor/three.min.js ]; then
  echo "Fetching Three.js r128..."
  curl -fsSL --retry 3 "https://unpkg.com/three@0.128.0/build/three.min.js" -o vendor/three.min.js
fi

if [ ! -s vendor/peerjs.min.js ]; then
  echo "Fetching PeerJS 1.5.4..."
  curl -fsSL --retry 3 "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js" -o vendor/peerjs.min.js
fi

ls -lh vendor/three.min.js vendor/peerjs.min.js

#!/bin/bash
set -euo pipefail
BUILD_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ ! -x "$BUILD_DIR/.venv/bin/python" ]; then
  python3 -m venv "$BUILD_DIR/.venv"
  "$BUILD_DIR/.venv/bin/pip" install -r "$BUILD_DIR/requirements.txt"
fi
case "${1:-all}" in
  video) "$BUILD_DIR/.venv/bin/python" "$BUILD_DIR/build_video.py" ;;
  guide) "$BUILD_DIR/.venv/bin/python" "$BUILD_DIR/build_guide.py" ;;
  all)
    "$BUILD_DIR/.venv/bin/python" "$BUILD_DIR/build_video.py"
    "$BUILD_DIR/.venv/bin/python" "$BUILD_DIR/build_guide.py"
    ;;
  *) echo 'Usage: rebuild.sh [all|video|guide]' >&2; exit 2 ;;
esac

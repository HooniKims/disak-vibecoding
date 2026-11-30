#!/bin/bash
# 보낼자료 다시 만들기: bash 만들기.sh [all|lesson|guide|video|list]
#   lesson  교안 pptx 생성 → PowerPoint PDF → 보낼파일에 자동 복사
#   guide   원고/안내서_원고.md → 체험 안내서 PDF
#   video   원고/영상_자막.md + 만들기/recordings → 체험 영상
#   list    검사(validate) 후 목록.md 갱신
#   all     위 넷 전부 (기본)
# 화면이 바뀌어 영상 장면을 새로 찍을 때: ego-browser nodejs < 만들기/record.mjs
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"; P="$(dirname "$H")/happy-ai-platform"
lesson(){ (cd "$P" && uv run -q --with python-pptx --with pillow --with pymupdf python scripts/pptx/generate_v3.py \
  && uv run -q --with python-pptx --with pillow --with pymupdf python scripts/pptx/verify_v3.py --structure-only | tail -2 \
  && uv run -q --with pymupdf --with pillow python scripts/pptx/render_v3.py \
  && uv run -q --with python-pptx --with pillow --with pymupdf python scripts/pptx/verify_v3.py | tail -2); }
list(){ "$H/만들기/.venv/bin/python" "$H/만들기/validate.py" >/dev/null && "$H/만들기/.venv/bin/python" "$H/만들기/list.py"; }
case "${1:-all}" in
  lesson) lesson ;;
  guide) bash "$H/만들기/rebuild.sh" guide ;;
  video) bash "$H/만들기/rebuild.sh" video ;;
  list) ;;
  all) lesson; bash "$H/만들기/rebuild.sh" all; "$H/만들기/.venv/bin/python" "$P/scripts/pptx/verify_character.py" ;;
  *) sed -n 2,8p "$0"; exit 2 ;;
esac
list

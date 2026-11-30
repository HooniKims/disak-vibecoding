#!/bin/bash
# 보낸 뒤 그때 보낸 그대로 남기기: bash 기록하기.sh 이○○
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"; who="${1:?받는 사람 이름}"; D="$H/보낸기록/$(date +%Y-%m-%d_%H%M)_$who"
mkdir -p "$D"; cp -R "$H/보낼파일/." "$D/"; cp "$H/원고/카톡_본문.md" "$H/목록.md" "$D/"; echo "$D"

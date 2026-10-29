#!/bin/bash
# session-link 스킬 설치 스크립트 (kai-session-link)
# ~/.claude/skills/ 에 SKILL.md 와 session-link.py 를 함께 심볼릭 링크한다.
# (SKILL.md 가 ~/.claude/skills/kai-session-link/session-link.py 경로로 실행하므로 둘 다 필요)
# ⚠️ settings.json 의 허용 규칙도 이 경로를 쓴다 — 경로를 바꾸면 규칙도 함께 바꿀 것

set -e

SKILLS_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_SKILLS_DIR="$HOME/.claude/skills"

echo "📦 session-link 스킬 설치 시작..."
echo "소스: $SKILLS_DIR"
echo ""

for f in SKILL.md session-link.py; do
  TARGET_FILE="$TARGET_SKILLS_DIR/kai-session-link/$f"

  if [ -e "$TARGET_FILE" ] && [ ! -L "$TARGET_FILE" ]; then
    echo "❌ 오류: $TARGET_FILE 이 이미 존재하나 심볼릭 링크가 아닙니다."
    exit 1
  fi

  mkdir -p "$TARGET_SKILLS_DIR/kai-session-link"
  ln -sf "$SKILLS_DIR/kai-session-link/$f" "$TARGET_FILE"
  echo "✓ $f → $TARGET_FILE"
done

echo ""
echo "✅ 설치 완료!  워크스페이스 폴더의 세션에서:  /kai-session-link"

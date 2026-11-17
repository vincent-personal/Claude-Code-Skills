#!/bin/bash
# kai-seo-boost 스킬 설치 스크립트
# ~/.claude/skills/ 에 SKILL.md 와 references/ 를 심볼릭 링크한다. 본 repo 를 고치면 즉시 반영된다.

set -e

SKILLS_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_SKILLS_DIR="$HOME/.claude/skills"

echo "📦 kai-seo-boost 스킬 설치 시작..."
for skill in kai-seo-boost; do
  TARGET_DIR="$TARGET_SKILLS_DIR/$skill"
  TARGET_FILE="$TARGET_DIR/SKILL.md"
  if [ -e "$TARGET_FILE" ] && [ ! -L "$TARGET_FILE" ]; then
    echo "❌ 오류: $TARGET_FILE 이 이미 존재하나 심볼릭 링크가 아닙니다."
    exit 1
  fi
  mkdir -p "$TARGET_DIR"
  ln -sf "$SKILLS_DIR/$skill/SKILL.md" "$TARGET_FILE"
  echo "✓ 스킬 $skill → $TARGET_FILE"
  ln -sfn "$SKILLS_DIR/$skill/references" "$TARGET_DIR/references"
  echo "✓ 참조 $skill/references → $TARGET_DIR/references"
done
echo ""
echo "✅ 설치 완료!  사용법:  /kai-seo-boost [프로젝트경로]  또는 \"검색 노출 극대화 해줘\""

#!/bin/bash
# design-sync 스킬 설치 스크립트
# ~/.claude/skills/ 에 심볼릭 링크를 생성한다.

set -e

SKILLS_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_SKILLS_DIR="$HOME/.claude/skills"

echo "📦 design-sync 스킬 설치 시작..."
echo "소스: $SKILLS_DIR"
echo "스킬 대상: $TARGET_SKILLS_DIR"
echo ""

for skill in kai-design-sync kai-design-migration; do
  TARGET_FILE="$TARGET_SKILLS_DIR/$skill/SKILL.md"

  if [ -e "$TARGET_FILE" ] && [ ! -L "$TARGET_FILE" ]; then
    echo "❌ 오류: $TARGET_FILE 이 이미 존재하나 심볼릭 링크가 아닙니다."
    echo "   백업 예: mv \"$TARGET_FILE\" \"$TARGET_FILE.backup\""
    exit 1
  fi

  mkdir -p "$TARGET_SKILLS_DIR/$skill"
  ln -sf "$SKILLS_DIR/$skill/SKILL.md" "$TARGET_FILE"
  echo "✓ 스킬 $skill → $TARGET_FILE"

  # 참조 문서 디렉터리도 함께 링크 (SKILL.md가 references/* 를 상대 경로로 읽음)
  if [ -d "$SKILLS_DIR/$skill/references" ]; then
    ln -sfn "$SKILLS_DIR/$skill/references" "$TARGET_SKILLS_DIR/$skill/references"
    echo "✓ 참조 $skill/references → $TARGET_SKILLS_DIR/$skill/references"
  fi

  # 스크립트 디렉터리 (kai-design-migration 의 ui-contract.py 등)
  if [ -d "$SKILLS_DIR/$skill/assets" ]; then
    ln -sfn "$SKILLS_DIR/$skill/assets" "$TARGET_SKILLS_DIR/$skill/assets"
    echo "✓ 자산 $skill/assets → $TARGET_SKILLS_DIR/$skill/assets"
  fi
done

echo ""
echo "✅ 설치 완료!"
echo ""
echo "사용법:"
echo "  /kai-design-sync <레퍼런스경로> [<타겟경로>]"
echo ""
echo "예시:"
echo "  /kai-design-sync /path/to/reference.html"
echo "  /kai-design-sync /path/to/ref-project /path/to/target-project"
echo "  /kai-design-migration /path/to/new-reference   # 기존 앱 디자인 전면 교체 (기능 보존)"

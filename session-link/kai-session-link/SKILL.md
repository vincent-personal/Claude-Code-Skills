---
name: kai-session-link
description: >-
  워크스페이스 폴더에서 연 Claude Code 세션 기록을 그 워크스페이스 안(.claude-sessions/)으로
  옮기고, ~/.claude/projects 쪽에는 폴더 심볼릭 링크를 남기는 스킬. 기록의 수명이 프로젝트와
  같아진다(프로젝트 폴더를 지우면 기록도 지워진다). 한 번 링크하면 그 뒤 새 세션도 자동으로
  워크스페이스에 쌓인다. 세션별 이름·ID·마지막 수정·크기를 표로 보여 주고, 고른 세션을 지운다.
  트리거: /kai-session-link [scan|link|delete|restore] [워크스페이스경로],
  "세션 기록 워크스페이스로 옮겨줘", "세션 용량 보여줘", "필요 없는 세션 지워줘"
allowed-tools:
  - Bash
  - Read
  - AskUserQuestion
---

# kai-session-link — 세션 기록을 워크스페이스에 보관

## 왜 있는가

- Claude Code 는 세션 기록을 `~/.claude/projects/<cwd 인코딩>/<uuid>.jsonl` 에 쓰고,
  `cleanupPeriodDays`(기본 30일)가 지나면 **시작할 때 지운다.** 이름 붙여 쓴 세션이 통째로 사라진다.
- 사용자는 임의의 워크스페이스 폴더에서 세션 여러 개를 이름 붙여(`claude -n xxx`) 열고,
  그 안에 프로젝트 여럿을 두고 일한다 → 기록은 **그 워크스페이스에 속해야** 한다.
- 기록은 크다(수백 MB 짜리도 있다) → 크기를 보여 주고 지울 수 있어야 한다.

## 실측 사실 (2026-10-29 — 바꾸기 전에 다시 재라)

| 사실 | 근거 |
|---|---|
| **파일 단위 링크는 `claude -r` 목록에서 사라진다** | 목록이 `readdir(withFileTypes)` 후 `Dirent.isFile()` 로 거른다 — 링크는 false. 실측: 링크한 "서버워커"가 목록에서 빠졌다 |
| 파일 단위 링크라도 `claude -r <id>` 로 직접 열면 이어진다 | 링크를 따라 읽고, 새 기록도 대상에 붙고, 링크도 유지됐다 |
| **폴더 단위 링크**는 목록에 보인다 | 폴더 안의 파일은 진짜 파일이라 `isFile()` 이 true (본 스킬의 방식) |
| `/clear` 는 새 파일을 시작할 뿐 옛 파일을 줄이지 않는다. `/compact` 는 덧붙인다 | 용량은 파일 삭제로만 준다 |
| 실행 중인 세션: `~/.claude/sessions/<pid>.json` 의 pid 가 살아 있음 | |
| 내장 → 외장 디스크 이동은 복사+삭제 | 실행 중인 세션을 옮기면 그 사이 기록을 잃는다 → **절대 옮기지 않는다** |
| 자동 모드 분류기는 세션 기록을 손으로 옮기는 것을 "기록 변조"로 막는다 | 그래서 모든 조작은 허용 목록에 오른 `session-link.py` 하나로만 한다 |

## 🔴 규칙

1. **세션 기록 조작은 오직 `python3 ~/.claude/skills/kai-session-link/session-link.py` 로만.**
   `mv`·`cp`·`ln`·`rm` 을 손으로 쓰지 않는다 (분류기에 막히고, 막혀야 맞다).
   이 경로는 `~/.claude/settings.json` 의 `permissions.allow` 에 있다 — 경로를 바꾸면 규칙도 바꿔야 한다.
2. **실행 중인 세션이 있는 폴더는 옮기지 않는다.** 스크립트가 거절한다. 우회하지 않는다.
3. **삭제는 사용자 확인 후에만** (`AskUserQuestion` → `--yes`).
4. 전제: `cleanupPeriodDays` 가 충분히 커야 한다(3650). 아니면 사용자에게 알린다.

## ⚡ 실행 절차

`W` = 인자로 받은 경로 > 현재 작업 폴더.

⚠️ 명령은 **아래 그대로 전체 경로로** 쓴다 — 허용 규칙이 명령 문자열의 앞부분
(`python3 ~/.claude/skills/kai-session-link/session-link.py`)과 일치해야 통과한다. 변수로 줄이지 않는다.

### 1. scan (항상 먼저)
```bash
python3 ~/.claude/skills/kai-session-link/session-link.py scan --workspace "$W"
```
W 와 그 하위 폴더에서 연 세션 전부를 표로 보여 준다. 상태:
`🔗 보관됨` · `📦 옮길 대상` · `🟢 실행 중` · `⏳ 방금 쓰임(2분 이내)` · `⚠️ 링크 끊김`(외장 디스크 분리 등)

### 2. link
```bash
python3 ~/.claude/skills/kai-session-link/session-link.py link --workspace "$W"            # --dry-run 으로 미리보기
```
- `~/.claude/projects/<인코딩>` 폴더를 통째로 `W/.claude-sessions/<인코딩>/` 으로 복사 → 내용 비교 검증
  → 원래 폴더를 링크로 바꾼다. 그 뒤 **이 폴더에서 여는 새 세션은 자동으로 워크스페이스에 쌓인다.**
- 하위 폴더(예: `W/api`)에서 연 세션은 별도 인코딩 폴더라 따로 링크된다.
  그 폴더에서 처음 세션을 연 뒤 한 번 더 `link` 하면 된다.
- `memory/` 폴더도 함께 옮겨진다(프로젝트 메모리도 프로젝트와 함께 산다).
- W 가 git 저장소면 `.gitignore` 에 `/.claude-sessions/` 를 넣는다 — **기록에는 비밀값이 들어 있다.**
- 보관 폴더에 `INDEX.md`(이름↔ID 색인)를 쓴다.

**⏸️ "실행 중인 세션이 있어 건너뜀"** 이 나오면 — 이 스킬을 부른 세션 자신도 실행 중이므로
W 의 루트 폴더는 W 안의 세션에서는 링크할 수 없다. 사용자에게 이렇게 안내한다:
> W 에서 연 세션을 모두 닫고, **다른 폴더**에서 연 세션(예: `Skills/`)에서
> `/kai-session-link link <W>` 를 실행하십시오. 한 번만 하면 이후 새 세션은 자동입니다.

### 3. delete (용량 관리)
1. scan 표에서 크기를 보여 주고, 지울 세션을 사용자에게 고르게 한다 (`AskUserQuestion`, multiSelect).
2. 미리보기 → 확인 → 실행:
```bash
python3 ~/.claude/skills/kai-session-link/session-link.py delete --workspace "$W" --id <id 또는 앞 8자리> [--id ...]          # 미리보기
python3 ~/.claude/skills/kai-session-link/session-link.py delete --workspace "$W" --id <...> --yes                            # 실제 삭제
```
실행 중인 세션은 지우지 않는다.

### 4. restore (되돌리기)
```bash
python3 ~/.claude/skills/kai-session-link/session-link.py restore --workspace "$W"
```
링크된 폴더(와 구판 파일 링크)를 `~/.claude/projects` 의 실제 폴더로 되돌린다. 실행 중이면 건너뛴다.

## 알려진 한계

- `claude -r` 의 **모든 프로젝트 보기(Ctrl+A)** 는 프로젝트 폴더를 `isDirectory()` 로 걸러
  링크된 폴더를 빠뜨릴 수 있다. 해당 폴더에서 연 `claude -r` 은 정상이다.
- 보관 폴더(W)가 `~/.claude` 와 다른 착탈식 디스크에 있고, 그 디스크가 빠진 상태에서 **W 에 여전히 들어갈 수 있을 때만**
  링크가 끊긴 채 기록이 안 남는 일이 생긴다. W 자체가 그 디스크 위에 있으면(보통의 경우) W 를 열 수 없으니 해당 없다.
- 링크 대상이 사라진 폴더는 `scan` 에서 조용히 빠진다(끊김으로 표시되지 않는다).

## 보고 형식

scan/link 결과 표를 그대로 보이고, 끝에 한 줄: 보관됨 N개 · 건너뜀 N개(사유) · 합계 크기.

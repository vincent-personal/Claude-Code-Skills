# Claude Code Skills Collection

Claude Code 전역 스킬 모음. 각 스킬 그룹은 독립 폴더로 관리되며, 설치 스크립트로
`~/.claude/skills/` 와 `~/.claude/agents/` 에 심볼릭 링크된다.

## 스킬 그룹

### showcase  📇

프로젝트 하나를 **레퍼런스 자료 한 벌**로 번역한다 — 기술 도면 · 비전문가용 사용법 도면 ·
LinkedIn 캐러셀 · Upwork 포트폴리오 항목 · 케이스 스터디 · 이력서 bullet.
푸는 문제는 *"프로젝트는 많이 하는데 매번 까먹어서 나중엔 레퍼런스를 못 만든다"* 이다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-showcase | `/kai-showcase [프로젝트경로] [--quick\|--text-only]` | 분석 → 질문 6개 → 도면·캐러셀·텍스트 → `<프로젝트>/showcase/` |

**제1원칙: 코드가 답할 수 있는 것은 묻지 않는다.** 스택·규모·기능·아키텍처·배포·기간과
"왜 이렇게 했는가"(CLAUDE.md·핸드오프·긴 커밋 메시지)를 먼저 전부 캐내 초안을 채우고,
사람만 아는 **6개**(왜 시작 / 내 역할 / 고비 / 결과 수치 / 공개 범위 / 노리는 자리)만 묻는다.
무응답은 `🔶` 로 남기고 **그대로 산출** — 미완이라도 남기는 것이 목적이다.

산출 언어는 **영어 주 · 한국어 병기**(각 절 끝 `> 🇰🇷` 인용블록), 캐러셀은 영어만.
채널 규격은 실측 근거로 고정: LinkedIn **1080×1350(4:5) 6~10장**, Upwork **8초 스캔 · 전 필드**,
리크루터 **Problem→Approach→Process→Artifacts→Impact→Learnings + 레이어별 트레이드오프**.

`assets/capture.sh` 는 HTML 을 PNG 로 굽는 하네스다. 2026-09-15 에 실제로 밟은 함정 6가지가
전부 방어책으로 굳어 있다 — Playwright `file:` 차단(Chrome 직접) · **Chrome 미종료(--timeout +
PID kill + 폴링 삼중 방어)** · 사용자 Chrome 충돌(프로필 분리) · fullPage 부재(Pillow 트림) ·
다크모드/애니메이션/lazy 이미지(래퍼가 고정) · 한국어 조사 줄바꿈(`word-break: keep-all`).
실측: page ~8초 · fixed ~6초 · 1080×1350 → **2160×2700**.

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/showcase/install.sh
```

---

### demo-images  📸

앱 기능 하나를 **홍보 카드용 자료 한 벌**로 만든다 — 시뮬레이터에서 기능을 직접 조작하며 화면을 차례로 캡처하고,
조작 설명서와 인스타 캐러셀용 인물 이미지 3장(시작·중간·끝)의 **복사해 바로 쓰는 단독 프롬프트**를 쓴다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-create-demo-images | `/kai-create-demo-images <기능 설명>` | 캡처 `NN-*.png` + `README.md` + `promo-image-prompts.md` → `<프로젝트>/docs/screenshots/<기능>/` (git 제외) |

실사용자 계정이 로그인된 기기를 쓰면 **시작 전 상태 기록 → 끝나고 복원 → 대조**한다. 한글은 idb 로 입력되지 않으므로
앱 안의 칩·프리셋으로 같은 흐름을 보인다. 도우미 `assets/sim.sh`(탭·스와이프·캡처·포인트 배율 환산).

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/demo-images/install.sh
```

---

### meeting-to-spec

고객 미팅 녹취록을 다부서(BA → 운영 → 시장/마케팅 → 개발 → 사장) 파이프라인으로
분해하여 데모/MVP 직전까지 사용 가능한 사양 문서 세트(7개 파일)를 생성한다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-meeting-to-spec | `/kai-meeting-to-spec <폴더> [--auto]` | 녹취록 폴더 → output/ 7개 산출물 |

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/meeting-to-spec/install.sh
```

설치 스크립트는 다음을 수행:
- `~/.claude/skills/kai-meeting-to-spec/SKILL.md` 심볼릭 링크 생성
- `~/.claude/agents/spec-advisor.md` 심볼릭 링크 생성 (Opus PM/BA 자문)

대화형 모드는 단계마다 게이트 확인, `--auto` 모드는 spec-advisor에게 모호한 질문 위임.

---

---

### design-sync  🎨

레퍼런스 디자인으로 Angular 앱의 디자인 시스템을 만든다. **시점에 따라 두 스킬**로 나뉜다.

| 스킬 | 명령 | 언제 | 역할 |
|---|---|---|---|
| kai-design-sync | `/kai-design-sync <레퍼런스> [<타겟>]` | 프로젝트 **초기** (빈 앱) | 토큰 추출 → 테마(spartan·PrimeNG·Ionic) → Playground → 규칙 문서화 |
| kai-design-migration | `/kai-design-migration <레퍼런스> [<타겟>]` | **이미 구현된 앱**의 디자인 전면 교체 | 전수 조사 → 기능 계약 스냅숏 → 매핑 → design-sync 위임 → 웨이브 이주(계약 diff·빌드·커밋) → 옛 스타일 제거 |

kai-design-migration의 핵심은 **기능 보존**이다. `assets/ui-contract.py`가 바꾸기 전후 템플릿의 행동 표식을
**파일별 개수**로 대조한다. 대상은 이벤트·폼·라우트·상태·접근성·조건/반복·슬롯·i18n·`data-testid`·HostListener·코드 내비게이션이다.
사라진 표식은 복구하거나, 파일과 개수를 지정해 사유를 장부에 적어야 웨이브가 통과된다.
이 대조는 누락 탐지 안전망의 한 층이며, 라우트 계약·빌드·테스트 관문과 함께 쓴다.
라우트·URL·서비스 로직은 건드리지 않는다. 작업은 전용 브랜치에서 하며, 웨이브마다 커밋하고 push는 하지 않는다.

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/design-sync/install.sh
```

### design-check

이미 만들어진 프론트엔드의 **화면 전부를 계측**해 디자인 결함을 찾아 순서대로 고친다.
Angular(SSR/CSR) · Ionic · React · Vue · Next · Svelte · **Flutter** · 네이티브 —
데스크탑 브라우저든 모바일 브라우저든 모바일 네이티브든 표면을 가리지 않는다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-design-check | `/kai-design-check [프로젝트경로]` | 표면 판별 → 계측 → 오탐 제거 → 레퍼런스 대조 → 수정 → 재계측 → 교차 검증 → 문서화 |

잡는 것: 화면 벗어남 · 요소 겹침 · 고정 바에 가려짐 · 글자 잘림 · **색 대비(WCAG AA)** ·
**패딩/정렬 근접 불일치(OCD 항목)** · 터치 타깃 · 오버레이(포커스·Escape·겹침) ·
애니메이션(동작 줄이기) · SSR 상태코드 · **디자인 원본과의 글자 단위 대조**

계측 어댑터 3종 + 대조기 1종:
- `web/` DOM 좌표 (Angular·Ionic·React·Vue·Next)
- `flutter/` 위젯 트리 rect + 프레임워크 오버플로 오류
- `pixel/` 스크린샷 픽셀 — **표면 무관**, 네이티브도 된다
- `refdiff/` 레퍼런스 ↔ 구현 글자 단위 대조

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/design-check/install.sh
```

### mobile-native

웹 앱 화면을 **데스크톱을 줄인 반응형이 아니라 네이티브 모바일 앱(iOS·Android) 수준**으로 다시 설계·구현한다.
**모바일 웹 뷰만 바꾸고 데스크톱은 절대 바꾸지 않는다**(1440 Before/After 나란히 비교가 완료 조건).

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-mobile-native | `/kai-mobile-native {화면경로\|전체}` | 목록 → 375px·데스크톱 Before 촬영 → 디자이너(design-critique, Fable)+advisor 진단 → 공용 틀 먼저 재설계 → 구현 → 4모드(ko·en·zh·다크) After 재검토 → design-review 다듬기 → 시험·빌드·교차 검증 |

지키는 것: 빈 공간·불필요한 요소 제거 · 그리드·표 "위치만 바꾸기" 금지(표현 자체를 모바일용으로) ·
정보·스크롤·폼은 다이얼로그 대신 전체 화면 드로워·바텀 시트 · 주 행동은 엄지 위치(FAB·하단 바) ·
같은 줄 높이 통일 · 터치 44px · 다국어·다크

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/mobile-native/install.sh
```

### user-scenario

화면을 "버튼이 동작하나"가 아니라 **실제 사용자가 자기 일을 끝까지 끝낼 수 있나**로 검수한다.
사용자가 지적하기 전에 설계 공백·흐름 결함을 먼저 찾는 것이 합격 기준이다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-user-scenario | `/kai-user-scenario {기능·화면}` | 역할·일 정의 → 실제 규모 데이터 → Side X 로 여정 직접 수행 → 14관점 시나리오 → 엄격 판정(기대값 없는 PASS 금지) → 수정·재수행 → 보고 전 물음 |

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/user-scenario/install.sh
```

### database  🗄️ *(도메인 그룹)*

**데이터베이스 도메인**의 스킬을 모으는 그룹. 앞으로 백업·복제·튜닝 등이 여기 붙는다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-db-migration | `/kai-db-migration {어느 DB를 · 어디에서 · 어디로}` | DB 하나를 **완전 동일하게** 이전하고 **실측으로 증명** |

스키마·테이블·컬럼·인덱스·제약·**외래키·뷰·프로시저·함수·트리거·이벤트** + **데이터 전량**을
1:1 로 옮긴다. 9개 GATE 로 되어 있고, 핵심은 **GATE 2 대소문자(`lower_case_table_names`) 판정**이다 —
이것을 먼저 재지 않으면 옮긴 뒤 앱이 `table doesn't exist` 로 깨진다. **실제로 겪었다.**

검증은 3층 전부 통과해야 완료: **객체 수(종류별)** · **전 테이블 실제 `count(*)`** ·
**🔴 앱 경로 그대로 실접속**. 행수만 맞으면 완료로 보고하지 않는다.

설치:
```bash
bash /Volumes/KAIFACUN/Projects/Skills/database/install.sh
```

---

### job-manager

task-manager 의 **경량 쌍둥이** — 속도 최우선 잡 큐. 같은 디렉터리 상태 모델(`docs/jobs/`)을 쓰되
등록은 초경량(백그라운드 sonnet 워커, 검색 4회 상한), 실행은 순차 1개씩 난이도별 모델 라우팅
(easy=sonnet / hard=opus / max=fable) 워커가 추적 기반 작업 목록을 만들어 체크오프로 완수한다.
완수 후 목록은 지우고 `## 결과` 요약만 남겨 done/ 으로. 교차 검증(kai-gen)은 hard·max 만.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-job-add | `/kai-job-add {명령}` | 명령 → 빠른 스캔 → 잡 파일 등록 (즉시 턴 종료) |
| kai-job-run | `/kai-job-run` | FIFO 순차 완수 (분석→목록→구현→빌드→커밋→결과 요약) |

설치:
```bash
bash {이 repo}/job-manager/install.sh
```

---

### task-manager

**파일-per-task** 작업 관리. 어느 프로젝트에서도 `/kai-task-add`, `/kai-task-run`, `/kai-task-clear`, `/kai-task-list` 명령으로
**다중 에이전트 안전한** 작업 큐를 운영한다.

> 🧱 **작업 1개 = 파일 1개** (`docs/tasks/` 디렉터리). 상태는 디렉터리(`todo/`·`doing/`·`done/`·`blocked/`)가
> 권위이고, 전이는 `mv`(원자적 rename)로만 일어난다. 단일 `check-list.md` 공유 쓰기에서 발생하던
> **번호 선점 충돌·동시 쓰기 꼬임이 구조적으로 사라진다.**

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-task-add | `/kai-task-add {설명}` | `docs/tasks/todo/`에 task 파일 1개 추가 (영향 파일 의무, staging→원자적 mv) |
| kai-task-run | `/kai-task-run` | todo/ 의 가장 먼저 만든 작업을 `mv` 원자 선점 → 완수 → `done/` 이동 |
| kai-task-clear | `/kai-task-clear` | `done/` 완료 작업을 `done/archive/`로 정리 |
| kai-task-list | `/kai-task-list` | 미완료(todo·doing·blocked) frontmatter만 스캔하여 FIFO 요약 (읽기 전용) |

설치:
```bash
bash {이 repo}/task-manager/install.sh
```

설치 스크립트는 다음을 수행:
- `~/.claude/skills/kai-task-{add,run,clear,list}/SKILL.md` 심볼릭 링크 생성
- `~/.claude/agents/advisor.md` 심볼릭 링크 생성 (Opus 자문 에이전트)

심볼릭 링크 방식이므로 이 repo를 수정하면 모든 프로젝트에 즉시 반영된다.
기존 `check-list.md` 가 있는 프로젝트는 add/run 첫 실행 시 자동으로 `tasks/` 로 1회 마이그레이션된다.

---

### kai-browser

VERIDA 앱을 브라우저로 검증하는 세 경로. agent-browser CLI(기본·최속) / MCP(대화형) / node 스크립트(토큰 주입·MCP 무관 폴백)를 명시적으로 분리한다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-browser-agent | `/kai-browser-agent {URL/요청}` | agent-browser(vercel-labs) CLI를 Bash로 직접 호출(가장 빠름). ⚠️node 24 필요. 사용법은 `agent-browser skills get core --full` 런타임 참조(하드카피 금지) |
| kai-browser-mcp | `/kai-browser-mcp {URL/요청}` | 글로벌 user-scope Playwright MCP(self-chromium)로 대화형 조작·시각 확인 |
| kai-browser-node | `/kai-browser-node {URL/요청}` | Playwright 라이브러리 스크립트를 node 실행, Supabase API 토큰을 localStorage에 주입(강제 로그인)한 뒤 페이지를 돌며 탐색적으로 검증(화면 덤프 보고 이동·입력·캡처) |

설치:
```bash
bash {이 repo}/kai-browser/install.sh
```

- 두 모드는 독립적이다: node 모드는 공유 프로필을 쓰지 않고 매번 자체 인증(토큰 주입)하므로 MCP의 프로필 잠금과 충돌하지 않는다.
- 전제: 글로벌 Playwright MCP(user scope) + 글로벌 `playwright` 라이브러리. 끊김 이력·재설치 경위는 `dev` 메모리 `project-playwright-mcp-setup` 참조.

### kai-peer-session

두 에이전트(Claude Code · kai-gen)로 한 작업을 나눠 할 때, 서로의 진행을 사람이 옮겨 적는 수고를 없앤다.
**같은 폴더 + 같은 세션 이름**을 열쇠로 삼아 상대 세션의 대화를 찾아 읽는다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-peer-session-kaigen | `/kai-peer-session-kaigen` | **Claude 에서 호출** — 같은 이름의 kai-gen 세션을 읽는다 |
| kai-peer-session-claude | `/kai-peer-session-claude` | **kai-gen 에서 호출** — 같은 이름의 Claude Code 세션을 읽는다 |

설치:
```bash
bash {이 repo}/kai-peer-session/install.sh
```

- 세션 이름 저장 위치: Claude 는 `~/.claude/projects/{cwd}/{uuid}.jsonl` 안의 `custom-title` 레코드
  (파일명에 없다), kai-gen 은 `~/.kai-gen/sessions/{id}/meta.json` 의 `name`.
- 이름 자동 추정: `--name` 이 없으면 **내 쪽 에이전트에서 가장 최근 기록된 세션**을 나로 본다.
  스킬을 부르는 순간 내 대화가 기록되므로 대개 맞지만, 같은 폴더에 내 쪽 세션이 여럿이면
  첫 줄의 추정 결과를 보고 `--name` 으로 덮어쓴다.
- 진단: `python3 {이 repo}/kai-peer-session/peer-session.py --list` — 현재 폴더의 양쪽 이름 일람.
- 상대의 thinking 은 옮겨오지 않는다(사고과정은 결론이 아니다). 도구 호출·결과는 길이를 잘라 요약.

---

### session-net  🕸️

워크스페이스(한 폴더에서 이름 붙여 여는 여러 Claude Code 세션)의 세션들이 **서로를 미리 인지**하게
만든다. 임의 세션에서 한 번만 실행하면 세션 명부를 만들어 살아 있는 세션들에 브로드캐스트하고,
워크스페이스 `CLAUDE.md` 에 "명부 + 같은 워크스페이스끼리만 통신" 규칙을 마커 블록으로 기록한다
(새 세션도 시작부터 인지). 다른 워크스페이스의 동명 세션(검증·어드민 등)에 잘못 묻는 사고를 막는다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-session-net | `/kai-session-net [워크스페이스경로]` | 살아 있는 세션 레지스트리(`~/.claude/sessions/*.json`)에서 W 안 세션만 → uds 소켓 주소로 브로드캐스트(자가확인+ACK) → CLAUDE.md 명부 블록 기록. 재실행 = 갱신 |

설치:
```bash
bash {이 repo}/session-net/install.sh
```

- 주소·소속의 정본은 살아 있는 세션 레지스트리 `~/.claude/sessions/{pid}.json`(name·cwd·소켓)이다.
  W 안 세션만 골라 `uds:/tmp/cc-socks/{pid}.sock` 으로 보낸다 — 다른 프로젝트의 동명 세션은 후보에도
  오르지 않는다. ListAgents 이름·ref 로는 보내지 않는다(폴더를 안 보여 줘 오배송 사고가 있었다).
- 자가확인 머리말("폴더가 W 밖이면 무시하고 회신 금지")은 2차 안전장치로 모든 송신에 붙는다.
- 미접속(💤) 표시는 세션 기록(`~/.claude/projects/*/*.jsonl`)의 `cwd` 필드 실측으로 한다.
- 진단: `python3 {이 repo}/session-net/kai-session-net/session-net.py --workspace {W}` (읽기 전용).

---

### seo-boost  🔎

SSR 홈페이지의 **검색·소셜 미리보기·AI 검색 노출을 한 번에 끝까지** 설정한다. 다루는 범위:
- 페이지별 메타, 진짜 404·noindex
- JSON-LD @graph(@id 로 기관·대표·글을 하나의 실체로 묶음)
- 동적 sitemap·RSS, llms.txt·llms-full.txt(출처 머리말)
- AI 크롤러 전면 개방 robots
- 서버 렌더 OG 이미지(satori+resvg-wasm, 로고가 들어간 URL별 카드)
- Google·네이버·Bing/IndexNow 등록(Side X 로 직접)
- 주간 IndexNow 정기 작업, manifest·아이콘, 한/영 이중언어
- QC·교차 검증·배포 검증, 사이트 밖 신호(GBP·네이버 플레이스·유튜브) 안내

필요한 값은 묻고 진행한다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-seo-boost | `/kai-seo-boost [프로젝트경로]` | 사전 조사 → 질문 → 0~14단계 체크리스트 구현 → 실측 검증 → 등록 → 보고 |

설치:
```bash
bash {이 repo}/seo-boost/install.sh
```

- 원본 실전: KL열린연합교회 랜딩(Angular 21 SSR, 2026-11-17). 구현 예시는 `references/example/`(고유값은 `{{자리표시자}}`).
- 정직 원칙: 순위는 보장하지 않는다. 숨김 텍스트(클로킹)는 금지한다. llms.txt 효과는 입증되지 않았다. IndexNow 는 구글이 받지 않는다.

---

### sermon-correction

한국어 설교 원문을 발표 시간(10/15/20/30분)에 맞춰 축약한 **발표용 교정본**을 만든다.
색상 코딩(보존/삭제/수정/추가/성경구절/배경설명)으로 읽을 부분과 건너뛸 부분을 시각 구분한
HTML(`docs/`)과 Notion 페이지를 생성한다. 원문 전 문장 보존(삭제선 표기)·순서 불변이 원칙.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-sermon-correction | `/kai-sermon-correction` | 설교 원문 → 색상 교정본 HTML + Notion (배경설명·토의 포인트 옵션) |

설치:
```bash
bash {이 repo}/sermon-correction/install.sh
```

- 색상 규칙·검증 체크리스트: `sermon-correction/kai-sermon-correction/references/rulebook.md`
- HTML 템플릿: `sermon-correction/kai-sermon-correction/assets/template.html`

---

## 다중 에이전트 안전성 설계

### 1. 디렉터리 = 상태, `mv` = 원자적 전이

| 디렉터리 | 의미 |
|---|---|
| `todo/` | 미시작 — 착수 가능 |
| `doing/` | 작업중 — 선점됨 (frontmatter `claimed_at`) |
| `done/` | 완료 |
| `blocked/` | 자체 판단으로 막힘 — 사후 확인 권장 |

선점은 `mv todo/X doing/X`. **rename(2)은 원자적**이라 두 에이전트가 같은 작업을 동시에 집어도
한쪽만 성공하고 다른 쪽은 자연히 다음 후보로 넘어간다. (구 `[~]`마커 + Edit재시도 기계장치를 대체)
작업 생성은 `.staging/` 에 완성본을 쓴 뒤 원자적 `mv`로 todo/ 투입 → 부분 작성 파일이 보이는 윈도우 제거.

### 2. 영향 파일 충돌 검사

각 task 파일은 frontmatter `impact_files` 를 의무적으로 갖는다.
task-run은 작업중(`doing/`) 파일들의 impact_files 합집합과 후보의 교집합이 있으면 양보한다(id 작은 쪽 우선).

```yaml
---
id: 20260529-143000-a3f
title: Header 리팩터링
impact_files:
  - src/header.ts
  - src/header.scss
predecessors: []
---
```

→ 여러 백그라운드 에이전트가 동시 운영되어도 같은 파일을 두 에이전트가 동시 편집하지 않음.

### 3. FIFO 실행 + 선행조건

ID가 `YYYYMMDD-HHMMSS-...` 라 **파일명 정렬 = 생성순 = 실행순**. 가장 먼저 만든 작업이 먼저 실행된다.
frontmatter `predecessors` 에 선행 작업 id를 적으면, 그 작업들이 모두 `done/` 에 들어오기 전까지 후행은 착수되지 않는다.

### 4. 좀비 선점 자동 복구

`doing/` 파일이 30분 이상 갱신되지 않으면 좀비로 간주, `todo/` 로 되돌린다.
에이전트 충돌·중단으로 인한 영구 락을 방지. `.staging/` 의 고아 temp도 함께 청소.

### 5. Build Lock

`.claude/build.lock` 파일로 동시 빌드 직렬화. 다른 에이전트가 빌드 중이면 최대 5분 대기 후 진행.

### 6. 사용자 작업 잠금

`{SESSION_ROOT}/.claude/user.lock` 파일 존재 시 task-run 즉시 종료.
```bash
touch .claude/user.lock    # 사용자 작업 시작
rm .claude/user.lock        # 작업 끝나면 해제
```

### 7. Git 충돌 완화

task-run의 git 단계는 `pull --rebase` 후 커밋, 실패 시 최대 3회 재시도. 커밋 메시지는 `feat(ops {id접미}): 제목`.

### 8. 컨텍스트 절감

완료 작업은 `done/` 에 격리되어 더는 읽히지 않는다. add/run/list 모두 **본문을 통째로 읽지 않고**
frontmatter만 `awk '/^---$/{c++;next} c==1'` 로 추출한다. 작업 1건 처리에 전체 목록을 로드하던 낭비가 사라진다.
완료 정리(아카이브)는 **task-run에서만** 수행한다.

---

## 워크트리 절대 금지

과거 사고로 검증된 규칙: `git worktree add` 와 워크트리/원본 동기화 금지.
모든 작업은 git 루트의 원본 파일에서만 수행. `realpath` 로 검증 강제.

---

## Tier 기반 advisor 호출

| Tier | 조건 | 처리 |
|---|---|---|
| 🟢 1 | 5줄 이하 미세 수정, 리네이밍 | Sonnet 단독 |
| 🟡 2 | 기존 패턴 반복, 7일 내 유사 자문 | 기존 파일 참조 |
| 🔴 3 | 새 기능, 구조 변경, DB, 보안 | **advisor(Opus) 계획 → Sonnet 구현** |

`advisor.md` 가 `~/.claude/agents/` 에 자동 설치되어 Tier 3 작업의 Opus 자문 제공.
advisor 응답에서 새로 발견된 영향 파일은 task 파일의 `impact_files` 에 즉시 append.

---

## 세션 루트 자동 탐지 (SESSION_ROOT)

각 스킬은 git 루트가 아니라 **세션 루트**를 탐지한다 (하위 프로젝트에 tasks/ 가 생기는 것을 방지):
1. Claude Code 시스템 컨텍스트의 `Primary working directory` 값 우선
2. 없으면 현재 위치에서 상위로 올라가며 **가장 상위의 CLAUDE.md** 디렉터리

4개 스킬의 Step 0 탐지 블록은 **글자 그대로 동일**하다 (미묘한 차이가 곧 "파일이 두 곳에 생기는" 버그).
탐지된 루트 기준으로 `docs/tasks/` 디렉터리를 관리한다.

---

## 새 스킬 그룹 추가

`Skills/` 아래에 새 폴더를 만들고 동일한 구조로 작성:
```
Skills/
  task-manager/      ← 기존
  some-other-group/  ← 새로 추가
    install.sh
    skill-name/
      SKILL.md
    ...
```

---

## 알려진 한계

| 한계 | 완화 방법 |
|---|---|
| advisor의 영향 파일 식별이 불완전할 수 있음 | task-add 단계에서 사용자가 명시 |
| git push race condition (5개+ 에이전트) | `pull --rebase` + 3회 재시도, 그래도 빈번하면 에이전트 수 줄이기 |
| 영향 파일 미기재 항목은 안전망 우회 | task-add가 의무화하지만 사용자가 임의 편집 시 무력화 |
| 백그라운드 에이전트 5개 운영 시 충돌률↑ | **1~2개 운영 권장** |

### kai-openai — 타 모델 교차 검증·토론

Claude 의 결론을 **비-Anthropic 계열 모델**(OpenAI·DeepSeek·GLM 등)에게 적대적으로 검증받고,
불일치 시 최대 3라운드 토론으로 수렴시킨다. kai-gen MCP 서버를 통해 호출한다.

- 서버 둘: 로컬 `mcp__kai-gen__*`(stdio, 파일 읽기 가능) / 원격 `mcp__kai-gen-remote__*`(https://kaigen.kaifacun.com/mcp, 파일 못 읽음)
- 전제: 그 기기의 Claude Code 에 kai-gen MCP 가 등록되어 있어야 한다(`/mcp` 로 확인).
  원격은 Bearer 토큰이 필요하며, 토큰은 git 에 두지 않는다(kai-gen 저장소의 `.kaigen-remote.env`).

설치:
```bash
ln -s {이 repo}/kai-openai/SKILL.md ~/.claude/skills/kai-openai/SKILL.md
```

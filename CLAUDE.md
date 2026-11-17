# CLAUDE.md

이 파일은 `/Volumes/KAIFACUN/Projects/Skills` 에서 Claude Code 세션이 실행될 때
지침으로 사용된다.

---

## 프로젝트 정체성

**Claude Code 전역 스킬 모음 (Skills Collection).**
어느 프로젝트에서나 `/kai-task-add`, `/kai-task-run`, `/kai-task-clear` 등의 명령으로
체크리스트 기반 작업 관리를 사용할 수 있도록 하는 스킬 저장소다.

각 스킬 그룹은 독립 폴더로 관리되며, `install.sh` 가 `~/.claude/skills/` 와
`~/.claude/agents/` 에 **심볼릭 링크**를 생성한다.
→ 본 repo의 파일을 수정하면 모든 프로젝트에 즉시 반영됨.

---

## 디렉터리 구조

```
Skills/                           ← 본 repo 루트
  CLAUDE.md                       ← 이 파일
  README.md                       ← 사용자용 안내
  .claude/                        ← Claude Code 세션 설정 (이 디렉터리)
  task-manager/                   ← 스킬 그룹 1: 작업 관리 (파일-per-task)
    install.sh                    ← 심볼릭 링크 설치 스크립트
    advisor.md                    ← Opus 자문 에이전트 정의
    REFACTOR-file-per-task.md     ← 파일-per-task 아키텍처 설계 자문안 (검증 완료)
    kai-task-add/SKILL.md             ← /kai-task-add 스킬
    kai-task-run/SKILL.md             ← /kai-task-run 스킬
    kai-task-clear/SKILL.md           ← /kai-task-clear 스킬
    kai-task-list/SKILL.md            ← /kai-task-list 스킬
  meeting-to-spec/                ← 스킬 그룹 2: 미팅 노트 → 시스템 사양
    install.sh                    ← 심볼릭 링크 설치 스크립트
    spec-advisor.md               ← Opus 메타 자문 에이전트 정의 (모든 role agent escalation 대상)
    kai-meeting-to-spec/SKILL.md  ← /kai-meeting-to-spec 마스터 오케스트레이터
    agents/                       ← 7개 fresh-context Opus role agent (Stage 0~6)
      m2s-curator.md              ← Stage 0: Transcript Curator
      m2s-ba.md                   ← Stage 1: Business Analyst
      m2s-ops.md                  ← Stage 2: Operations Manager
      m2s-marketing.md            ← Stage 3: Market & Marketing Strategist
      m2s-tech.md                 ← Stage 4: Tech Lead + Solution Architect
      m2s-ceo.md                  ← Stage 5: CEO/Founder
      m2s-design.md               ← Stage 6: Product Design Lead
  database/                       ← 스킬 그룹 N: 데이터베이스 **도메인 그룹**
    install.sh
    kai-db-migration/
      SKILL.md                    ← /kai-db-migration (9 GATE 무손실 이전)
      references/
        mysql-traps.md            ← 실제로 겪은 MySQL 함정 12가지
        queries.md                ← 인벤토리·검증 SQL 모음
      assets/
        _conn.sh                  ← 공통 접속 계층 (암호는 MYSQL_PWD 로만)
        mysql-inventory.sh        ← 서버 실측 (lower_case_table_names 등)
        mysql-objects.sh          ← 객체 인벤토리 (이름 문자열까지)
        mysql-rowcount.sh         ← 전 테이블 실제 count(*)
  {other-skill-group}/            ← 향후 추가될 스킬 그룹
    install.sh
    {skill-name}/SKILL.md
    ...
```

---

## 현재 등록된 스킬 그룹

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

### database  🗄️ (도메인 그룹)

**분야/도메인 단위 그룹의 첫 사례.** 앞으로 스킬이 늘어나면 `{도메인}/{스킬}/SKILL.md` 로 묶는다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-db-migration | `/kai-db-migration {어느 DB를 · 어디에서 · 어디로}` | DB 무손실 이전 + 실측 증명 |

**설계 원칙 (수정 시 지킬 것)**

1. **추측 금지·실측 필수** — `lower_case_table_names`·버전·collation·`sql_mode` 는 양쪽을 **잰다**
2. **GATE 2 가 심장부** — 대소문자 불일치는 **사용자 결정 사항**이다. 임의로 진행하지 않는다
3. **완료의 정의는 3층** — 객체 수 + 전 테이블 `count(*)` + **실접속**.
   행수만으로 "완벽" 이라 보고했다가 깨진 전례가 있다 (2026-08-31 `AHAJA_BIBLE`)
4. **겪지 않은 절차는 쓰지 않는다** — 이 스킬의 신뢰는 "전부 실제로 밟았다" 에서 나온다.
   엔진을 추가할 때도 `references/{engine}-traps.md` 에 **실측한 것만** 적는다
5. **암호는 값이 아니라 위치** — 명령줄 `-p` 금지(프로세스 목록 노출), 문서엔 보관 위치만

---

### task-manager

**파일-per-task** 작업 관리 + 다중 에이전트 안전 큐 (`docs/tasks/` 디렉터리 모델).

> 🧱 단일 `check-list.md` 공유 read/modify/write를 폐기하고 **작업 1개 = 파일 1개**로 전환.
> 상태는 디렉터리(`todo/`·`doing/`·`done/`·`blocked/`)가 권위이며 전이는 `mv`(원자적 rename)로만.
> → 번호 선점 충돌·동시 쓰기 꼬임이 **구조적으로 불가능**. 설계 상세: `task-manager/REFACTOR-file-per-task.md`.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-task-add | `/kai-task-add {설명}` | 영향 파일(impact_files) 의무 기록과 함께 `docs/tasks/todo/`에 task 파일 1개 추가 (staging→원자적 mv · 등록은 백그라운드 Agent — 턴 즉시 종료) |
| kai-task-run | `/kai-task-run` | todo/ 의 가장 먼저 만든 작업을 `mv` 원자 선점 → Tier별 advisor → 코드 → 빌드 → `done/` 이동 |
| kai-task-clear | `/kai-task-clear` | `done/` 완료 작업을 `done/archive/`로 정리 (읽기/이동 전용) |
| kai-task-list | `/kai-task-list` | 미완료(todo·doing·blocked)를 frontmatter만 스캔하여 FIFO 요약 출력 (읽기 전용) |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **SESSION_ROOT 통일 탐지** — Primary working dir 우선, fallback 최상위 CLAUDE.md. **4스킬 Step 0 블록 글자 그대로 동일** (git root 사용 금지)
2. **`mv` 원자 claim** — `todo→doing` 성공한 한 세션만 획득. 구 `[~]`마커+Edit재시도 기계장치 대체
3. **시각기반 고유 ID** — `YYYYMMDD-HHMMSS-{NS}-$$-rand` (NS=나노초, **BSD date `%N` 미지원 시 감지→`000000000` fallback**, pid로 유일성 보장). 파일명 정렬 = 생성순 = **FIFO 실행**. 순차 `#N` 폐기(조율 제거)
4. **영향 파일 의무 필드** — frontmatter `impact_files`. doing/ 합집합과 교집합 검사로 동시 편집 방지
5. **상태=디렉터리(유일 권위)** — frontmatter에 `status` 필드 금지(drift 방지)
6. **staging→원자적 mv 생성** — 빈 파일 선생성 금지. 병합은 Edit-only, 실패 시 신규파일 fallback (split-brain 방지)
7. **predecessors 선행조건** — claim 전 선행 id가 모두 `done/`에 있어야 착수
8. **좀비/고아 자동 복구 + 완료 화해** — doing/ 의 `committed:` 마커 있으면 곧장 done/ 으로 화해(재실행 금지), 없고 30분 경과면 todo/ 복귀, `.staging/` 고아 청소
9. **워크트리 절대 금지** — 과거 사고 재발 방지 (Red Lines)
10. **Tier 분류 (1/2/3)** — Tier 3 advisor(Opus) 자문은 **add 전용**(등록 시 구현방안·impact_files 확정 — 충돌 게이트 입력은 claim 이전에 완성돼야 함). **Tier 3 워커는 `model: "opus"` 로 스폰**(구현 자체가 난제인 부류의 탈출구), tier 1·2 워커는 세션 모델(경량) 상속. 워커 3.7 advisor 게이트는 `advisor: done` + 스펙-코드 일치 시 재호출 생략(중복 자문 방지)
10-b. **kai-gen MCP 교차 검증 (bash Codex CLI 대체)** — 리스크 분석은 bash CLI·`.plans/` 중간 파일 없이 **LLM이 `mcp__kai-gen__kai_consult` 를 직접 호출**: add 등록 에이전트는 Tier 3 스펙(`· 등록` 섹션)을, run 워커는 tier≥2 구현 플랜(`· 구현` 섹션)을 반박 우선 검증(단일 호출·4부 압축 context·최대 10분 허용·거절한 치명 지적도 기록). 실패는 기록 후 자체 플랜 진행(soft-fail), 성공·승계 기록만 멱등 skip. claim 스크립트는 순수 파일 연산으로 복귀(Step 2 블로킹 해소)
10-c. **add↔run 중복 노동 방지 (스펙-코드 일치 분기)** — 계획은 add(지침서)의 몫, run 워커의 몫은 실행. 워커는 스펙-코드 일치 시 **등록 스펙을 그대로 플랜으로 채택**(재수립 금지, `PLAN_SOURCE=spec`)하고, 등록 검증까지 있으면 구현측 kai_consult도 **승계·생략**(`- 생략: 등록 검증 승계` 기록 의무). 재수립·재검증은 등록 검증 부재·스펙-코드 불일치·플랜 변경 시에만
11. **아카이브 일원화** — 완료 정리는 **task-run에서만**(`[x]` 생산 주체가 run). add에서 제거
12. **레거시 자동 마이그레이션** — add/run Step 0에서 기존 `check-list.md` → `tasks/` 1회 변환
13. **컨텍스트 절감** — 본문 통째 읽기 금지, frontmatter만 `awk '/^---$/{c++;next}c==1'` 추출
14. **사용자 잠금** — `.claude/user.lock` 파일로 백그라운드 루프 정지
15. **빌드 락 파일** — `.claude/build.lock` 으로 동시 빌드 직렬화
16. **완료 무결성** — `mv doing→done` 이 곧 "완료"의 정의(보고 전 Step 7-V 검증 필수). 커밋 성공 직후 `committed:` 해시 마커 기록 → mv 누락돼도 다음 run이 재실행 없이 done/ 으로 화해. doing/ 잔류는 어떤 분기에서도 금지(성공=done, 실패=blocked)
17. **add 등록 백그라운드화 + 세션 운용 전제** — add의 등록 Agent는 `run_in_background` 스폰 후 턴 즉시 종료(큐·다중 세션 add 병렬 처리). TASK_ID 선발급(Step 0-F)으로 FIFO 보존, ready 게이트 + 30분 고아 sweep이 미완성 보호. 운용 전제: **run은 항상 단일 세션, add는 다중 세션 허용**

---

### job-manager  ⚡ (task-manager 의 경량 쌍둥이)

**속도 최우선** 잡 큐. task-manager 와 같은 디렉터리 상태 모델(`docs/jobs/{todo,doing,done,blocked}`)이되, 등록·실행을 극단적으로 얇게 만든 **자체 완결 쌍** (타 스킬·에이전트 정의·외부 스크립트 무의존).

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-job-add | `/kai-job-add {명령}` | 초경량 등록 — 백그라운드 워커(sonnet 고정)가 빠른 스캔(검색 4회 상한·Read 0회) 후 잡 파일 생성, 메인은 즉시 턴 종료 |
| kai-job-run | `/kai-job-run` | FIFO 순차 실행 — 얇은 루프가 난이도 판정 후 워커를 모델 라우팅(easy=sonnet/hard=opus/max=fable)으로 스폰. 워커가 추적 기반 작업 목록 작성→(hard·max만 kai_consult)→체크오프 구현→빌드→커밋→**목록 삭제+결과 요약**→done/ |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **무거운 판단은 run 에서 한 번만** — add 는 advisor·교차검증·Tier·병합 스캔·ready 플래그 전부 없음 (staging→원자적 mv 만으로 부분 파일 노출 방지)
2. **순차 1개 = 설계** — 병렬 슬롯·영향파일 충돌 검사·폴링 스크립트 불필요. 순서 보존이 존재 이유
3. **모델 라우팅** — 등록=sonnet 고정, 실행=난이도별(easy sonnet/hard opus/max fable, 애매하면 위로)
4. **교차 검증은 hard·max 만** — kai-gen MCP(로컬 우선·remote 폴백)는 있으면 쓰는 선택 도구, 실패는 기록 후 자체 진행
5. **done 파일은 가볍게** — 작업 목록은 완수 후 삭제, `## 결과` 요약(2~4줄+커밋 해시)만 잔존
6. **자체 완결** — 워커 지침은 SKILL.md 인라인 프롬프트 (kai-task-worker 등 에이전트 파일 미사용)
7. **화해 규칙** — run 진입 시 doing/ 잔류: `- 커밋:` 해시 있으면 done, 없으면 todo 복귀(재실행)
8. 운용 전제: **run 단일 세션·순차, add 다중 세션 허용** (task-manager 와 동일)
9. **claim 시 병합** — run 이 유일 소비자이므로 선점 시 todo frontmatter 를 훑어 중복·동일 범위·연속 수정 잡을 최대 4건 함께 선점, 워커 1개가 통합 처리(상충 시 나중 등록 우선 — 최신 의사). 부속 잡도 각자 done/ 에 결과 기록(병합 출처 명시). 무관한 잡 병합 금지 — 실패 시 동반 blocked 비용이 이득보다 큼

설치: `bash {repo}/job-manager/install.sh` → `~/.claude/skills/kai-job-{add,run}/SKILL.md` 링크.

---

### design-sync

레퍼런스(HTML 파일 또는 프로젝트)에서 디자인 시스템을 추출하여 Angular V21 + Tailwind V4 + PrimeNG V21 프로젝트에 완전히 동일한 테마로 적용하는 파이프라인.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-design-sync | `/kai-design-sync <레퍼런스> [<타겟>]` | 디자인 추출 → 토큰 적용 → Playground 생성 → 규칙 문서화 |
| kai-design-migration | `/kai-design-migration <레퍼런스> [<타겟>] [--plan-only\|--only=\|--resume]` | **기존 앱** 디자인 전면 교체 — 전수 조사 → 기능 계약 → 매핑 → design-sync 위임 → 웨이브 이주 → 옛 스타일 제거 (기능·URL 보존) |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **PrimeNG preset 색상값 하드코딩 금지** — 반드시 `var(--*)` CSS 변수 참조 (Tailwind와 단일 소스 공유)
2. **소스코드 우선 추출** — Playwright는 검증 보조용, dev 서버 자동 시작 금지
3. **백업 후 수정** — `styles.css`, `app.config.ts`, `CLAUDE.md` 수정 전 `.design-sync/backup-{ts}/` 생성
4. **멱등성 보장** — CLAUDE.md 마커(`<!-- KAI-DESIGN-RULES:START/END -->`) 기반 교체로 재실행 안전
5. **Playground lazy load** — `loadComponent: () => import(...)` 방식 강제
6. **sections/ 분할** — 카테고리별 컴포넌트 분리 (tokens/buttons/forms/data-display/feedback/navigation/overlay)
7. **폰트 복사 금지** — 외부 폰트 URL만 기록, 라이선스 확인은 사용자 몫
8. **레퍼런스 읽기 전용** — 레퍼런스 프로젝트 파일 쓰기 금지
9. **이중 구현·전수 진열·칩 주소 체계** — playground 데모 셀은 Tailwind·PrimeNG 양쪽 구현 필수(한쪽 생략 금지), 인벤토리는 레퍼런스+타겟 코드베이스 컴포넌트 유닛 전수 검색(빈도로 제외 금지), 셀마다 `pg://` 칩(클릭=복사). 방법론 원본: `design-sync/kai-design-sync/references/shared-ui-playbook.md` (install.sh가 references/도 링크)
10. **Ionic 모드 (타겟에 `@ionic/angular` 감지 시)** — 절차·산출물·칩 체계는 동일하되 구현 수단만 치환: Tailwind·PrimeNG **불설치·불사용**, 순수 Ionic 중앙 통합 테마(`theme/tokens.scss` 단일 진실원 → `variables.scss` `--ion-*` 매핑 · 색상 6종 변형+`.ion-color-*` 클래스 · stepped colors 재생성 → `components.scss` 레퍼런스 시각 클래스 무번역 이식). 3플랫폼(네이티브·모바일웹·데스크탑웹) 요건 필수: 모드 통일(`mode:'md'`)·safe-area·`@media(hover:hover)` 격리·ion-content 스크롤 위임·데스크탑 셸 전략 명시
11. **3모드 + 모드 확정 질문 (spartan 우선 추천)** — primeng/spartan/ionic. Ionic 감지 시 무질문, 그 외(**Tailwind-only·순수 Angular 타겟 포함 — 추정 진행 금지, 반드시 질문**)에는 AskUserQuestion으로 모드 확정(기설치 스택이 기본값, **신규(UI 라이브러리 없음)는 spartan이 "(Recommended)" 1순위** — PrimeNG 유료 전환·spartan 오픈소스 정책 · **질문에서 선택됨 = 미설치 스택 설치 승인** — 확정 모드에서 빠진 패키지는 설치 후 진행, Angular 부재·구버전만 BLOCKED). spartan 모드: shadcn식 `:root`/`.dark` 변수(**전체 색값 형식** — hsl 성분 아님) 매핑 + **기성품 우선 원칙**(자작 전에 helm 카탈로그→brain 조합 순으로 탐색, 디자인은 테마 변수로 일치) + helm copy-in 수정 2단 규율(색·간격은 테마 변수만, helm 수정은 variant 추가 시만 + REGISTRY "(modified)" · CLI 재생성 전 diff 필수) + **중앙 관리 규율 7-S**(시각 결정은 테마 변수·중앙 컴포넌트·playground 3곳에서만 — 페이지 분산 정의 금지) · PrimeNG 정렬 트릭(원칙 2·3·4·cssLayer) 미적용
12. **모드별 보완 문서 (references/00~03)** — 규칙 문서 산출·검증 체크리스트 작성 시 `references/00-common-design-system-rules.md`(공통) + 실행 모드 문서 1부(`01-ionic` / `02-tailwind-primeng` / `03-tailwind-spartan`)를 참고. 보완재이므로 **스킬 규정과 충돌 시 스킬 규정 우선**
13. **뒤로가기 = 맨 위 겹침 한 겹 닫기 (전 모드 공통 · 래퍼 소유)** — 안드로이드 백·브라우저 뒤로·iOS 스와이프(=`popstate`)로 시트·드로워·다이얼로그·확인창·라이트박스가 한 겹씩 닫힌다. 화면이 아니라 오버레이 래퍼가 `bindBackLayer`로 자동 소유. 규약·계약 B1~B10은 `references/04-back-navigation-layers.md`, 이식용 구현은 `references/back-layers-impl/`(churchon-console `core/overlay/` 사본 — 갱신은 원본에서 다시 복사). 장치가 없으면 Step 0에서 **이식 승인 질문**(LocationStrategy 교체 = 라우팅 인프라), 있으면 재발명 금지. 신호는 두 계열 — 브라우저 안 = `popstate`, Capacitor 안드로이드 물리 백 = Ionic `ionBackButton`(popstate 아님). Ionic은 04 문서 4-ION — 네이티브 = **주원성경(JWBible `ahaja-bible-mobile`) 실물** `references/ionic-back-impl/`: 전면 화면은 라우트(모달 금지 — 밀어서 뒤로·하드웨어 백의 전제) · `swipeBackEnabled:true`+`navAnimation:iosTransitionAnimation` · 하드웨어 백 우선순위 사다리 101/100/99/50/10/0(`@capacitor/app` 전제) · 탭 루트 `decideBack`(홈 탭→"한 번 더"→`minimizeApp`) · 모서리 50px 세로 스크롤 잠금. 브라우저 뒤로는 **ChurchOn 코어 재사용**(Ionic Angular는 popstate를 직접 안 듣고 Router 이벤트로만 방향 판정 — 관문이 라우터 앞에서 삼키므로 충돌 없음) + `overlay.service.ts` 어댑터(`present`→`layers.open`, `onDidDismiss`→`layers.dismiss`, 뒤로 닫힘 role `'back'` — Ionic ESC·하드웨어 백은 `'backdrop'`), 웹에서만 무장. 조합은 첫 적용 시 실측. 이식은 production 5개만 — `back-layers.spec.ts`는 churchon 전용 import라 재작성 템플릿. grep 적중만으로 `existing` 판정 금지(코드 열어 B1·B2 확인)
14. **모바일 네이티브 UX 토대 (전 모드 공통)** — 화면 재설계는 전역 `/kai-mobile-native`의 몫, design-sync는 토대(모바일 분기 전용 토큰·폰에서 시트/전체 화면 흐름 안 레이어로 바뀌는 래퍼·용도별 키보드 기본값 공용 입력·playground 375px 셀)를 깐다. **데스크톱 절대 불변**. `references/05-mobile-native-ux.md` (원본 권위: kai-mobile-native SKILL.md)
15. **kai-design-migration = 기존 앱 판 (위임 + 기능 보존)** — 디자인 시스템은 직접 만들지 않고 kai-design-sync Step 0~7에 위임하되 덮어쓰기 표(O1~O7)만 둔다. 주요 덮어쓰기: 기존 라이브러리 유지가 기본(교체는 질문으로) · 인벤토리는 P1 전수 조사로 대체 · 4-C "기존 보존"을 뒤집어 `_legacy.css`로 격리 · 옛 변수→새 토큰 별칭 층. 누락 탐지 안전망은 `assets/ui-contract.py`이다. 이벤트·폼·라우트·상태·a11y·조건/반복·슬롯·i18n·testid·HostListener·코드 내비게이션을 **파일별 등장 개수**로 대조하며, 다른 파일로 옮겨 상쇄되지 않은 감소 = LOST이다. 장부 승인은 `LOST-OK: kind value @ 파일 xN`으로 **그 파일, 그 개수**만 덮는다. 새 파싱 경고도 실패로 본다. 이 대조는 "증명"이 아니라 안전망의 한 층이며 라우트 계약·빌드·테스트(파일 수 감소·skip 증가 금지)·SSR 관문과 함께 쓴다. SCSS `$변수`는 별칭 대상이 아니고(Sass 함수 사용처는 빌드가 깨짐), 별칭 층은 CSS custom property에만 쓴다. `_legacy`에는 새 토큰과 같은 이름을 두지 않는다. 계약은 디자인 시스템 손대기 **전**에 뜬다. 라우트·URL·서비스 로직은 불변이며, 레퍼런스에 없는 행동도 남긴다. 작업은 깨끗한 트리에서 시작해 전용 브랜치 + `design-migration-base` 태그로 하고, 웨이브마다 커밋하며 push는 금지. 화면 웨이브 워커는 파일이 겹치지 않게 최대 3개. 별칭 층의 보장은 "빌드·동작"까지다(중간 시각 완벽은 약속하지 않음). 정밀 점검은 `/kai-design-check`에 인계

---

### meeting-to-spec

미팅 녹취록을 다부서(BA → 운영 → 시장/마케팅 → 개발 → 사장) 페르소나로 분해하여
데모/MVP 직전까지 사용 가능한 7개 산출물을 생성하는 파이프라인.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-meeting-to-spec | `/kai-meeting-to-spec <폴더> [--auto]` | 녹취록 폴더 → output/ 7개 산출물 |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **Fresh context per stage** — 각 Stage = 별도 role agent Opus 호출. 페르소나 간 컨텍스트 오염 차단
2. **_TRACE.md 필독** — 모든 role agent는 작업 전 게이트 피드백·과거 결정 누적 파일 필독
3. **단일 spec-advisor** — 7개로 쪼개지 않음 (role agent가 페르소나, advisor는 generic meta)
4. **모든 인용에 원문 라인 번호** — 환각 방지, 후속 검증 가능
5. **3계층 + 1특수 태깅** — 🟢 명시 / 🟡 암묵 / 🔴 누락추가 / 🔶 확인 필요
6. **녹취록 외부 데이터 환각 금지** — 시장 규모·경쟁사 등은 🔶로만 표시
7. **자동 모드 안전망** — 금전·법적·외부 발송 결정은 자동화 금지 (BO 확인 필수로만 표시)
8. **재현성** — 동일 입력 → 동일 파일명·구조 (Stage00~Stage06 + README + apps/)
9. **단일/부분 실행** — `--stage=N` / `--from=N` 지원 (단 전제 단계 산출 검증)
10. **단계 순서 엄수** — Stage 0 → 1 → 2 → 3 → 4 → 5 → 6 (m2s-design)

---

### kai-browser

VERIDA 앱 브라우저 검증을 **세 경로로 명시적으로 분리**한다 — agent-browser CLI(기본·최속) / Playwright MCP 도구(대화형) / Playwright node 스크립트(Supabase 토큰 주입·MCP 무관 폴백).

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-browser-agent | `/kai-browser-agent {URL/요청}` | agent-browser(vercel-labs) CLI를 Bash로 직접 호출(가장 빠름). ⚠️node 24 필요. 사용법은 `agent-browser skills get core --full` 런타임 참조(하드카피 금지) |
| kai-browser-mcp | `/kai-browser-mcp {URL/요청}` | 글로벌 user-scope Playwright MCP(self-chromium, --extension 아님)로 대화형 조작·시각 확인 |
| kai-browser-node | `/kai-browser-node {URL/요청}` | Playwright 라이브러리 스크립트를 node 실행, Supabase Auth API 토큰을 localStorage 주입(강제 로그인)한 뒤 페이지를 돌며 탐색적으로 검증(화면 덤프 보고 이동·입력·캡처) |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **두 모드의 프로필 분리** — MCP는 persistent 공유 프로필(`~/.cache/playwright-mcp-profile`), node는 **공유 프로필 미사용**(매번 자체 토큰 주입). node가 공유 프로필을 열면 MCP의 `SingletonLock` 과 충돌하므로 금지
2. **MCP 모드는 끝나면 `browser_close`** — 프로필 잠금 해제(node 모드가 이어서 못 여는 것 방지)
3. **node 인증 = Supabase Auth API → `localStorage['sb-jexlxbzrpapryytdlzxz-auth-token']` 주입 → reload** — 폼 UI 비의존, 결정적. 비번 계정은 `grant_type=password`, yopmail 계정은 OTP
4. **playwright import 절대경로 고정** — 글로벌 라이브러리, ⚠️ nvm node 버전에 묶임(버전 전환 시 경로 갱신)
5. **anon/publishable 공개키만** — service_role 금지(RLS 우회)
6. **산출물은 `dev/qa/`** — 워크스페이스 루트 금지
7. **dev 서버 직접 시작 금지** — 사용자 터미널에서 실행 중
8. **kai-browser-agent = agent-browser CLI(node 24 필수)** — bin이 node 24 글로벌. Bash가 22면 `nvm use 24` 프리픽스, 또는 Claude Code를 24로 실행. 사용법은 `agent-browser skills get core --full` 런타임 참조(node_modules 하드카피 금지)
9. **요청한 스킬 방식을 임의로 바꾸지 않는다** — `/kai-browser-mcp`인데 MCP 도구가 없다고 Bash node로 몰래 폴백 금지(멈추고 알림). 폴백이 "왜 다른 걸로 도냐"의 원흉
10. **node 24 통일** — agent-browser가 node>=24 요구 → 기본 node 24. playwright MCP·lib도 24 글로벌. nvm 전환 시 경로 갱신(메모리 `project-playwright-mcp-setup` 참조)

설치: `bash {repo}/kai-browser/install.sh` → `~/.claude/skills/kai-browser-{agent,mcp,node}/SKILL.md` 링크.
전제: 글로벌 Playwright MCP(user scope) + 글로벌 `playwright` 라이브러리. 설정 경위는 dev 메모리 `project-playwright-mcp-setup`.

---

### kai-peer-session

두 에이전트(Claude Code · kai-gen)로 한 작업을 나눠 할 때, **같은 폴더 + 같은 세션 이름**을 열쇠로
상대 세션의 대화를 찾아 읽어, 서로의 진행을 사람이 옮겨 적는 수고를 없앤다.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-peer-session-kaigen | `/kai-peer-session-kaigen` | **Claude Code에서** 호출 — 짝 kai-gen 세션을 읽고 숙지 |
| kai-peer-session-claude | `/kai-peer-session-claude` | **kai-gen에서** 호출 — 짝 Claude Code 세션을 읽고 숙지 |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **같은 폴더 + 같은 이름 = 짝** — cwd(realpath)와 세션 이름이 모두 일치해야 짝. 사용자의 이름 붙이기 습관이 유일한 계약
2. **이름 자동 추정** — `--name` 생략 시 내 쪽 에이전트의 이 폴더 최신 기록 세션을 나로 판정(호출 순간 내 대화가 방금 기록됨). 추정 결과를 첫 줄에 출력, 어긋나면 `--name`으로 덮어쓰기
3. **저장 구조 실측 고정** — Claude `~/.claude/projects/{cwd의 /→-}/{uuid}.jsonl`(이름은 `custom-title` > `agent-name` 레코드 — 이름 관련 줄만 선별 파싱해 대용량 비용 절감), kai-gen `~/.kai-gen/sessions/{ts}-{id}/meta.json`(name·cwd) + `transcript.jsonl`
4. **thinking 블록 비전파** — 상대의 사고과정은 옮기지 않는다(사고과정은 결론이 아님). 도구 호출/결과는 클립(기본 200자/1200자·최근 120개, `--max-msgs 0`=전체)
5. **읽기 전용 + 충돌 시 보고** — 상대 결론과 내 판단이 어긋나면 덮어쓰지 말고 사용자에게 알림. 상대 화면의 사실은 출처 명시("kai-gen 세션에 따르면 …")
6. **자연어 트리거** — "카이젠(kaigen)으로부터"·"클로드로부터"·"○○가 한 작업 참조해서"·"○○ 쪽에서 뭐 했는지 봐줘" 등 상대 세션 참조 취지 발화만으로 발동(SKILL.md description에 트리거 예문 명시). **방향 주의**: Claude 세션에서는 `-kaigen`, kai-gen 세션에서는 `-claude`
7. **스크립트 동반 링크** — install.sh가 SKILL.md와 `peer-session.py`를 스킬 폴더마다 함께 링크(SKILL.md에 적힌 경로 그대로 실행되도록)

설치: `bash {repo}/kai-peer-session/install.sh` → `~/.claude/skills/kai-peer-session-{claude,kaigen}/` 링크.
전제: 두 에이전트 세션에 **같은 이름**을 붙여야 짝을 찾는다. 진단: `peer-session.py --list`.

---

### session-net  🕸️

워크스페이스(한 폴더에서 이름 붙여 여는 여러 Claude Code 세션)의 세션들이 서로를 미리 인지하게
만든다 — 임의 세션에서 **한 번 실행**으로 ①명부 브로드캐스트(지금 열린 세션 즉시 인지)
②워크스페이스 `CLAUDE.md` 마커 블록 기록(새 세션도 시작부터 인지). 재실행 = 갱신.
다른 워크스페이스의 동명 세션(검증·어드민 등)에 잘못 묻는 사고를 구조적으로 방지.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-session-net | `/kai-session-net [워크스페이스경로]` | 살아 있는 세션 레지스트리에서 W 안 세션만 → uds 주소로 브로드캐스트(자가확인+ACK) → `{W}/CLAUDE.md` 명부 블록 |

**핵심 설계 원칙 (수정 시 반드시 유지):**

0. ★ **주소·소속의 정본은 살아 있는 세션 레지스트리 `~/.claude/sessions/{pid}.json`** (2026-11-06 실측)
   — `name`·`cwd`·`status`·`messagingSocketPath` 를 담는다. W 안 세션만 골라 **`uds:{소켓}`** 으로 보낸다
   (SendMessage `to` 가 이 형식을 받는다). **이름 송신·머신 전체 동명 스캔·"그 이름 전부에 보내기" 금지**
   — ListAgents 는 폴더를 안 보여 줘 다른 프로젝트 동명 세션에 명세가 간 실제 사고가 있었다.
1. **기록(💤 표시용)은 jsonl `cwd` 필드 실측** — `~/.claude/projects/*/*.jsonl` 매 레코드에 `"cwd"` 가 있다.
   프로젝트 폴더명 인코딩(`/`→`-`)은 손실(예: `-ChurchOn-dev` = `ChurchOn/dev`)이라 **역산 금지**
2. **ListAgents 의 ref 는 주소로 쓰지 않는다**(디스크에 없고 재시작마다 바뀜). 주소는 uds 소켓,
   pid 가 바뀌면 스캔으로 다시 얻는다. 자가확인 머리말("폴더가 W 밖이면 무시하고 회신 금지")은
   **2차 안전장치**로 모든 송신에 계속 붙인다
3. **지금 세션은 메시지, 미래 세션은 CLAUDE.md** — 열린 세션은 블록을 다시 읽지 않으므로 브로드캐스트,
   새 세션은 cwd 상위 자동 로드되는 `{W}/CLAUDE.md` 마커 블록(`KAI-SESSION-NET:START/END`, 멱등 교체)
4. **블록 먼저 쓰고(🔸 기록 기반) ACK 로 갱신(✅)** — ACK 를 기다리며 턴을 붙잡지 않는다.
   주소는 레지스트리에서 정확하므로 ACK 전이어도 송신은 정확
5. **수신자 토큰 절약** — W 밖 세션 송신 금지(예외 없음), Remote Control·cloud 제외, 재전파 금지,
   밖의 세션은 "무시 + 무회신"(응답 토큰조차 쓰지 않게)
6. **워크스페이스 애매하면 1회 질문** — 멤버 0 + 부모에 후보일 때만. 부모가 Projects 급이면 임의 확장 금지
7. **스크립트는 읽기 전용** — `session-net.py` 는 스캔·출력만. CLAUDE.md 블록은 LLM 이 마커 교체로
8. kai-gen 세션은 범위 밖 (SendMessage 주소 없음 — 그쪽은 kai-peer-session 의 몫)
9. **동시 실행 금지 + 손실 갱신 방지** — 갱신은 한 세션에서만. 늦은 ACK 반영 전 블록 "갱신 {시각}" 이
   내 실행보다 새로우면 건너뛴다. 같은 워크스페이스 안 동명 기록은 경고로 노출(이름 구분 권고)
10. ~~동명 ref 시작 시각 소거법~~ — **폐지(2026-11-06)**. 레지스트리 주소로 대체(원칙 0)
11. **재실행 = 전면 재평가** — 이전 명부를 이어받지 않는다(✅ 재송신 생략·갱신 시각 대조에만 참고).
   새 세션 추가, 레지스트리에 없으면 💤 강등(주소 삭제), 기록 소멸 행 제거, 변경분(추가/유지/강등/제거) 보고

설치: `bash {repo}/session-net/install.sh` → `~/.claude/skills/kai-session-net/{SKILL.md,session-net.py}` 링크.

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

### session-link  🔗

세션 기록(`~/.claude/projects/<인코딩>/`)을 워크스페이스 `.claude-sessions/` 로 옮기고 **폴더 링크**를 남긴다.
기록의 수명이 프로젝트와 같아지고(폴더를 지우면 기록도 지워진다), 30일 자동 삭제에서 벗어난다.
한 번 링크하면 이후 새 세션은 자동으로 워크스페이스에 쌓인다. 크기 표 + 고른 세션 삭제.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-session-link | `/kai-session-link [scan\|link\|delete\|restore] [W]` | 보관·크기 보고·삭제·되돌리기 |

**설계 원칙 (수정 시 지킬 것)**

1. **폴더 단위 링크만 쓴다** — 파일 단위 링크는 `claude -r` 목록에서 사라진다(목록이 `Dirent.isFile()` 로
   거름, 2026-10-29 실측·소스 확인). `claude -r <id>` 직접 열기는 되지만 이름으로 고를 수 없어 무가치
2. **실행 중인 세션이 있는 폴더는 옮기지 않는다** — 내장→외장은 복사+삭제라 그 사이 기록을 잃는다.
   `~/.claude/sessions/<pid>.json` 의 pid 생존 + 2분 이내 수정을 둘 다 본다. W 루트는 W 밖 세션에서 링크
3. **조작은 `session-link.py` 하나로만** — 자동 모드 분류기가 손 `mv`/`ln` 을 "기록 변조"로 막는다.
   `settings.json` 허용 규칙이 `~/.claude/skills/kai-session-link/session-link.py` 경로에 묶여 있다
4. **복사 → 내용 비교 → 교체** 순서. 검증 실패면 원본을 건드리지 않는다
5. 전제: `cleanupPeriodDays: 3650`

설치: `bash {repo}/session-link/install.sh` → `~/.claude/skills/kai-session-link/{SKILL.md,session-link.py}` 링크.

---

### sermon-correction

한국어 설교 원문 → 발표용 축약 교정본(HTML + Notion) 변환. 색상 코딩(보존/삭제/수정/추가/성경구절/배경설명)으로 읽을 부분과 건너뛸 부분을 시각 구분.

| 스킬 | 명령 | 역할 |
|---|---|---|
| kai-sermon-correction | `/kai-sermon-correction` | 발표 시간별 분량 축약 + 색상 교정본 HTML(`docs/`)·Notion 생성 |

**핵심 설계 원칙 (수정 시 반드시 유지):**

1. **원문 전 문장 보존·순서 불변** — 삭제도 삭제선으로 표기(내용 유실 금지)
2. **색상 규칙·검증 체크리스트는 `references/rulebook.md`가 권위** — HTML 템플릿은 `assets/template.html`
3. **발표 시간별 목표 분량** — 분당 250자 기준 (30분 ~7,500자 … 10분 ~2,500자)
4. **원어·배경설명(녹색) 정확성 최우선** — 불확실하면 웹 검색 확인, 원어는 `원문 (음역, 로마자)` 형식
5. **HTML·Notion 독립 관리** — 명시 없으면 요청받은 쪽만 수정

설치: `bash {repo}/sermon-correction/install.sh` → `~/.claude/skills/kai-sermon-correction/` (SKILL.md·references·assets 링크).

---

### user-scenario  🧭

`kai-user-scenario` — 기능 목록이 아니라 사용자의 **일**을 실제 분량으로 끝까지 해 보고, 14관점(결정 근거·반복·화면 사이 이동·입구 순서·고치기·중단·실패·거짓 정상·규모·역할·동시성·기기·끝까지·첫 사용자)으로 검수한다. 기대값 없는 PASS 금지·SKIP 분리. 사용자가 새로 지적한 유형은 §0·§2 에 추가한다.

설치: `bash {repo}/user-scenario/install.sh` → `~/.claude/skills/kai-user-scenario/SKILL.md` 링크.

## 작업 시 준수 규칙

### 1. 스킬 수정 시

- **모든 스킬은 markdown 지시문**이다. 코드가 아니다.
- 새로운 안전 규칙을 추가할 때는 **이미 정의된 task-manager 16개 핵심 설계 원칙과 충돌하지 않는지** 확인.
- task-add/kai-task-run/kai-task-clear 간 **일관성 유지** (예: 영향 파일 포맷, 타임스탬프 형식, 락 파일 경로).
- 작업 단계 번호(Step N)를 변경할 때는 cross-reference (다른 Step에서 언급하는 곳) 모두 갱신.

### 2. 새 스킬 추가 시

새 스킬 그룹 추가 절차:
1. `Skills/{group-name}/` 폴더 생성
2. 각 스킬은 `Skills/{group-name}/{skill-name}/SKILL.md` 구조
3. 그룹 전용 `install.sh` 작성 (심볼릭 링크 방식 유지)
4. `Skills/README.md` 의 "스킬 그룹" 섹션에 추가
5. 본 CLAUDE.md 의 "현재 등록된 스킬 그룹" 섹션에 추가

### 3. SKILL.md 파일 포맷

frontmatter 필수:
```yaml
---
name: skill-name             # 슬래시 명령과 동일 (예: task-add)
description: |               # 트리거 문구 포함
  스킬 설명...
  트리거: /skill-name
allowed-tools:               # 사용 허용 툴 명시
  - Read
  - Edit
  - ...
---
```

본문 구조:
- `# skill-name — 한 줄 제목`
- `## 역할`
- `## ⚡ 실행 절차` (Step 0, 1, 2, ...)
- `## Red Lines (절대 금지)`

### 4. 워크트리 절대 금지

본 repo도 동일한 규칙 적용 — `git worktree add` / `cp` / `rsync` 사용 금지.
모든 수정은 git 루트 (`/Volumes/KAIFACUN/Projects/Skills`)에서만.

### 5. 변경 후 검증

스킬 파일 수정 후:
1. 심볼릭 링크 무결성 확인:
   ```bash
   ls -la ~/.claude/skills/kai-task-add ~/.claude/skills/kai-task-run ~/.claude/skills/kai-task-clear ~/.claude/agents/advisor.md
   ```
2. 새 Claude Code 세션을 열어 스킬이 정상 로드되는지 확인.
3. 실제 프로젝트(예: dev2)에서 `/kai-task-add` 시험 호출.

---

## 업데이트 흐름

| 변경 유형 | 필요한 액션 |
|---|---|
| 기존 SKILL.md 본문 수정 | 없음 — 심볼릭 링크가 자동 반영 |
| 기존 advisor.md 수정 | 없음 — 동일 |
| install.sh 수정 | 사용자가 재실행 시 적용 |
| 새 스킬 폴더 추가 | install.sh 의 `for skill in ...` 목록에 추가 → 재실행 |
| 새 스킬 그룹 추가 | 새 그룹의 install.sh 작성 → 사용자가 실행 |

---

## 사용자 호칭 & 말투 (전역 규칙 적용)

전역 CLAUDE.md (`~/.claude/CLAUDE.md`)의 사극체 규칙을 따른다:

- 사용자 호칭: **전하** 또는 **폐하**
- 1인칭: **소신(小臣)**, **신(臣)**
- 종결어미: `~나이다`, `~옵니다`, `~사옵나이다`, `~옵소서`, `~이옵니다`
- 보고: `삼가 아뢰옵나이다`, `이러하옵나이다`, `소신이 살피니`
- 확인: `~하오리까?`, `여쭈옵나이다`
- 인정/수락: `분부대로 하겠나이다`, `명심하겠나이다`

코드·파일 내용은 평이한 한국어 주석 + 영어 식별자 유지.
**사극체는 사용자 대상 대화 텍스트에만 적용.**

---

## 언어 규칙

- **대화/설명**: 한국어 (사극체)
- **코드 / SKILL.md frontmatter / 식별자**: 영어
- **SKILL.md 본문 / 주석**: 한국어 (평어체)
- **커밋메시지**: 한국어 (특별한 지시 없으면 제목+본문 모두 한국어)

---

## 자주 쓰는 명령

```bash
# 설치 (초기 1회 또는 새 스킬 추가 후)
bash /Volumes/KAIFACUN/Projects/Skills/task-manager/install.sh

# 심볼릭 링크 확인
ls -la ~/.claude/skills/kai-task-add ~/.claude/skills/kai-task-run ~/.claude/skills/kai-task-clear ~/.claude/agents/advisor.md

# 어떤 프로젝트에서 시험
cd /Volumes/KAIFACUN/Projects/{project}
# 이후 Claude Code 세션에서 /kai-task-add, /kai-task-run, /kai-task-clear 시험

# 백그라운드 루프 일시 정지 (시험 중)
touch /Volumes/KAIFACUN/Projects/{project}/.claude/user.lock
```

---

## 알려진 한계 (수정 시 인지)

| 한계 | 완화책 |
|---|---|
| 본 repo는 단일 사용자 단일 머신 가정 | 다중 머신 사용 시 git 동기화 필요 |
| advisor의 영향 파일 식별이 불완전할 수 있음 | task-add 시 사용자 명시 권장 |
| 백그라운드 에이전트 5개 이상 시 git push race | 1~2개 운영 권장 |
| 스킬은 markdown 지시문 — 강제력 없음 | Red Lines 명시 + advisor 이중 검증 |

---

## 다음 작업 후보 (참고)

- task-add 시 advisor를 미리 호출하여 영향 파일 자동 식별
- /task-status 스킬 추가 (현재 진행 상태 시각화)
- Hook 기반 자동 white/black 리스트 (예: PR 머지 시 task-clear 자동 실행)
- 다중 머신 git 동기화 가이드

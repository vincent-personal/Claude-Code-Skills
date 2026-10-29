---
name: kai-design-migration
description: |
  이미 구현된 Angular 앱의 디자인을 새 레퍼런스 스타일로 **전면 교체**하는 전역 스킬 — 모든 기능·URL·정보 구조는 그대로 둔다.
  kai-design-sync(빈 프로젝트에 디자인 시스템을 까는 스킬)의 "기존 앱" 판이다: 기존 앱 전수 조사 → 기능 계약 스냅숏
  → 기존 유닛↔레퍼런스 매핑(레퍼런스에 없는 화면은 기본 컴포넌트로 기존 화면을 재조립) → kai-design-sync 로 새 디자인 시스템
  → 셸·공용 컴포넌트·화면 순 웨이브 이주(웨이브마다 계약 비교·빌드·커밋) → 옛 스타일 제거·검증.
  호출 = 전용 브랜치 생성과 웨이브별 커밋 승인 (push 는 하지 않음).
  트리거: /kai-design-migration, "기존 앱 디자인 전면 교체", "이 앱을 새 레퍼런스 디자인으로 바꿔줘", "디자인 마이그레이션"
  사용법: /kai-design-migration <레퍼런스경로> [<타겟경로>] [--plan-only] [--only=<라우트 접두>] [--resume]
allowed-tools:
  - Bash
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Agent
  - AskUserQuestion
---

# kai-design-migration — 기존 앱 디자인 전면 교체 (기능 보존)

## 역할

**kai-design-sync** 와 **kai-design-migration**은 쓰는 시점이 다르다.

| | kai-design-sync | kai-design-migration |
|---|---|---|
| 대상 | 빈(초기) 프로젝트 | 이미 화면·기능이 있는 앱 |
| 산출 | 디자인 시스템 + playground + 규칙 | 위 전부 **+ 기존 모든 화면을 새 디자인으로 다시 입힘** |
| 핵심 위험 | 토큰·테마 정합 | **기능이 조용히 사라지는 것** |

이 스킬은 디자인 시스템을 직접 만들지 않는다. 그 일은 **kai-design-sync에 위임**한다(P3).
이 스킬이 직접 하는 일은 디자인 시스템 바깥의 네 가지다.
- **기능 계약**: 바꾸기 전에 계약을 떠 두고, 바꾼 뒤에 기계로 대조한다.
- **매핑**: 기존 화면과 컴포넌트를 레퍼런스의 어떤 디자인으로 입힐지 정한다.
- **점진 이주(strangler)**: 웨이브마다 앱이 빌드되고 돌아가는 상태를 유지한다.
- **옛 스타일 제거**: 다 옮긴 뒤 옛 테마의 흔적을 전부 없앤다.

### 제1원칙 — 바뀌는 것은 "겉모습"뿐이다

| 바뀐다 (디자인) | 절대 안 바뀐다 (기능) |
|---|---|
| 템플릿 마크업 구조·클래스 | 라우트·URL·쿼리 파라미터·가드·리졸버 |
| 컴포넌트 스타일 파일 | 서비스·API 호출·상태(signal/store)·폼 검증 규칙 |
| 색·글꼴·간격·반경·그림자·아이콘 | 이벤트 핸들러가 부르는 메서드와 인자 |
| 같은 행동의 **표현 방식**(예: 표 → 카드 목록, 버튼 → FAB) | 화면에 있던 **모든 행동·정보 항목**(레퍼런스에 없어도 남긴다) |
| 오버레이의 모양(가운데 → 시트) | 필드 순서·묶음 (사용자가 바꾸라 하지 않는 한) |
| | i18n 키 · `data-testid` · 권한별 노출 조건(`@if`) |

"레퍼런스의 대응 화면에 그 버튼이 없다"는 이유로 기능을 지우는 것은 **이주가 아니라 기능 삭제**다.

---

## ⚡ 실행 절차

변수: `REF`(레퍼런스) · `TARGET`(기본 = 현재 git 루트) · `MIG={TARGET}/docs/.design-migration`
스크립트: `CONTRACT=~/.claude/skills/kai-design-migration/assets/ui-contract.py`

### P0 — 진입 검증 · 브랜치

1. `REF`·`TARGET` 존재, `TARGET/angular.json` 존재, `REF ≠ TARGET`. 아니면 BLOCKED.
2. **작업 트리가 깨끗해야 한다** — `git -C {TARGET} status --porcelain`이 비어 있지 않으면 BLOCKED.
   커밋할지, stash할지, 중단할지는 사용자가 정한다. 계약 스냅숏과 웨이브 diff가 의미를 가지려면 출발점이 깨끗해야 한다.
3. **스택 하한 사전 점검**: kai-design-sync Step 0이 BLOCKED시키는 조건을 미리 확인해서 일찍 알린다.
   대상은 Angular ≤20, PrimeNG ≤20, Tailwind v3이옵니다.
   이 조건에 걸리면 **업그레이드가 선행 작업**이고 이 스킬의 범위 밖이다.
4. `--resume`이면 `{MIG}/progress.md`를 읽어 마지막으로 끝난 웨이브 다음부터 이어 간다.
   브랜치도 기존 것을 그대로 쓴다. 이후 P1~P3은 건너뛴다(산출물이 이미 있으므로).
5. 브랜치를 만든다. `git -C {TARGET} switch -c design-migration/$(date +%Y%m%d)`
   같은 이름이 이미 있으면 `-2` 같은 접미사를 붙인다.
   시작 커밋에는 태그 `git tag design-migration-base`를 붙인다. P4 라우트 불변 검사의 기준점이다.
   이미 있으면 `design-migration-base-{날짜}`로 붙이고 `progress.md`에 기록한다.
   **워크트리는 금지**하고, 같은 루트에서 브랜치만 바꾼다.

### P1 — 기존 앱 전수 조사 + 기능 계약 (디자인 시스템 손대기 **전**)

> kai-design-sync는 `styles.css`·`app.config.ts`·`app.routes.ts`를 수정한다. 그래서 계약은 반드시 그보다 먼저 뜬다.

**1-a. 기능 계약 스냅숏**
```bash
mkdir -p {MIG}
python3 -I $CONTRACT snapshot {TARGET}/src > {MIG}/contract.before.json
```
이 스냅숏은 행동을 나르는 템플릿 표식을 **파일별 등장 개수까지** 센다. 수집 범주는 다음과 같다.
- 이벤트·양방향 바인딩, 폼 컨트롤
- routerLink·queryParams·fragment
- 상태 바인딩(`[disabled]`·`[required]`·`[hidden]`·`[class.x]` 등)
- 접근성(`aria-*`·`role`·`tabindex`·`for`)
- 조건·반복·빈 목록·기본 분기
- 슬롯(`ngTemplateOutlet`·`pTemplate`·`@defer`)
- i18n 키, `data-testid`
- `.ts`의 `@HostListener`·`host` 이벤트·`router.navigate`·다이얼로그 `open/create`

`.html`, 그리고 `.ts`의 인라인 `template:`(백틱·따옴표 모두)에서 HTML 주석을 빼고 수집한다.
churchon-console 실측으로는 418개 파일에서 15,259건, 파싱 경고 0이었다.

> ⚠️ 이 도구는 기능 보존의 **증명이 아니라 누락 탐지 안전망의 한 층**이다. 템플릿 밖의 동작과 시각적 의미는
> 라우트 계약(1-g)·빌드·테스트·사람 검토가 함께 지킨다. 보고서에서도 "기능 보존 증명"이라 쓰지 않는다.
>
> 스냅숏의 stderr에 **파싱 경고**가 있으면 그 파일 목록을 `progress.md`에 기록한다. 원래부터 있던 경고는 기준선이다.
> diff는 이주가 **새로 만든** 경고만 실패로 본다.

**1-b. 화면 목록**: 라우트 파일을 전부 읽어 화면 표 `{MIG}/screens.md`를 만든다.
표의 열은 라우트 경로, 컴포넌트 파일, lazy 여부, 가드이다.
```bash
grep -rln "Routes\b\|path:" {TARGET}/src --include="*.routes.ts" --include="*routing*.ts" --include="app.config.ts"
```
grep 결과만으로 끝내지 않는다. 라우트 파일을 열어 `loadComponent`·`loadChildren`·children을 끝까지 따라간다.
라우트에 걸리지 않고 열리는 **숨은 화면**도 표에 넣는다. 다이얼로그·드로워·시트로 띄우는 컴포넌트를 찾으려면
`DialogService.open`·`MatDialog.open`·`ModalController.create`·`[(visible)]` 등을 grep한다.

**1-c. UI 유닛 전수**: kai-design-sync Step 2-A의 명령, 즉 셀렉터 전수·`<p-*>` 전수·shared 구조에 아래를 더해
`{MIG}/units.md`를 만든다.
- 화면 안에 손으로 반복 구현된 패턴. 같은 카드·행·배지 마크업이 여러 화면에 있는 경우이며, 공용으로 승격할 후보다.
- 오버레이 전 종(다이얼로그·드로워·시트·확인창·토스트·팝오버·툴팁·로딩).
- 아이콘 세트 사용처.

**1-d. 옛 스타일 지도**: 옛 디자인이 실제로 사는 곳을 전부 적는다. 이 지도가 P5 정리의 체크리스트가 된다.
`{MIG}/legacy-styles.md`에 기록한다.
```bash
cd {TARGET}/src
ls styles* styles/ theme/ 2>/dev/null                                   # 전역 테마
grep -rl "^\s*\$[a-z][\w-]*\s*:" --include="*.scss" .                    # SCSS 변수 정의 (컴파일되면 사라짐 — 별칭 불가)
grep -rlE "#[0-9a-fA-F]{3,8}\b|rgba?\(" --include="*.scss" --include="*.css" --include="*.html" .  # 리터럴 색
grep -rl "::ng-deep\|ViewEncapsulation.None" .                           # 옛 테마 침투·누수
grep -rhoE "styleClass=\"[^\"]*\"" --include="*.html" . | sort | uniq -c | sort -rn | head -30
grep -rl "styles:\s*\[\|styles:\s*\`\|host:\s*{" --include="*.ts" .      # 인라인 스타일·host 바인딩
```

**1-e. Before 촬영 (사용자 서버가 떠 있을 때만)**: 화면 표의 각 라우트를 1440px과 375px에서 찍어
`{MIG}/shots/before/`에 둔다. 촬영 수단은 kai-browser-agent·kai-browser-node 등 기존 경로를 쓴다.
인증이 필요한 화면은 해당 브라우저 스킬의 인증 절차를 따른다.
**dev 서버는 시작하지 않는다.** 서버가 꺼져 있으면 "Before 미촬영"으로 기록하고 진행한다.

**1-f. 기존 테스트 기준선**: `ng test` 또는 프로젝트 테스트 명령을 1회 돌려 통과·실패 수를 `progress.md`에 적는다.
원래 실패하던 테스트는 이 스킬의 책임이 아니다. 대신 새로 깨진 테스트를 구별하는 기준이 된다.
테스트 파일 목록과 건너뛰기 표식 수도 함께 적는다. 건너뛰기 표식은 `xit`·`xdescribe`·`.skip`·`pending`이다.
```bash
find {TARGET}/src -name "*.spec.ts" | sort > {MIG}/tests.before.txt
grep -rcE "\bx(it|describe)\(|\.skip\(|\bpending\(" {TARGET}/src --include="*.spec.ts" | awk -F: '{s+=$2} END{print s}'
```

**1-g. 라우트·환경 계약**: 다음을 `{MIG}/routes.before.md`에 기록한다.
- **정규화한 라우트 트리**: 라우트 파일을 열어 적는다. 항목은 path·redirectTo·pathMatch·matcher·outlet·children·
  lazy 대상·guard·resolver·title이다.
- `app.config.ts`의 `provideRouter` 설정과 LocationStrategy.
- **SSR 여부**: `@angular/ssr`, `server.ts`, prerender 설정을 확인한다.
- **다크모드 방식**: 토글 클래스, `prefers-color-scheme`, 초기화 위치를 확인한다.
- **모션 설정**: `prefers-reduced-motion` 처리 여부를 확인한다.

P4의 라우트 관문과 P5의 SSR·다크모드 확인이 이 문서를 기준으로 한다.

### P2 — 매핑 (기존 → 레퍼런스)

`{MIG}/mapping.md`를 만든다. 이 문서가 이주의 설계도이고, P4 워커들이 받는 유일한 디자인 지시다.

**2-a. 유닛 매핑표**

| 기존 유닛 | 레퍼런스 대응 | 판정 | 비고 |
|---|---|---|---|
| `app-member-card` | ref `.card-profile` | 🟢 직접 대응 | |
| 손 구현 상태 배지 (6곳) | ref `.badge` | 🟢 + 공용 승격 | `app-status-badge` 신설 |
| `p-table` 회원 목록 | ref 목록 행 | 🟡 표현 변경 | 데스크톱 표 유지, 폰은 행 목록 |
| 날짜 범위 선택기 | (없음) | 🔶 합성 | 레퍼런스 입력·팝오버 토큰으로 조립 |

판정 기호의 뜻은 다음과 같다. 🔶 항목은 Step 8 보고에 목록으로 남긴다.
- 🟢 레퍼런스에 그대로 있음
- 🟡 레퍼런스에 비슷한 것이 있어 표현만 바꿈
- 🔶 레퍼런스에 없음 — **레퍼런스 디자인 언어(토큰·기본 컴포넌트)로 합성**

**2-b. 화면 원형 매핑**: 각 화면을 원형 하나로 분류한다.
원형은 목록 · 상세 · 폼 · 대시보드 · 설정 · 인증 · 빈 상태/오류 · 마법사 · 캘린더/보드 · 기타 중에서 고른다.
그다음 같은 원형의 레퍼런스 화면을 짝지어 **레이아웃 문법**을 빌려 온다. 빌려 오는 것은 머리 구조, 필터 위치,
주 행동 위치, 빈 상태 표현이다.
레퍼런스에 같은 원형이 없으면 가장 가까운 원형과 토큰으로 조립한다.
**화면의 내용**(항목·행동·필드 순서)은 기존 화면에서 가져온다. 레퍼런스 화면에서 가져오지 않는다.

**2-c. 웨이브 계획**: 의존 순서대로 화면을 묶는다.
- W0 셸·레이아웃(헤더·사이드바·탭바·페이지 머리)
- W1 공용 컴포넌트·오버레이 래퍼
- W2 이후 화면 묶음

화면 묶음은 같은 기능 폴더끼리, 묶음당 3~8화면으로 한다. 묶음 사이에는 **파일이 겹치지 않아야 한다.**

`--only=<라우트 접두>`이면 화면 웨이브를 그 접두의 화면으로 한정한다.
P1 조사와 계약은 여전히 앱 전체로 뜬다(기준선).
W0·W1은 디자인 시스템이 없으면 함께 수행하고, 이미 이주된 앱(`--resume`)이면 건너뛴다.
나머지 화면은 `screens.md`에 "범위 밖"으로 표시한다. 이 경우 P5의 별칭 층·`_legacy.css` 삭제는
**하지 않는다**(미이주 화면이 아직 쓰므로).

**`--plan-only`면 여기서 멈추고 보고한다.** 보고 대상은 screens·units·mapping·웨이브 계획이다.

**2-d. 사용자 확인 (AskUserQuestion 1회, 질문 묶음)**
1. **UI 라이브러리**: 기존 라이브러리 유지를 추천한다. 라이브러리 교체(예: PrimeNG → spartan)는 모든 화면의
   컴포넌트 API가 바뀌는 별도 규모의 작업이므로 명시적으로 고를 때만 한다.
   교체를 고르면 W1에서 래퍼를 새 라이브러리로 다시 만들고, 화면 웨이브에서 옛 라이브러리 import를 걷어 낸다.
2. 🔶 합성 항목이 많으면(10개 이상) 그대로 진행할지, 레퍼런스를 보강한 뒤 재개할지(`--resume`) 묻는다.
3. kai-design-sync Step 0의 질문(모드·뒤로가기 층 승인)은 **같은 호출에 묶는다**. 질문을 두 번 하지 않는다.

### P3 — 새 디자인 시스템 (kai-design-sync 위임)

`~/.claude/skills/kai-design-sync/SKILL.md`를 Read하고 Step 0~7을 실행한다. 단, 아래 **덮어쓰기**를 적용한다.

| # | design-sync 원래 규정 | migration 덮어쓰기 |
|---|---|---|
| O1 | Step 0 모드 결정 규칙 | P2-d 답을 그대로 쓴다. 기존 라이브러리 유지가 기본이며 다시 묻지 않는다 |
| O2 | Step 2·2-A 인벤토리 | P1 `units.md`와 P2 `mapping.md`로 대체한다(상위 집합). playground 셀은 매핑표의 모든 행을 진열하고, 🔶 합성 유닛도 셀로 만든다 |
| O3 | Step 4-C "기존 내용 보존" | **반대로 한다.** 옛 전역 스타일을 `_legacy` 파일로 격리하고, 웨이브마다 줄여 가다가 P5에서 삭제한다. 순서는 아래 "O3 순서"로 고정한다 |
| O4 | (없음) | **별칭 층** `src/styles/_legacy-aliases.css`. 대상은 **옛 CSS custom property에 한한다**(`--old-primary: var(--accent)`). SCSS `$변수`는 별칭 대상이 아니다(아래 "SCSS 변수 처리"). 리터럴 hex도 별칭이 불가하므로 해당 화면 웨이브에서 처리한다 |
| O5 | Step 6 playground | 그대로 하되, 각 셀 캡션에 매핑표의 기존 유닛 이름을 적는다(`← app-member-card`) |
| O6 | Step 7-B CLAUDE.md 블록 | 그대로 쓰고, 마커 블록 끝에 한 줄을 더한다: "디자인 이주 진행 중 — 미이주 화면은 `docs/.design-migration/progress.md` 참조" (P5에서 제거) |
| O7 | Step 8 보고 | 생략한다. 최종 보고는 이 스킬의 P6에서 한 번만 한다 |

**O3 순서 (고정)**
1. design-sync Step 4-A 백업이 끝난 뒤에 시작한다.
2. 기존 진입 스타일 파일(`styles.css/scss`)의 내용을 분류한다.
   - `@use`·`@forward`·`@import`
   - 전역 규칙(`body`·`.dark`·라이브러리 덮기)
   - 토큰 정의(`:root { --* }`)
3. 전역 규칙은 `_legacy.*`로 옮긴다.
   단, **새 토큰과 이름이 같은 custom property 재정의는 옮기지 않는다.** 옮기면 새 토큰을 뒤집는다.
   그런 정의는 제거하고, 옛 이름이 필요하면 별칭 층(O4)으로 넘긴다.
4. 진입 파일의 import 순서는 **design-sync import(토큰·테마) → `_legacy` → `_legacy-aliases`**로 고정한다.
   `@use`/`@import` 위치 규칙(파일 맨 앞)을 지킨다.
5. P3 빌드로 확인한다.

**SCSS 변수 처리**: Sass `$변수`는 컴파일 시점 값이다. 그래서 `darken($x, 8%)`·`rgba($x, .2)`·맵·믹스인 인수에
`var(--token)`을 넣으면 **빌드가 깨진다.**
1-d에서 찾은 SCSS 변수의 사용처를 두 부류로 나눠 `legacy-styles.md`에 적는다.
- **(가) CSS 선언 값에 그대로 쓰는 경우**: `!default` 여부와 `@use` 구조를 확인한 뒤에만
  `$x: var(--token)`으로 재정의한다.
- **(나) Sass 함수·연산에 쓰는 경우**: 원래 값을 유지하고, 해당 규칙을 화면 웨이브에서 토큰 CSS로 직접 바꾼다.

> **약속의 범위**: 별칭 층이 보장하는 것은 "웨이브마다 앱이 **빌드되고 돌아간다**"는 것까지다.
> 미이주 화면이 옛 모양 또는 반쯤 섞인 모양으로 보이는 것은 정상이다. "중간에도 시각적으로 완벽"을 약속하지 않는다.

P3 끝: `ng build`가 통과해야 한다 → 커밋 `디자인 이주 P3: 새 디자인 시스템·별칭 층`.

### P4 — 웨이브 이주

웨이브마다 같은 고리를 돈다. **이주 → 계약 비교 → 빌드·테스트 → 커밋.**

**4-a. 화면 하나를 이주하는 규칙 (워커·메인 공통)**
- 템플릿을 새 디자인 시스템으로 다시 쓴다. 공용 컴포넌트·래퍼·토큰만 쓰며, 페이지 레벨에서 새 시각값을 정의하는 것은
  design-sync 규칙대로 금지한다.
- 그 컴포넌트의 **스타일 파일도 교체**한다(`*.scss`·`styles:`·`host:`).
  `::ng-deep`으로 옛 테마를 덮던 규칙, 리터럴 색, PrimeNG `styleClass` 문자열도 이때 정리한다.
- `.ts`는 **바뀌어도 되는 줄**만 고친다. 허용 대상은 다음과 같다.
  - `imports: []`
  - 표현 전용 `input()`·`computed()` (예: 폰 여부, 펼침 상태)
  - 아이콘 이름
  - 쓰지 않게 된 UI 모듈 import 제거

  서비스 호출·폼 정의·검증·라우팅·상태 로직은 손대지 않는다. 표현 전용 상태를 새로 둘 때는 기존 상태를 읽기만 한다.
- 이벤트 핸들러는 **같은 메서드를 같은 인자로** 부른다. 래퍼로 감싸면서 이벤트 이름이 바뀌는 경우
  (`(click)` → `(clicked)`)는 허용하지만, 계약 diff에 나오므로 장부에 적는다.
- 반응형·폰 표현은 kai-design-sync 05 문서의 토대를 쓴다. 화면 단위의 깊은 모바일 재설계는 이 스킬이 아니라
  나중에 `/kai-mobile-native`가 맡는다.

**4-b. 실행 방식**
- **W0·W1은 메인 세션이 순차로 직접** 처리한다. 영향 반경이 앱 전체이기 때문이다.
- **W2 이후 화면 웨이브**는 짧은 수명의 워커(`Agent`, 기본 sonnet, 어려운 화면은 opus)에게 나눠 맡긴다.
  - 동시 실행은 **최대 3개**이고, 각 워커의 파일 집합은 서로 겹치지 않아야 한다.
  - 워커가 받는 지시: 담당 파일 목록, mapping.md의 해당 행, `docs/design-rules.md`, 4-a 규칙, "shared/·routes·app.config는 수정 금지".
  - 워커는 빌드·커밋을 하지 않는다. 빌드는 메인이 웨이브 단위로 한 번에 돌린다.
  - 공용 컴포넌트가 더 필요해지면 워커는 고치지 말고 보고만 한다. 메인이 W1 보강으로 처리한 뒤 그 화면을 재개한다.

**4-c. 웨이브 관문 (전부 통과해야 커밋)**
```bash
python3 -I $CONTRACT snapshot {TARGET}/src > {MIG}/contract.after.json
python3 -I $CONTRACT diff {MIG}/contract.before.json {MIG}/contract.after.json --ledger {MIG}/progress.md
```
1. **계약 diff exit 0.**
   - LOST가 나오면 먼저 **복구**를 시도한다.
   - 정당한 변화일 때만 `progress.md` 장부에 승인 한 줄을 적는다. 형식은
     `LOST-OK: <kind> <value> @ <src 기준 파일경로> x<개수> — 사유 (W{n})`이다.
     승인 범위는 **그 파일, 그 개수**에 한한다. 다른 파일이나 더 많은 감소는 다시 실패한다.
     정당한 변화의 예: 래퍼 이벤트 이름 변경, 폰/데스크톱 분기용 표현 `@if` 정리, 같은 기능을 공용 컴포넌트가 내부에서 처리.
     "공용 컴포넌트가 처리"를 사유로 쓸 때는 그 대체 표식이 after 스냅숏에 있는지 확인하고, 그 표식을 사유에 적는다.
   - 사유 없는 LOST, 그리고 새로 생긴 파싱 경고는 관문 실패다.
   - MOVED는 래퍼 분리라면 정상이며, 훑어보기만 한다.
2. **라우트 불변 (장부 승인 불가 · 위반 시 BLOCKED)**: 다음 diff가 비어야 한다.
   `git diff design-migration-base -- '*.routes.ts' '*routing*.ts' 'src/app/app.config*.ts' 'src/main*.ts' 'src/server.ts'`
   예외는 P3이 추가한 playground 라우트 항목 **하나와 design-sync 배선 줄뿐**이다.
   design-sync 배선 줄은 테마 provider, 그리고 승인된 뒤로가기 층 LocationStrategy이다.
   그 밖의 줄이 diff에 있으면 위반이다. 1-g 라우트 트리와도 대조한다.
   `design-migration-base`는 P0 시작 커밋에 붙인 태그다.
3. **로직 불변 점검**: 이번 웨이브의 `.ts` diff에서 4-a 허용 범위 밖 변경이 없는지 확인한다.
   아래 grep으로 먼저 걸러 낸다. 적중이 있으면 해당 줄을 열어 보고, 허용 범위가 아니면 되돌린다.
   ```bash
   git diff HEAD -- '*.ts' ':!*.spec.ts' | grep -E '^[-+][^-+]' | grep -E 'inject\(|constructor|subscribe|\.set\(|\.update\(|\.patchValue|Validators|FormBuilder|fb\.|http|navigate|\.open\(|\.create\(|async |await ' 
   ```
4. `ng build` 통과. SSR 프로젝트(1-g)면 server build·prerender까지 통과해야 한다.
5. **테스트**: 기준선(1-f) 대비 **새 실패 0**이어야 한다. 아래 셋도 함께 지킨다.
   - **테스트 파일 수 감소 0**
   - **건너뛰기 표식 수 증가 0**
   - 표현을 단언하는 테스트(CSS 클래스·DOM 모양)는 새 마크업에 맞춰 고쳐도 된다.
     **행동을 단언하는 테스트는 약화·삭제 금지**다. 고친 테스트는 장부에 한 줄씩 적는다.
6. 통과하면 `progress.md`에서 해당 화면을 ✅로 표시하고 `_legacy.css`에서 이제 안 쓰는 규칙을 덜어 낸다.
   그다음 커밋한다: `디자인 이주 W{n}: {묶음 이름} ({k}화면)`.

빌드는 동시에 하나만 돈다(`.claude/build.lock` 관례).
관문 실패가 두 번 반복되면 그 화면은 `progress.md`에 ⛔로 남기고 다음으로 넘어간다. 원인은 보고에 적는다.

### P5 — 옛 스타일 제거 · 전역 검증

1. 1-d 지도를 처음부터 다시 grep한다. 화면 코드 안의 리터럴 색, `::ng-deep` 옛 테마 덮기, 옛 `styleClass`,
   옛 SCSS 변수 사용이 남았으면 처리한다. 의도적으로 남기는 것은 사유와 함께 기록한다.
2. **별칭 층 제거**: `_legacy-aliases.css`의 옛 변수 이름을 grep해서 사용처가 0이면 파일을 삭제한다.
   사용처가 남았으면 그 화면은 미완료다.
3. `_legacy.css`가 비었으면 삭제하고 import를 제거한다.
   라이브러리를 교체했다면 옛 패키지를 제거한다(package.json 변경은 보고에 고지).
4. 앱 레벨 아이콘을 Iconify로 통일했는지 grep으로 확인한다(design-sync 핵심 원칙 7).
   아이콘 교체는 표현 변경이다. 다만 **눌리는 아이콘**은 이름표(`aria-label`)·툴팁·클릭 대상·키보드 동작을 그대로 지켜야 한다.
   계약의 `a11y`·`event` 항목이 이를 잡는다.
4.1 **SSR·다크모드·모션**: 1-g 기준으로 다음을 확인한다.
   - SSR: server build와 hydration이 깨지지 않는다. 브라우저 API는 `isPlatformBrowser` 안이나 이벤트 핸들러 안에서만 쓴다.
   - 다크/라이트: 둘 다 렌더링된다. 서버가 떠 있으면 두 모드를 촬영한다.
   - 모션: `prefers-reduced-motion`을 지킨다.
4.2 **폼 오류 노출**: 폼 화면마다 invalid·touched 상태에서 오류 문구가 보이고 `aria-describedby`로 연결되는지 확인한다.
   방법은 서버가 떠 있으면 실제 조작, 아니면 템플릿 확인이다.
5. CLAUDE.md 마커 블록의 "이주 진행 중" 줄(O6)을 제거한다.
6. 전체 계약 diff를 한 번 더 돌린다(exit 0). 이어서 `ng build`와 전체 테스트를 돌린다.
7. **After 촬영**: 사용자 서버가 떠 있으면 1-e와 같은 라우트와 폭으로 `{MIG}/shots/after/`에 찍고,
   Before와 짝지어 `{MIG}/before-after.md`에 정리한다.
8. 이어지는 정밀 점검은 **`/kai-design-check`에 인계**한다. 다룰 내용은 2px 정렬, 잘림, 대비, 오버레이 전수이다.
   이 스킬은 정밀 점검을 직접 반복하지 않는다.
9. 커밋 `디자인 이주 P5: 옛 스타일·별칭 층 제거`.

### P6 — 교차 검증 · 완료 보고

이 작업은 대규모 구현이다. 따라서 보고 전에 핵심 요약을 `kai_consult`로 교차 검증받는다(전역 규칙).
요약에는 웨이브 목록, 계약 diff 결과, 장부의 LOST-OK 전체, `.ts` 변경 요약, 🔶 합성 목록이 들어간다.
같은 작업 디렉터리에 "검증" 세션이 있으면 그 세션에도 병렬로 검토를 요청한다.
실결함은 반영한 뒤 보고한다.

```
✅ kai-design-migration 완료 — 브랜치 design-migration/{날짜} (push 안 함)

🎨 디자인 시스템: kai-design-sync {모드} · playground /playground
🧭 화면: 전체 {N} · 이주 ✅ {a} · 보류 ⛔ {b} (사유) · 범위 밖 {c}
🧩 매핑: 🟢 {x} · 🟡 {y} · 🔶 합성 {z} → 목록: ...
📜 행동 표식 계약(누락 탐지 안전망 — 증명 아님): before {B}건 · LOST 미승인 0 · 장부 승인 {k}건 (전체 목록 progress.md) · 새 파싱 경고 0
🧷 SSR {해당 없음|server build ✅} · 다크/라이트 {✅|미검증} · 폼 오류 노출 {✅|미검증}
🛣️ 라우트·URL: 변경 없음 (playground 라우트 추가만)
🧪 테스트: 기준선 실패 {f0} → 현재 {f1} (새 실패 0) · 고친 표현 테스트 {t}건
🧹 옛 스타일: _legacy.css {삭제|잔여 n줄} · 별칭 층 {삭제|잔여} · 리터럴 색 잔여 {0|n (사유)}
↩️ 뒤로가기 층 / 📱 모바일 토대: (design-sync 보고 항목 그대로)
📸 Before/After: {N쌍 | 미촬영 — 서버 꺼짐}
🔎 다음: /kai-design-check (정밀 점검) · 필요 시 /kai-mobile-native (모바일 화면 재설계)
🔀 교차 검증: 합의 / 이견 / 최종판단
```

---

## 산출물 (`docs/.design-migration/`)

| 파일 | 내용 |
|---|---|
| `contract.before.json` / `contract.after.json` | 기능 계약 스냅숏 |
| `screens.md` | 화면 표 (라우트·숨은 화면·원형·웨이브·상태 ✅/⛔/⏳) |
| `units.md` | UI 유닛 전수 |
| `legacy-styles.md` | 옛 스타일 지도 (P5 체크리스트) |
| `mapping.md` | 유닛 매핑표 + 화면 원형 매핑 + 웨이브 계획 |
| `progress.md` | 웨이브 진행 · 테스트 기준선 · **사유 장부(LOST-OK·고친 테스트)** — `--resume` 의 근거 |
| `shots/before`, `shots/after`, `before-after.md` | 서버가 떠 있었을 때만 |

여기에 kai-design-sync 산출물(`docs/design-system.md`, `docs/design-rules.md`, 토큰, 테마, playground, CLAUDE.md 블록)이 더해진다.

---

## Red Lines (절대 금지)

- ❌ **기능 삭제** — 레퍼런스 대응 화면에 없다는 이유로 행동·정보 항목·필드를 지우기. 표현은 바꿔도 존재는 남긴다
- ❌ **라우트·URL·쿼리 파라미터·가드·리졸버 변경** — 딥링크·북마크·외부 링크가 깨진다. 레퍼런스의 내비 구조가 달라도 URL은 그대로 두고 *보이는 내비*만 바꾼다
- ❌ **서비스·API·폼 검증·상태 로직 수정** — `.ts`는 4-a 허용 범위만
- ❌ **계약 diff에서 사유 없는 LOST로 커밋** — 복구하거나 장부에 파일·개수 범위의 사유
- ❌ **"LOST 0 = 기능 보존 증명"이라고 보고** — 계약은 안전망의 한 층일 뿐이다
- ❌ **SCSS `$변수`를 일괄 `var()`로 재정의** — Sass 함수·연산 사용처가 있으면 빌드가 깨진다
- ❌ **`_legacy`에 새 토큰과 같은 이름의 custom property 정의를 남김** — 새 디자인을 뒤집는다
- ❌ **테스트 파일 삭제·건너뛰기 표식 추가**로 관문 통과
- ❌ **행동 단언 테스트의 약화·삭제** — 표현 단언만 고칠 수 있다
- ❌ **계약 스냅숏 전에 디자인 시스템 손대기** — 기준선이 오염된다 (P1 → P3 순서 엄수)
- ❌ **더러운 작업 트리에서 시작** · **워크트리 사용** · **push**
- ❌ **디자인 시스템을 이 스킬 안에서 따로 만들기** — kai-design-sync 위임 + 덮어쓰기 표(O1~O7)만
- ❌ **UI 라이브러리 교체를 묻지 않고 진행** — 기존 유지가 기본값
- ❌ **워커에게 shared/·routes·app.config 수정 허용**, 또는 파일이 겹치는 워커 동시 실행
- ❌ **"중간에도 화면이 완벽하다"고 보고** — 별칭 층의 보장은 빌드·동작까지
- ❌ **dev 서버 시작·포트 kill** — 촬영은 사용자 서버가 떠 있을 때만
- ❌ **레퍼런스 파일 수정** — 읽기 전용
- ❌ kai-design-sync의 Red Lines 전부 (위임 범위에서 그대로 적용)

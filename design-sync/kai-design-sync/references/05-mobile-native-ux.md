# 05 — 모바일 네이티브 UX를 디자인 시스템에 굽기 · 전 모드 공통

> kai-design-sync 보완 문서. **원본 권위는 전역 스킬 `kai-mobile-native`**(`~/.claude/skills/kai-mobile-native/SKILL.md`
> — 이 repo `mobile-native/kai-mobile-native/SKILL.md`, ChurchOn 콘솔 46화면 작업에서 확정) §1 요구사항(키보드 표 §1-12·
> 스크롤 §1-11·데스크톱 불변 §1-10 포함)·§4 패턴 표·§5 금지 목록.
> 실측 기준값은 churchon-console `.plan/mobile-design-tokens.md`(디자이너 검토 2026-10-22)에서 옮겼다.
>
> **역할 분담**: kai-mobile-native = 이미 있는 **화면**을 모바일 네이티브로 재설계하는 스킬. 이 문서 = 그 화면들이
> 기대는 **토대(토큰·공용 래퍼·공용 입력·playground 셀)를 디자인 시스템 단계에서 미리 깔아 두는 것**.
> 토대가 있으면 화면 작업은 "공용 부품을 쓴다"로 끝나고, 없으면 화면마다 꼼수가 생긴다.
> 화면 단위 모바일 개선 요청은 이 문서가 아니라 `/kai-mobile-native`로 넘긴다.

## 0. 대전제 (kai-mobile-native §1에서 디자인 시스템에 해당하는 것)

1. **데스크톱 절대 불변** — 모바일 표현은 전부 모바일 분기(`max-lg:` 유틸·폰 폭 신호·모바일 전용 템플릿 분기) 안에서만.
   데스크톱이 읽는 토큰(`--field-h` 등)은 바꾸지 않고 **모바일 상수를 따로 둔다**
2. **위치만 바꾸기 금지** — 표·그리드·카드를 세로로 쌓는 것은 모바일 표현이 아니다. 표현 자체를 바꾼다(§3)
3. **정보 많은·스크롤되는·폼 있는 겹침은 가운데 다이얼로그 금지** — 폰에서는 바텀 시트 또는 전체 화면 레이어.
   가운데 다이얼로그는 확인창·짧은 알림만
4. **모바일 스크롤 = 문서(window) 스크롤 하나** — 주소창이 접히는 이점. 전체 화면 레이어도 `position:fixed` + 안쪽
   `overflow:auto` 금지 → **흐름 안 페이지 레이어**(열리면 아래 페이지 숨김·문서가 스크롤·닫으면 아래 scrollY 복원),
   머리·하단 바는 `position: sticky`. 예외: 화면 일부만 덮는 바텀 시트(≤92dvh, 손잡이)·팝오버·드롭다운
5. **주 행동은 엄지 영역** — 만들기 = FAB, 편집·폼 확정 = 하단 고정 바, 보조 = 상단바 아이콘 ≤2 + ⋯ 시트
6. **뒤로가기 = 맨 위 겹침 한 겹 닫기** — `references/04-back-navigation-layers.md`
7. **용도별 키보드** — 공용 입력 부품의 기본값으로 굽는다(§4)
8. **터치 44px** — 시각이 작으면 히트 영역만 넓힌다

## 1. 모바일 토큰 (모바일 분기 전용 — 실측 기준값, 레퍼런스에 값이 있으면 레퍼런스 우선)

| 항목 | 값 |
|---|---|
| 페이지 좌우 여백 `--page-px` | 16 |
| 상단바 | 53 (`[✕/뒤로 32·히트44][제목 17/600 truncate][액션 32]`) |
| 목록 행 | 1줄 48 · 제목+메타 2줄 56 · 아바타 2줄 64(아바타 40) |
| 선행 열(아이콘·아바타·로고) | 폭 40 공통 — 열 어긋남 금지 · 구분선 inset 좌 68(16+40+12) |
| 아이콘 | 행 선행·탭·상단바 24 · 메타 16 |
| 터치 최소 | 44 (시각 32 컨트롤은 의사요소로 히트 44) |
| 칩 | 시각 32(13px·px-12) · 줄 히트 44 |
| 카드 | 패딩 12~14(16~20 금지) · 모서리 12 · **행 단위 카드 금지**(행은 구분선) · 섹션 간격 24 |
| 그룹 머리글 | 13/600 보조색, 위 20 아래 8 — uppercase·tracking 금지 |
| 글자 | 제목 17/600 · 행 제목 15 · 본문 15/1.5 · 메타 13 · 캡션 12 · KPI 20~22/700 tabular · **10·11px 금지** · **입력 16 이상**(iOS 포커스 확대 방지) |
| 입력 줄 | 40 (툴바 축소형만 32) — 같은 줄 컨트롤 높이 동일(1px 차이도 결함) |
| FAB | 56, 하단 탭·안전 영역 위. 겹침이 열리면 숨김 |
| 하단 확정 바 | 48 전폭 lg 버튼 하나 + `max(16px, env(safe-area-inset-bottom))` — 머리 우측 저장과 **둘 중 하나만** |
| 바텀 시트 | 손잡이 36×5(위 8) · 위 모서리만 16 · 좌우 16 · 아래 max(16,safe) · ≤92dvh · 하단 버튼 lg 40 + 히트 44 |
| 전체 화면 레이어 | 머리 53 sticky · 본문 좌우 `--page-px`·위아래 16은 **래퍼 소유**(사용처가 다시 주면 이중 32) · 장식 아이콘 칩 숨김 |
| viewport | `index.html`에 `viewport-fit=cover` (안전 영역 `env()` 값 살림) |

## 2. 공용 래퍼에 굽는 것 (화면 개발자가 아무것도 안 해도 되게)

| 래퍼 | 데스크톱 | 폰(모바일 분기) |
|---|---|---|
| `app-dialog` | 가운데 다이얼로그 (불변) | 입력 `mobile="sheet" \| "fullscreen"` — 짧은 선택·입력은 바텀 시트, 폼·긴 정보는 흐름 안 전체 화면 레이어(sticky 머리 `[✕ 제목 (저장)]`) |
| `app-drawer` | 우측 드로워 (불변) | 전체 화면 흐름 안 레이어 (문서 스크롤) |
| `app-sheet` | (폰 전용 또는 팝오버) | 손잡이·위 모서리 둥금·안전 여백·≤92dvh |
| 하단 확정 바 | [취소][저장] (불변) | 확정 하나 전폭 lg — 취소는 ✕와 중복이라 숨김(변경 있으면 닫을 때 확인창) |
| 목록 행 `app-list-row` | 표 행 대응 | 48/56/64 + 선행 40 + 메타 1줄 + 우측 값/상태/`›` |
| 칩 줄·세그먼트 | 탭 | sticky 가로 스크롤, 스크롤바 숨김 |
| FAB | (없음 또는 머리말 버튼) | 56, 겹침 열리면 숨김(뒤로가기 층 `openCount` 신호) |

공통: 모든 겹침 래퍼는 **뒤로가기 층 자동**(04 문서) · 초기 포커스는 패널(열자마자 버튼 포커스 테두리 금지) · 안전 영역.

## 3. 표현 변환표 (kai-mobile-native §4 요약 — playground 모바일 셀의 기준)

| 데스크톱 | 모바일 |
|---|---|
| 머리말 우측 액션 버튼 줄 | 상단바 아이콘 ≤2 + ⋯ 바텀 시트, 만들기 = FAB, 확정 = 하단 바 |
| 표(table) | 목록 행 → 탭하면 전체 화면 상세 |
| 카드 그리드(허브·메뉴) | iOS 설정식 inset grouped 목록 |
| KPI 4칸 | 가로 스크롤 요약 칩 또는 한 카드 안 2×2 컴팩트 |
| 필터 패널 | 필터 바텀 시트 + 적용 칩 줄 |
| 2단·긴 폼 다이얼로그 | 전체 화면 흐름 안 레이어 + sticky 하단 확정 바 |
| 짧은 선택·입력 다이얼로그 | 바텀 시트 |
| 라벨\|값 2열 상세 | 라벨 위·값 아래(작은 보조색 라벨) |
| 분할 상세 패널 | 전체 화면 상세, 뒤로가기로 목록 |
| 호버 툴팁·액션 | 길게 누르기·⋯ 시트 |
| 월 달력 그리드 | 주 스트립 + 아젠다 목록 |
| 상시 안내 문단 | 빈 상태·첫 사용만, 또는 ⓘ 시트 |

## 4. 공용 입력 부품의 키보드 기본값 (모양 무영향 — 데스크톱에도 그대로 둬도 된다)

> 원본 kai-mobile-native §1-12 표 전체를 옮긴 것이다. 원본이 바뀌면 원본이 우선한다.

| 용도 | 속성 |
|---|---|
| 이메일 | `type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false"` |
| 전화 | `type="tel" inputmode="tel" autocomplete="tel"` — 국가 코드 칸이 따로면 번호 칸은 `autocomplete="tel-national"` |
| 정수(인원·순서·번호) | `inputmode="numeric" pattern="[0-9]*"` (`type="number"` 금지 — 스핀·휠 오입력) |
| 금액·소수 | `inputmode="decimal"` |
| 검색 | `type="search" inputmode="search" enterkeyhint="search"` |
| URL | `type="url" inputmode="url"` |
| slug | `autocapitalize="off" autocorrect="off" spellcheck="false"` |
| 이름 | `autocomplete="name"`(또는 `given-name`·`family-name`) `autocapitalize="words"` |
| 인증 코드(OTP) | `inputmode="numeric" autocomplete="one-time-code"` |
| 비밀번호 | `type="password" autocomplete="current-password"` / `"new-password"` |
| 우편번호·주소 | `autocomplete="postal-code"`·`"street-address"` 등 |
| 메모·긴 글 | textarea `enterkeyhint="enter"`, 자동 고침 유지 |
| 날짜·시간(커스텀 피커) | 트리거 칸 `inputmode="none"`(또는 readonly 트리거) — 키보드와 피커 동시 표시 금지 (PrimeNG: `providePrimeNG({ pt: { datepicker: { pcInputText: { root: { inputmode: 'none' } } } } })`) |

`enterkeyhint`: 폼 마지막 칸 `done`/`go`, 중간 칸 `next`(다음 칸 이동 동작도 함께), 채팅 `send`, 검색 `search`.

## 5. 모드별 메모

- **spartan·primeng**: 모바일 분기는 `max-lg:`/`lg:` 유틸 + 폰 폭 신호(BreakpointObserver 등) 하나로 통일. PrimeNG `p-dialog`를 폰에서 시트로
  바꿀 때 `#dialogHeader`·`showFooter`는 생성 시 1회 등록이라 값이 isDesktop에 따라 바뀌면 `@if` 분기로 둔다
- **ionic**: 대부분이 Ionic 기본(시트 모달 `breakpoints`·`ion-fab`·`ion-list` inset·`ion-segment`·`inputmode` 속성 그대로)으로 해결된다.
  §0-4 문서 스크롤 규칙은 **Ionic에선 적용하지 않는다**(스크롤은 `ion-content` 위임이 우선 — 5-I-c). 데스크톱 웹은 5-I-c 셸 전략을 따른다
  §2의 "전체 화면 흐름 안 레이어"는 Ionic에서 **라우트 페이지**로 표현한다(전면 화면을 모달로 띄우면 밀어서 뒤로·하드웨어 백이 없는 섬 — 04 문서 4-ION I-1)

## 6. kai-design-sync 산출물 반영

1. Step 4 토큰: §1의 모바일 토큰을 **모바일 분기 전용 변수**로 추가(데스크톱 변수 불변)
2. 오버레이·입력 래퍼(플레이북 §2): §2·§4를 기본값으로
3. Playground: 각 오버레이·목록·폼 셀에 **375px 미리보기 토글**(또는 `max-lg` 폭 프레임)과 `pg://mobile/{슬러그}` 셀 — §3 변환표의 쌍을 나란히
4. design-rules.md·CLAUDE.md 마커 블록: "모바일 화면 작업은 `/kai-mobile-native`, 토대는 이 디자인 시스템의 모바일 토큰·래퍼를 쓴다" + §0의 1·3·4·5 한 줄씩
5. 검증: 375px에서 같은 줄 높이 `getBoundingClientRect` 일치·터치 44·스크롤 주체 `document.scrollingElement`·1440px 데스크톱 박스 수치 불변

# 04 — 뒤로가기 층 (Back = 맨 위 겹침 한 겹 닫기) · 전 모드 공통

> kai-design-sync 보완 문서. 원본 실물: churchon-console `docs/claude/overlays.md` "뒤로가기 층"·"URL 오버레이"
> (2026-10-22 확정, advisor G1~G5 + 교차 검증 C1~C8). 레퍼런스 구현 동봉: `references/back-layers-impl/`
> (churchon-console `src/app/core/overlay/` @ `55586c1a` 2026-10-28 사본 — **production 5개는 Angular 코어·라우터만 의존**,
> `back-layers.spec.ts`는 churchon 전용 import가 있는 **테스트 템플릿**). 스킬 규정과 충돌하면 스킬 규정이 우선한다.

## 0. 왜 디자인 시스템의 일부인가

사용자는 겹침(바텀 시트·드로워·다이얼로그·전체 화면 다이얼로그·모달·확인창·사진 라이트박스·터치 팝오버)을
**뒤로가기로 닫는다** — 안드로이드 시스템 백, 데스크톱 브라우저 뒤로, iOS 가장자리 스와이프.

**신호는 두 계열이다** (교차 검증 2026-10-29 정정):
- **브라우저 안**(데스크톱·모바일 브라우저·PWA — 안드로이드 크롬의 시스템 백, iOS Safari 가장자리 스와이프 포함) = `popstate`
- **Capacitor 네이티브 앱의 안드로이드 물리 백** = `popstate`가 **아니다** — Ionic `ionBackButton` 이벤트
  (Angular `Platform.backButton`). §2·§3의 마커 칸 장치는 브라우저 계열만 다룬다. 네이티브는 §4 Ionic 절. 이걸 화면마다 구현하면 반드시 빠지는 곳이 생기고, 빠진 곳에서 뒤로가기는 **겹침을 무시하고
페이지를 떠난다**(최악의 UX — 쓰던 폼이 날아간 것처럼 보인다).

그래서 이 동작은 **오버레이 래퍼(공용 컴포넌트)가 기본으로 소유**한다. 화면 개발자는 래퍼만 쓰면 공짜로 얻는다.
디자인 시스템을 만들 때 래퍼와 함께 깔아야 하는 이유다.

## 1. 사용자 계약 (관측 가능한 동작 — 검증 기준)

| # | 동작 | 기대 |
|---|---|---|
| B1 | 겹침 1개 열고 뒤로가기 | 그 겹침만 닫힘, 페이지·스크롤 위치 그대로 |
| B2 | 겹침 2개(드로워 위 확인창) 열고 뒤로가기 1회 | **맨 위(확인창)만** 닫힘 |
| B3 | X·ESC·바깥 클릭으로 닫은 뒤 뒤로가기 | 이전 **화면**으로 이동 (헛 뒤로 0회 — 쌓은 칸이 되감겨 있어야 함) |
| B4 | 열기/닫기 10회 반복 후 뒤로가기 | 이전 화면으로 1회에 이동 (히스토리 무증가) |
| B5 | 겹침 열린 채 메뉴로 다른 화면 이동 | 겹침 자동 닫힘, 새 화면에서 뒤로가기 = 원래 화면 |
| B6 | 저장 중(잠김) 뒤로가기 | 닫히지 않음 (입력 보호) |
| B7 | 폼 드로워를 뒤로가기로 닫고 다시 열기 | 입력 보존 (뒤로가기 = ESC·바깥과 같은 "우발적 닫힘") |
| B8 | iOS 스와이프로 닫힘 | 닫힘 애니메이션 깜빡임 없음 (스와이프 스냅샷 뒤 또 미끄러지지 않게) |
| B9 | 데스크톱 호버 팝오버(메뉴) | **칸을 쌓지 않음** (터치 기기만 — 데스크톱 뒤로가기는 화면 이동이 기대값) |
| B10 | 토스트 | 대상 아님 (비모달·자동 소멸 — 타이머가 히스토리를 되감으면 안 된다) |

## 2. 원리 (프레임워크 무관)

1. **열 때 같은 URL로 히스토리 한 칸(마커)을 push** — `history.pushState({marker}, '', sameUrl)`
2. **뒤로가기(popstate)가 마커 칸에서 오면 라우터에 넘기지 않고 삼키고**, 맨 위 겹침 한 겹만 닫는다
3. **X·ESC·바깥으로 닫으면 쌓은 칸을 되감는다** (`history.go(-1)`, 같은 틱에 여러 층이면 `go(-k)` 1회) — 안 하면 B3 실패
4. **열린 겹침 위로 라우터 push가 오면 닫힌 마커 칸을 replace로 재활용** — [화면A, 마커] + 화면B = [화면A, 화면B]
5. **경로가 바뀌는 이동이면 열린 층 전부 닫기** (B5)
6. **칸을 못 쌓는 경우(사용자 활성화 없음·라우터 이동 중·잠긴 채 열림)는 `none` 층** — 맨 위가 none이면 뒤로가기 pop을 삼키고
   `history.go(+1)`로 되돌린 뒤 그 층만 닫는다(bounce)
7. **URL 오버레이(`?overlay=key:id`)는 이미 칸이 있다** — 래퍼는 그 칸을 claim(추가 push 없음), 닫힘은 URL 규약 소유

⚠️ **함정 Top 5 (실제로 밟은 것)**
- 마커 popstate를 **라우터 뒤에서** 걸러내면 늦다 — 라우터가 이미 진행 중 이동을 취소하거나 NavigationSkipped를 낸다.
  **LocationStrategy 계층(라우터 앞)에서 삼켜야** 라우터·스크롤 복원·포커스 이동·진행 바가 전부 무반응이 된다
- 닫기 통로가 둘이면(뒤로가기 핸들러 + visibleChange) **뒤로가기 1회에 back()이 2회** → 앱 이탈. 닫기는 단일 통로 + `if (!open) return` 게이트
- "우리가 push한 칸인가" 소유권을 **클로저 변수로 판정하면** 여는 곳·닫는 곳이 다른 인스턴스일 때 오판 → `history.state` 마커로
- 래퍼 위에 손으로 `bindBackLayer`를 또 겹치면 층이 둘 → 뒤로 1회 오동작. **래퍼 쓰는 곳은 손대지 않는다**
- `withRouterConfig({canceledNavigationResolution:'computed'})` **금지** — 라우터 자체 `historyGo`가 칸 번호와 충돌

## 3. Angular 레퍼런스 구조 (spartan·PrimeNG 모드 공통 — `references/back-layers-impl/`)

| 파일 | 역할 |
|---|---|
| `history-gate.ts` | 칸 번호(`__churchonHIdx` — 이식 시 앱 접두사로 개명) · 자기 트래버설 직렬 상태기계 · URL 토큰 · bfcache 재동기화 (Router 무의존) |
| `layer-aware-location-strategy.ts` | `PathLocationStrategy` 확장 — 모든 push·replace·popstate가 관문 통과, **마커 칸 pop을 Location 앞에서 삼킴** |
| `back-layers.ts` | `BackLayerService`(층 스택·pop 판정·되감기·라우터 정리) + **`bindBackLayer(isOpen, close, opts)`** 배선 함수 + `LEAVE_INSTANT`(B8) |
| `url-overlay.ts` | `?overlay=key:id` 파서·팩토리 `createUrlOverlay()` (소유권 분기·재진입 게이트·popstate 경쟁 방어) |
| `outside-press.ts` | 커스텀 팝오버 바깥 누름 감지 |
| `back-layers.spec.ts` | **테스트 템플릿 — 복사 금지**. `ConfirmService`·`AppSheet`·`primeng/config` import가 churchon 전용이라 그대로 두면 타겟 테스트 컴파일이 깨진다. 타겟의 확인창·시트 래퍼로 **재작성**한다 |

**이식 = production 5개만** (`history-gate.ts`·`layer-aware-location-strategy.ts`·`back-layers.ts`·`url-overlay.ts`·`outside-press.ts`).
`history-gate.ts`의 state 키 `__churchonHIdx` 등은 앱 접두사로 개명한다.

**배선 3곳 (빠지면 장치 전체가 비활성):**
```ts
// app.config.ts
{ provide: LocationStrategy, useClass: LayerAwareLocationStrategy },
provideAppInitializer(() => { inject(BackLayerService); }),   // 부팅부터 라우터 구독·관문 핸들러가 살아 있어야 한다
```
```ts
// 래퍼(app-dialog·app-drawer·app-sheet) 생성자 — 입력 backLayer: 'auto'|'off' (기본 auto)
const instantLeave = bindBackLayer(
  () => this.visible(),
  (reason) => this.onVisibleChange(false),          // ESC·바깥과 **같은 경로**로 닫는다 (B7 초안 보존)
  { claim: true, isLocked: () => !this.dismissible(), enabled: () => this.backLayer() !== 'off' },
);
this.motion = computed(() => (instantLeave() ? LEAVE_INSTANT : undefined));   // B8
```
- 확인창 서비스: 층 1개 소유·연속 open 재사용, ESC·바깥·뒤로 = `dismiss ?? reject`. **닫기 먼저, 콜백 나중**
- 라이트박스: `claim` 금지 (URL 오버레이 칸을 빼앗으면 뒤로 1회에 사진과 상세가 함께 닫힌다)
- 팝오버: `{ coarseOnly: true }` (B9)
- 래퍼가 아닌 raw 오버레이(`<p-dialog>`·`<p-drawer>`·`brn-*` 직접 사용·커스텀)는 `bindBackLayer` **필수**

**spec 하네스:** `{provide: PlatformLocation, useClass: MockPlatformLocation}` + `{provide: LocationStrategy, useClass: LayerAwareLocationStrategy}`
\+ `provideRouter` + `router.setUpLocationChangeListener()` + 주입한 **인스턴스**에 `TestBed.inject(HistoryGate).activationProbe = () => true`
(static 아님 — 헤드리스는 사용자 활성화가 없다).
MockPlatformLocation의 popstate는 **동기**(브라우저는 비동기)라 순서 의존 시나리오는 지연 변형으로 한 번 더 돈다.

## 4. 모드별 적용

| 모드 | 적용 |
|---|---|
| **spartan** | 3절 그대로. 래퍼 = helm dialog·sheet(드로워)·alert-dialog를 감싼 `app-dialog`·`app-sheet`·`app-drawer`. brain 컴포넌트의 열림 상태를 `bindBackLayer`의 `isOpen`으로, 닫기는 brain의 close 경로로 |
| **primeng** | 3절 그대로 (churchon-console 실물 그대로). `p-dialog`/`p-drawer`의 leave 애니메이션은 `transitionOptions`가 아니라 **`motionOptions {leave:false}`** (PrimeNG 21은 전자를 무시) |
| **ionic** | 네이티브 = 아래 4-ION I-1~I-7(주원성경 실물), 브라우저 = I-8(**ChurchOn 코어 재사용** + Ionic 어댑터) — 3절 래퍼 배선(`bindBackLayer`)만 쓰지 않는다. 4-ION 절 (주원성경 실물: 전면 화면 = 라우트 · 전역 설정 2개 · 하드웨어 백 우선순위 사다리 · 탭 루트 `decideBack` · 모서리 세로 스크롤 잠금) |

### 4-ION. Ionic — 실물 기준: 주원성경 `ahaja-bible-mobile` (구현 사본 `references/ionic-back-impl/`)

> 원본: JWBible `ahaja-bible-mobile/src/app/core/ui/` @ `5f5a15aa`(2026-10-19) + 그 저장소 CLAUDE.md
> 「전면 화면은 라우트다」·「모달 스와이프」 절. Ionic 8 + Capacitor 8 + `@capacitor/app` 실기기(안드로이드·아이폰) 검증분.
> 네이티브(I-1~I-7)는 주원성경 실물. 브라우저(I-8)는 ChurchOn 코어를 재사용하되, 3절의 래퍼 배선(`bindBackLayer` — 열림 signal)
> 대신 Ionic `present()`/`onDidDismiss()` 생명주기 어댑터를 쓴다.

**I-1. 구조 원칙 — 전면 화면은 라우트, 시트·오버레이만 모달**
- 전면(full-screen) 화면을 `modalController.create`로 띄우지 않는다. **탭의 형제 라우트**로 두고 닫기는 `pageNav.back(폴백)`.
  모달은 라우터 스택에 안 쌓여 **밀어서 뒤로(iOS·안드로이드)도 하드웨어 백도 못 받는 섬**이 된다.
  라우트로 두면 Ionic `NavController`가 하드웨어 백을 우선순위 0으로 스스로 처리한다 — 공짜.
- 시트·확인창·액션 메뉴·이미지 뷰어는 **모달 유지**(현재 화면의 일부) — 하드웨어 백은 Ionic 오버레이 기본 처리(I-3).
- 🔴 이것이 Ionic 모드 디자인 시스템의 오버레이 분류 규칙이 된다: **"전체 화면 다이얼로그" = 라우트 페이지 템플릿**,
  "바텀 시트·확인창·팝오버" = 모달 래퍼. (05 문서의 "전체 화면 흐름 안 레이어"에 대응하는 Ionic 표현)

**I-2. 전역 설정 2개** (`IonicModule.forRoot` / `provideIonicAngular`)
```ts
IonicModule.forRoot({
  swipeBackEnabled: true,                 // 기본값이 mode==='ios' — md(안드로이드·mode:'md' 통일 시 전부)에서는 꺼져 있다
  navAnimation: iosTransitionAnimation,   // md 기본 전환은 translateY 성분이 있어 모서리를 밀 때 화면이 아래위로 흔들린다
})                                        // ios 전환은 translateX 뿐. mode 설정과 별개라 mode 정책을 건드리지 않는다
```

**I-3. 안드로이드 하드웨어 백 우선순위 사다리** (높을수록 먼저 받는다, 전제: `@capacitor/app` 설치)

| 우선순위 | 누가 | 방법 |
|---|---|---|
| 101 | Ionic 오버레이가 아닌 **커스텀 겹침**(자체 라이트박스·시트) | 열 때 `platform.backButton.subscribeWithPriority(101, next => { if (locked()) return; close(); })`, 닫힐 때·파괴 시 `unsubscribe()` — 앱 수명 구독 금지(닫힌 겹침이 이후 백을 가로챈다) |
| 100 | Ionic 오버레이(`ion-modal`·`ion-popover`·`ion-action-sheet`·`ion-alert`·`ion-loading`·`ion-picker`) | Ionic 기본 — 할 일 없음 |
| 99 | `ion-menu` | Ionic 기본 |
| 50 | **화면 안 임시 모드**(여러 항목 선택·범위 선택·검색 모드 등) — "뒤로 = 모드 취소" | 모드 진입 시 `document.addEventListener('ionBackButton', e => e.detail.register(50, () => zone.run(exitMode)))`, 모드 종료 시 리스너 제거 (실물: `bible.page.ts` `startRange`) |
| 10 | **탭 루트 처리**(I-4) | 앱 시작 시 1회 `subscribeWithPriority(10, …)` (`AppComponent.ngOnInit` — 실물 `reader-exit.service.ts`) |
| 0 | `NavController` — 라우트 스택 pop | Ionic 기본 (I-1 덕분에 공짜) |

**I-4. 탭 루트에서의 뒤로 — 순수 함수 `decideBack` (spec 고정, 실물 `reader-exit.service.ts`)**
1. 스택이 있으면(`canGoBack`) → 다음 핸들러(NavController)로 넘긴다
2. 탭바를 감춘 "집중 탭"(리더 등)이면 → **들어왔던 탭**으로 (모르면 홈)
3. 홈이 아닌 탭이면 → **홈 탭**으로 (안드로이드 하단 탭 표준 — 유튜브·인스타그램)
4. 홈이면 → 첫 누름 = 토스트 "한 번 더 누르면 나가요"(2초), 2초 안 두 번째 = **`App.minimizeApp()`**
   (`exitApp` 아님 — 프로세스를 죽이면 다음 실행이 콜드 스타트. 안드로이드 12+ 루트 뒤로 기본 동작과 같다)
- 🔴 **연타 흘려보내기 `SETTLE_MS = 600`** — 홈으로 가려고 연달아 누른 남은 누름이 "안내→나감"으로 이어져 앱이 닫히는 사고 방지
- 🔴 화면이 바뀌면 "한 번 더" 안내 무효화, 셸 밖(로그인 등)으로 나가면 출발 탭 기억 삭제

**I-5. 밀어서 뒤로 — 모서리 터치의 세로 스크롤 잠금 (실물 `edge-swipe.service.ts`)**
- iOS WKWebView는 스와이프 제스처 중에도 스크롤이 굴러가 화면이 아래로 끌려 보인다(안드로이드는 튕김이 없어 안 드러남 — **안드로이드 실측만으로 단정 금지**).
  Ionic 제스처의 `disableScroll`로는 못 막는다
- 왼쪽 `EDGE_SWIPE_PX = 50`(**Ionic swipe-back threshold와 같은 값** — 다르면 잠금 없는 띠·헛 잠금 생김)에서 시작한 터치의
  `touchmove`만 `preventDefault`(`{passive:false}`). `touchstart`는 막지 않는다(탭이 죽는다)
- 잠금 4조건(순수 함수 `shouldLockEdgeScroll`): 모서리 안 · **뒤로 갈 곳 있음**(탭 루트 세로 스크롤 보호) · 오버레이 없음 · 가로 스크롤러 밖
- 탭 루트(스택 없음)에서도 밀어서 나가기를 원하면 `attachReaderEdgeExit` — 아래 탭을 `ion-page-hidden`에서 잠깐 꺼내 깔고 따라 나오게 한다(선택)

**I-6. 함정 (주원성경에서 실제로 밟은 것)**
- **편집기는 스와이프를 잠시 끈다** — `ionViewDidEnter`에서 끄고 **`ionViewWillLeave`**에서 복구(`ngOnDestroy` 아님 — 스택에 남아 파괴가 늦다). 실물 `swipe-back-policy.service.ts`
- **← 버튼은 스택을 걷는다** — `RootOutletService.pop()`으로 실제 들어온 화면에 돌아가고, 폴백 주소는 걸을 스택이 없을 때(딥링크·새로고침)만. 고정 주소 `navigateBack(fallback)`이면 밀어서 뒤로와 목적지가 갈린다. 실물 `page-nav.service.ts`
- **탭 셸의 빈 기본 자식 URL(`/main/tabs`)** — Ionic `StackController`가 뷰 url을 탭 자식 없이 적어 두어, 전면 라우트에서 밀어 돌아오면 **공백 화면이 한 장 낀다**. `tabs`의 `path: ''`가 마지막 탭으로 리다이렉트(저장값 **화이트리스트 검증** 필수)
- `RouteReuseStrategy`는 `IonicRouteStrategy` **하나만** — 같은 토큰을 두 번 provide하면 뒤의 것이 이겨 Ionic 스택이 깨진다
- 라우트 화면의 조회는 `ionViewWillEnter` 하나가 소유(첫 진입에도 발화 — `ngOnInit`에도 두면 GET 2벌)
- 쓸어서 닫힌 시트·모달은 퇴장 애니메이션을 길이 0으로(제스처가 이미 밀어냈다), 버튼으로 닫을 땐 그대로

**I-7. 검증법**
- 합성 `TouchEvent`는 `isTrusted:false`라 **Ionic 제스처를 구동하지 못한다** — 판정 로직은 순수 함수로 뽑아 spec으로 고정
  (`decideBack`·`shouldLockEdgeScroll` — 사본의 `*.spec.ts`), 실제 동작은 `adb shell input swipe` + CDP `Runtime.evaluate` rAF 샘플러로
  `.ion-page` 박스를 프레임마다 기록해 세로 변화 0 확인
- 실기기 확인 항목: 안드로이드 하드웨어 백 B1·B2·I-4 연타 / 아이폰 모서리 밀기(세로 흔들림 없음)

**I-8. 브라우저 history(모바일 웹·데스크톱 웹·PWA) — ChurchOn 코어 재사용 + Ionic 어댑터**

ChurchOn 코어(`back-layers-impl/`의 `history-gate.ts`·`layer-aware-location-strategy.ts`·`back-layers.ts`)를 **그대로** 쓴다.
쓸 수 없는 것은 ChurchOn 래퍼 배선(`bindBackLayer` — 열림 signal 기반)뿐이고, 그 자리에 Ionic 생명주기 어댑터를 둔다.

근거 (2026-10-29 `@ionic/angular` 8 소스 실측):
- Ionic Angular는 `popstate`를 직접 듣지 않는다 — `NavController`는 **Router `NavigationStart.restoredState`**로 뒤로 방향을 추정한다.
  관문이 마커 칸 pop을 **Location 앞에서** 삼키므로 Ionic 스택·전환 애니메이션은 반응하지 않는다(충돌 없음). 일반 화면 뒤로는 그대로 통과
- `BackLayerService`에는 명령형 `open(spec)`/`dismiss(id)`(멱등 — 알 수 없는·이미 닫힌 id 무시)가 있다
- Ionic 오버레이는 ESC·하드웨어 백 닫힘에 role `'backdrop'`을 쓴다(`@ionic/core` `utils/overlays.js` `BACKDROP`) → 뒤로가기 닫힘은 **role `'back'`**으로 구분

어댑터 (`overlay.service.ts` — 모든 `ion-modal`·`ion-action-sheet`·`ion-alert`·`ion-popover` 호출이 여기를 거친다):
```ts
async open<T extends HTMLIonOverlayElement>(create: () => Promise<T>): Promise<T> {
  const ov = await create();
  await ov.present();
  const id = this.layers.open({
    close: () => void ov.dismiss(undefined, 'back'),          // 뒤로가기·경로 이동 = 우발적 닫힘 경로
    isLocked: () => ov.hasAttribute('data-locked'),           // 저장 중 등 — 잠긴 층은 뒤로가기에 닫히지 않음
  });
  void ov.onDidDismiss().then(() => this.layers.dismiss(id)); // X·ESC·바깥·버튼이면 마커 칸 되감기 (back이면 멱등 무시)
  return ov;
}
```
배선:
```ts
// app.config.ts — 웹에서만 무장. 네이티브는 I-3 하드웨어 백 사다리가 이미 검증된 경로다
...(Capacitor.isNativePlatform() ? [] : [
  { provide: LocationStrategy, useClass: LayerAwareLocationStrategy },
  provideAppInitializer(() => { inject(BackLayerService); }),
]),
```
- 🔴 커스텀 겹침(I-3의 101)도 웹에서는 같은 `layers.open/dismiss`로 등록한다 — 네이티브용 `subscribeWithPriority`와 **둘 다** 건다(플랫폼별로 한쪽만 실제로 발화)
- 🔴 화면 안 임시 모드(I-3의 50 — 범위 선택 등)를 웹 뒤로가기에도 물리려면 같은 방식으로 `layers.open({close: exitMode})`
- ⚠️ `present()`는 탭 뒤 비동기라 사용자 활성화(`navigator.userActivation.isActive`)가 이미 꺼졌으면 칸을 못 쌓고 `none` 층이 된다
  (뒤로가기 시 bounce로 그 층만 닫힘 — 2절 6). 열기 핸들러에서 `create()`를 지연 없이 부를 것
- ⚠️ **조합 검증 미완** — 두 실물(ChurchOn 코어·Ionic 소스)의 조합 설계다. 첫 적용 시 모바일 크롬·iOS Safari·데스크톱에서
  B1·B2·B3·B5 실측 후 이 절에 실측 결과를 적는다. 네이티브까지 무장하는 것(마커 칸 + 하드웨어 백 동시)은 미검증이라 기본은 웹 전용

## 5. 산출물 반영 (kai-design-sync가 해야 하는 일)

1. **타겟에 이미 장치가 있으면** — 재발명 금지. 단 grep 적중만으로 `existing`을 확정하지 않는다:
   `backButton.subscribe`는 앱 종료·페이지 뒤로 처리일 수도 있다. 적중 코드를 열어 "겹침을 맨 위 한 겹씩 닫는가(B1·B2),
   브라우저 history도 다루는가"를 확인한 뒤에만 `existing`. 부분 장치면 빠진 계열만 보충(`port`)
2. **없으면** — spartan·primeng: `back-layers-impl/`의 **production 5개**를 `src/app/core/overlay/`로 이식하고 배선을 연결한다.
   ionic: 4-ION — I-2 전역 설정 2개 + I-1 전면 화면 라우트 분류 + I-3 사다리(커스텀 겹침 101·화면 모드 50·탭 루트 10) +
   I-4 `decideBack` + I-5 모서리 잠금을 `references/ionic-back-impl/`에서 이식(앱 전용 의존 — `GroupFocusService`·번역·토스트 클래스 — 은 걷어낸다).
   웹 배포가 있으면 I-8 — `back-layers-impl/` 코어 3개(`history-gate`·`layer-aware-location-strategy`·`back-layers` — `?overlay=` URL 오버레이를 쓰지 않으면 `url-overlay`·`outside-press`는 생략) 이식 + `overlay.service.ts` 어댑터, 웹에서만 무장
   (이식은 디자인 범위를 넘는 라우팅 인프라 변경이므로 **Step 0 확인 질문에 포함**해 승인받는다 — 거절 시 래퍼에 `backLayer` 입력 자리만 두고 보고서에 "미적용" 명시)
3. **Playground overlays 섹션에 셀** `pg://overlays/back-layers` — 드로워 위 확인창 열기 버튼 + 계약 B1·B2·B3 수동 확인 안내 캡션
4. **design-rules.md·CLAUDE.md 마커 블록에 규칙 3줄**:
   - 겹침은 래퍼(app-dialog·app-drawer·app-sheet)로만 연다 — 뒤로가기 = 맨 위 한 겹 닫기가 자동
   - raw 오버레이를 새로 만들면 `bindBackLayer` 필수, 래퍼 위에 손으로 겹치기 금지
   - 뒤로가기 닫힘 = ESC·바깥과 같은 "우발적 닫힘" 경로(입력 보존), X·취소만 "명시적 닫힘"
5. **검증**: 모바일 뷰포트에서 B1·B2·B3·B5 실측 (브라우저 뒤로 = `history.back()` 평가로 대체 가능), spec 하네스 1개

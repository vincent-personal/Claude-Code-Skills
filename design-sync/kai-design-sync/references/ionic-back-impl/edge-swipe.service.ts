import {Injectable, NgZone} from '@angular/core';
import {PageNavService} from './page-nav.service';

/**
 * 모서리로 치는 폭(px).
 * 🔴 **Ionic 의 판정값과 같아야 한다** — `swipe-back-*.js` 의 `const threshold = 50`.
 *    좁으면 그 차이 구간에서 **제스처는 도는데 잠금은 없는** 띠가 생기고,
 *    넓으면 제스처가 시작되지도 않을 자리에서 헛되이 스크롤을 뺏는다.
 */
export const EDGE_SWIPE_PX = 50;

/**
 * 지금 이 터치에서 세로 스크롤을 잠글 것인가 — **순수 판정**.
 *
 * 🔴 "왼쪽 50px 이면 무조건"으로 두면 뒤로가기와 무관한 곳까지 죽는다. 네 조건을 모두 만족해야 한다.
 * ★ 순수 함수로 뽑은 까닭: 터치 이벤트는 합성으로 재현해도 Ionic 제스처를 구동하지 못해
 *   브라우저로 검증할 수 없다(이 저장소의 확립된 사실). 판정만이라도 spec 으로 고정한다.
 */
export function shouldLockEdgeScroll(opts: {
  clientX: number;
  canGoBack: boolean;
  overlayOpen: boolean;
  inHorizontalScroller: boolean;
}): boolean {
  if (opts.clientX > EDGE_SWIPE_PX) return false;
  // ① 되돌아갈 곳이 없으면(탭 루트 — 리더·홈 등) 그 모서리는 그냥 본문이다
  if (!opts.canGoBack) return false;
  // ② 시트·컨펌·액션 메뉴가 떠 있으면 그 터치는 오버레이의 것이다.
  //    🔴 이 앱은 시트 18종과 오버레이를 **모달로 남겨 두므로** 이 조건이 특히 중요하다.
  if (opts.overlayOpen) return false;
  // ③ 가로로 스크롤하는 목록 안이면 옆으로 미는 것이 **본래 동작**이다.
  //    실측으로 5곳이 있다: 홈 읽기 그룹 타일 · 모임 멤버 레일 · 모임 탭 · 예배 장소 칩 · 노트 탭.
  //    ⚠️ 홈 타일은 `margin: 0 calc(var(--screen-gutter) * -1)` 로 **화면 가장자리까지 번져 있다.**
  if (opts.inHorizontalScroller) return false;
  return true;
}

/**
 * 모서리 뒤로가기 중 **세로 스크롤을 막는다** (2026-09-16 전하 분부의 핵심 제약).
 *
 * 🔴 **Ionic 이 이것을 해 주지 않는다.** `createSwipeBackGesture` 에는 `disableScroll` 옵션이 **없다**
 *    (원본 실측 `swipe-back-*.js`). 그래서 모서리를 미는 동안 WKWebView 의 스크롤이 함께 굴러가고,
 *    손가락이 조금만 위아래로 흔들려도 본문이 따라 움직인다. iOS 는 고무줄 튕김까지 있어 화면이
 *    아래로 끌려 내려온 것처럼 보인다.
 *    ⚠️ **안드로이드 WebView 는 튕김이 없어 이 증상이 드러나지 않는다** — 안드로이드 실측만으로
 *       "가로뿐"이라 단정하면 안 된다(2026-08-28 모달에서 같은 함정을 이미 겪었다).
 *    ⚠️ Ionic 제스처의 `disableScroll` 은 `document.body` 에 클래스만 붙일 뿐이라
 *       **이미 시작된 스크롤을 멈추지 못한다.** CSS(`--overflow: hidden`)도 관성 스크롤에 무력하다.
 *
 * ★ 처방은 **왼쪽 모서리에서 시작한 터치의 `touchmove` 만** 기본 동작을 막는 것이다.
 * ⚠️ `touchstart` 는 막지 않는다 — 막으면 그 자리의 **탭이 죽는다**. 움직일 때만 막는다.
 * ⚠️ 리스너는 반드시 `passive: false` — 기본값(passive)이면 `preventDefault` 가 무시된다.
 * ⚠️ **캡처 단계**에서 받는다 — 안쪽 리스너보다 먼저 판정해야 한다.
 *
 * ⚠️ RTL 미대응 — Ionic 은 RTL 에서 모서리를 오른쪽으로 뒤집으나 여기는 왼쪽만 본다.
 *    이 앱의 언어는 ko·en·zh 뿐이라 해당 없음.
 */
@Injectable({providedIn: 'root'})
export class EdgeSwipeService {

  private attached = false;

  constructor(private zone: NgZone, private pageNav: PageNavService) {
  }

  /**
   * 문서에 한 번 붙인다.
   *
   * ★ **호출 지점은 `AppComponent.ngAfterViewInit` 하나뿐이다** — 이것이 없으면 서비스가 있어도
   *   한 번도 실행되지 않는다(이 저장소가 여러 번 겪은 '배선 누락' 부류).
   * ⚠️ 중복 호출에 안전하다(두 번째부터 무시).
   */
  attach(): void {
    if (this.attached || typeof document === 'undefined') return;
    this.attached = true;

    let armed = false;

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      // 판정은 여기서 **한 번만** 한다 — touchmove 는 초당 수십 번 돌아 매번 DOM 을 훑으면 버벅인다.
      armed = !!t && shouldLockEdgeScroll({
        clientX: t.clientX,
        canGoBack: this.pageNav.canGoBack(),
        overlayOpen: isOverlayOpen(),
        inHorizontalScroller: isInHorizontalScroller(t.target as Element | null),
      });
    };
    const onTouchMove = (e: TouchEvent) => {
      if (armed && e.cancelable) e.preventDefault();
    };
    const clear = () => {
      armed = false;
    };

    // 🔴 zone 밖에서 듣는다 — touchmove 마다 변화 감지가 돌면 눈에 띄게 버벅인다
    //    (리더의 장 넘김 드래그와 같은 규칙).
    this.zone.runOutsideAngular(() => {
      document.addEventListener('touchstart', onTouchStart, {passive: true, capture: true});
      document.addEventListener('touchmove', onTouchMove, {passive: false, capture: true});
      document.addEventListener('touchend', clear, {passive: true, capture: true});
      document.addEventListener('touchcancel', clear, {passive: true, capture: true});
    });
  }
}

/** 시트·컨펌·액션 메뉴·팝오버가 떠 있는가. 떠 있으면 그 터치는 뒤로가기의 것이 아니다. */
function isOverlayOpen(): boolean {
  return !!document.querySelector(
    'ion-modal.show-modal, ion-action-sheet.show-action-sheet, ion-alert.show-alert, ion-popover.show-popover',
  );
}

/** 가로로 실제 넘치는 조상이 있는가 (스크롤 여지가 없는 컨테이너는 제외한다). */
function isInHorizontalScroller(el: Element | null): boolean {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
  }
  return false;
}

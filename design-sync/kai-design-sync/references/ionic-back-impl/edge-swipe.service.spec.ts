import {EDGE_SWIPE_PX, shouldLockEdgeScroll} from './edge-swipe.service';

/**
 * 모서리 스크롤 잠금 판정 계약.
 *
 * ★ 합성 `TouchEvent` 는 `isTrusted:false` 라 Ionic 제스처를 구동하지 못하므로 브라우저로 검증할 수 없다
 *   (이 저장소의 확립된 사실). 그래서 **판정만이라도** 여기서 고정한다.
 * 🔴 네 조건 중 하나라도 새면 실제 화면이 깨진다 — 아래 각 케이스가 그 깨지는 화면이다.
 */
describe('shouldLockEdgeScroll', () => {
  const base = {clientX: 10, canGoBack: true, overlayOpen: false, inHorizontalScroller: false};

  it('모서리 + 뒤로 갈 곳 있음 → 잠근다', () => {
    expect(shouldLockEdgeScroll(base)).toBe(true);
  });

  it('모서리 밖이면 잠그지 않는다', () => {
    expect(shouldLockEdgeScroll({...base, clientX: EDGE_SWIPE_PX + 1})).toBe(false);
  });

  it('경계값 50 은 포함한다 — Ionic 의 isAtEdge 가 `startX <= 50` 이다', () => {
    expect(shouldLockEdgeScroll({...base, clientX: EDGE_SWIPE_PX})).toBe(true);
  });

  it('🔴 뒤로 갈 곳이 없으면(탭 루트) 잠그지 않는다 — 리더·홈 왼쪽 세로 스크롤이 죽으면 안 된다', () => {
    expect(shouldLockEdgeScroll({...base, canGoBack: false})).toBe(false);
  });

  it('🔴 오버레이가 떠 있으면 잠그지 않는다 — 시트 18종은 계속 모달이다', () => {
    expect(shouldLockEdgeScroll({...base, overlayOpen: true})).toBe(false);
  });

  it('🔴 가로 스크롤 목록 안이면 잠그지 않는다 — 홈 타일·모임 레일·탭 칩이 그 자리다', () => {
    expect(shouldLockEdgeScroll({...base, inHorizontalScroller: true})).toBe(false);
  });

  it('모서리 밖이면 다른 조건과 무관하게 false', () => {
    expect(shouldLockEdgeScroll({
      clientX: 200, canGoBack: true, overlayOpen: false, inHorizontalScroller: false,
    })).toBe(false);
  });
});

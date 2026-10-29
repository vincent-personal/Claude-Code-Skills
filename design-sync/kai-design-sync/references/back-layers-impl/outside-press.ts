/**
 * 팝오버 바깥 누름 닫기 + 그 누름 삼키기 (2026-10-05 — "배경을 클릭하면 아래 버튼이 눌린다" 사용자 리포트).
 * 규칙 원본: 콘솔 CLAUDE.md "★ 팝오버(드롭다운) 바깥 클릭 규칙".
 *
 * 왜 투명 `fixed inset-0` 백드롭이 아닌가:
 *   백드롭은 transform·filter·backdrop-filter 조상(glass 헤더, fadeInUp 애니메이션 래퍼 등) 안에서
 *   뷰포트가 아니라 그 조상을 containing block으로 삼아 일부만 덮고, 덮지 못한 곳의 클릭은 아래 버튼으로 간다.
 *   또 sticky 헤더(z-30) 같은 스택 컨텍스트 밖으로 패널을 띄울 수 없어 z-index로도 못 이긴다.
 *   문서 캡처 단계 리스너는 DOM 위치·z-index와 무관하게 동작한다.
 *
 * 동작:
 *   - 바깥 `pointerdown`(캡처) → 기본 동작(포커스 이동)·전파 차단 + `onOutside()`(닫기)
 *   - 이어지는 짝 `mousedown`·`click`도 캡처 단계에서 삼킨다 — 닫힌 뒤(리스너 해제 뒤)에 도착해도 삼키도록
 *     별도 1회성으로 무장한다. click이 끝내 오지 않으면(드래그 등) 다음 pointerdown에서 무장 해제.
 *   - `click`이 아닌 `pointerdown`에서 닫는 이유: iOS Safari는 비대화형 영역 탭의 click을 document에 안정적으로 주지 않는다.
 *   - 안쪽 판정(`isInside`)에는 **트리거도 포함**해야 한다 — 빠지면 트리거 클릭이 삼켜져 토글이 깨진다.
 *
 * @returns 해제 함수 — 팝오버가 닫힐 때(effect onCleanup) 호출. 이미 무장된 짝 click 삼키기는 유지된다.
 */
export function listenOutsidePress(
  doc: Document,
  isInside: (event: Event) => boolean,
  onOutside: () => void,
): () => void {
  let active = true;
  let armed = false;
  let disarmTimer: ReturnType<typeof setTimeout> | null = null;

  const swallow = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };
  const onSwallowClick = (e: Event): void => {
    swallow(e);
    disarm();
  };
  const disarm = (): void => {
    if (disarmTimer) {
      clearTimeout(disarmTimer);
      disarmTimer = null;
    }
    if (!armed) return;
    armed = false;
    doc.removeEventListener('mousedown', swallow, true);
    doc.removeEventListener('click', onSwallowClick, true);
    doc.removeEventListener('pointerdown', disarm, true);
    doc.removeEventListener('pointerup', scheduleDisarm, true);
    doc.removeEventListener('pointercancel', scheduleDisarm, true);
  };
  // 짝 click은 pointerup 직후 같은 제스처 안에서 온다 — 그 뒤에도 남아 있으면(드래그·스크롤·취소)
  // 다음 키보드·보조기술 click을 삼키게 되므로 손을 뗀 직후 짧은 유예 뒤 해제 (교차 검증 2026-10-05)
  const scheduleDisarm = (): void => {
    if (disarmTimer) clearTimeout(disarmTimer);
    disarmTimer = setTimeout(disarm, 80);
  };
  const arm = (): void => {
    armed = true;
    doc.addEventListener('mousedown', swallow, true);
    doc.addEventListener('click', onSwallowClick, true);
    // 현재 디스패치 중 추가된 리스너는 이번 이벤트에 호출되지 않는다 → "다음" pointerdown에서만 해제
    doc.addEventListener('pointerdown', disarm, true);
    doc.addEventListener('pointerup', scheduleDisarm, true);
    doc.addEventListener('pointercancel', scheduleDisarm, true);
  };
  // 키보드(Tab)로 포커스가 팝오버 밖으로 나가면 닫는다 — 이 경우는 삼키지 않는다(정상 탐색)
  const onFocusIn = (e: Event): void => {
    if (!active || isInside(e)) return;
    onOutside();
  };

  const onPointerDown = (e: Event): void => {
    if (!active || isInside(e)) return;
    swallow(e);
    disarm(); // 이전 무장 잔여 정리 후 재무장
    arm();
    onOutside();
  };

  doc.addEventListener('pointerdown', onPointerDown, true);
  doc.addEventListener('focusin', onFocusIn, true);
  return () => {
    active = false;
    doc.removeEventListener('pointerdown', onPointerDown, true);
    doc.removeEventListener('focusin', onFocusIn, true);
  };
}

/** 이벤트 경로에 주어진 요소 중 하나라도 있는가 — `isInside` 판정 헬퍼 (null 요소는 무시) */
export function eventWithin(event: Event, ...elements: (Element | null | undefined)[]): boolean {
  const path = event.composedPath();
  return elements.some((el) => !!el && path.includes(el));
}

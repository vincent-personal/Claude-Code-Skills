import { LocationStrategy } from '@angular/common';
import { DestroyRef, Injectable, Injector, Signal, assertInInjectionContext, effect, inject, signal, untracked } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
} from '@angular/router';
import { GateHandler, GatePop, HistoryGate, PopVerdict, overlayOf } from './history-gate';
import { LayerAwareLocationStrategy } from './layer-aware-location-strategy';

/**
 * 뒤로가기 층 서비스 (2026-10-22, 지침서 `.plan/back-closes-layers.md` G3·C1·C3 — 규칙 원본 `docs/claude/overlays.md` "뒤로가기 층").
 *
 * 모바일 뒤로가기(안드로이드 백·iOS 가장자리 스와이프·데스크탑 뒤로) = `popstate` 하나. 겹침(드로워·시트·다이얼로그·확인창·라이트박스·팝오버)을
 * 열 때 **같은 URL로 히스토리 한 칸**(마커)을 쌓고, 뒤로가기가 오면 맨 위 한 겹만 닫는다. X·ESC·바깥으로 닫으면 쌓은 칸을 되감는다.
 *
 * 층 종류:
 *   - pushed : 마커 칸을 쌓은 층 (보통)
 *   - url    : `?overlay=` URL 오버레이가 이미 칸을 쌓은 층 — 래퍼가 그 자리를 claim(추가 push 없음). 닫힘은 URL 규약이 소유
 *   - none   : 칸을 못 쌓은 층 (사용자 활성화 없음·라우터 이동 중·잠긴 채 열림·관문 비무장) — X·ESC·바깥으로만 닫힌다.
 *              단 아래 층이 현재 칸을 소유하면 뒤로가기 → 삼키고 한 칸 앞으로 되돌린 뒤(bounce) 이 층만 닫는다(C1)
 *
 * 관문(HistoryGate)이 무장되지 않았으면(기존 spec — provideLocationMocks) **완전 비활성**: 스택·라우터 구독 모두 없음.
 */

export type BackLayerKind = 'pushed' | 'url' | 'none';
/** 닫힘 사유 — back(뒤로가기) · route(경로 이동) · heal(URL 정합 회복) · bfcache-heal */
export type BackLayerCloseReason = 'back' | 'route' | 'heal' | 'bfcache-heal';

export interface BackLayerSpec {
  /** 층을 닫는다 — 우발적 닫힘과 같은 경로(초안 보존)로. 멱등이어야 한다 */
  close(reason: BackLayerCloseReason): void;
  /** 지금 잠겼는가(저장 중 dismissible=false 등) — 잠긴 층은 뒤로가기에 닫히지 않는다 */
  isLocked?: () => boolean;
  /** URL 오버레이 자리 claim 허용(래퍼·URL 오버레이 호스트만). 확인창·라이트박스는 금지 */
  claim?: boolean;
}

interface Layer {
  readonly id: string;
  kind: BackLayerKind;
  /** pushed·url = 소유 칸 번호 */
  idx: number;
  close: (reason: BackLayerCloseReason) => void;
  isLocked?: () => boolean;
  /** 닫혔고 칸 되감기만 남음 */
  released: boolean;
  /** 마커 칸 URL이 replaceUrl 미러로 바뀌었다 */
  chain: boolean;
}

let layerSeq = 0;

@Injectable({ providedIn: 'root' })
export class BackLayerService implements GateHandler {
  private readonly gate = inject(HistoryGate);
  private readonly injector = inject(Injector);
  private readonly stack: Layer[] = [];
  private router: Router | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private settleAfterNav = false;

  /**
   * 지금 열린 층 수 (2026-10-22 모바일 셸 F0 — 시트·드로워·다이얼로그·확인창·터치 팝오버가 열리면 FAB를 숨긴다).
   * 관문 비무장(spec·데스크톱 브라우저 기본)에서도 open/dismiss/close에서 증감한다 — 스택과 별개 집합
   */
  readonly openCount = signal(0);
  private readonly openIds = new Set<string>();
  private markOpen(id: string): void {
    this.openIds.add(id);
    this.openCount.set(this.openIds.size);
  }
  private markClosed(id: string): void {
    if (this.openIds.delete(id)) this.openCount.set(this.openIds.size);
  }

  constructor() {
    // strategy가 만들어져야 관문이 무장된다 — LocationStrategy를 꺼내 보는 것으로 생성을 보장
    const strategy = inject(LocationStrategy, { optional: true });
    gateRef = this.gate;
    if (!(strategy instanceof LayerAwareLocationStrategy) || !this.gate.armed) return;
    this.gate.setHandler(this);
    this.router = this.injector.get(Router, null);
    this.router?.events.subscribe((e) => this.onRouterEvent(e));
    inject(DestroyRef).onDestroy(() => this.gate.setHandler(null));
  }

  /** 층 열기 — 층 id 반환(비활성이면 등록 없이 id만) */
  open(spec: BackLayerSpec): string {
    const id = `bl${++layerSeq}`;
    this.markOpen(id);
    if (!this.router) return id;
    const layer: Layer = {
      id,
      kind: 'none',
      idx: this.gate.cur.idx,
      close: (reason) => {
        this.markClosed(id);
        spec.close(reason);
      },
      isLocked: spec.isLocked,
      released: false,
      chain: false,
    };
    // 지금 칸을 소유한 url 층만 "이미 열림" — 오버레이→오버레이 push에서 옛 층의 dismiss보다 새 층의 open이 먼저 와도 claim한다
    const urlOpen = this.stack.some((l) => l.kind === 'url' && !l.released && l.idx === this.gate.cur.idx);
    if (spec.claim && this.gate.urlTokenIdx !== null && this.gate.urlTokenIdx === this.gate.cur.idx && !urlOpen) {
      layer.kind = 'url';
      layer.idx = this.gate.urlTokenIdx;
    } else if (this.canPush(spec)) {
      const idx = this.gate.pushMarker(id);
      if (idx !== null) {
        layer.kind = 'pushed';
        layer.idx = idx;
      }
    }
    this.stack.push(layer);
    return id;
  }

  /** 층 닫힘 통지(X·ESC·바깥·확인·취소·파괴) — 알 수 없는 id·이미 닫힌 층은 무시(멱등) */
  dismiss(id: string): void {
    this.markClosed(id);
    const i = this.stack.findIndex((l) => l.id === id);
    if (i < 0) return;
    const layer = this.stack[i];
    if (layer.released) return;
    if (layer.kind !== 'pushed') {
      this.stack.splice(i, 1);
      return;
    }
    layer.released = true;
    this.scheduleSettle();
  }

  /**
   * URL 오버레이를 코드로 닫기 직전 — 그 위에 쌓인 마커 칸을 먼저 되감는다(위 층은 close('route')).
   * 되감을 것이 없으면 null(호출측은 동기로 계속).
   */
  unwindAbove(): Promise<void> | null {
    if (!this.router) return null;
    const token = this.gate.urlTokenIdx;
    const cur = this.gate.cur.idx;
    if (token === null) return null;
    const above = this.stack.filter((l) => (l.kind === 'pushed' && l.idx > token && cur > token) || (l.kind === 'none' && !l.released && this.stack.indexOf(l) > this.urlLayerIndex()));
    for (const l of [...above].reverse()) {
      if (l.released) continue;
      l.released = true;
      l.close('route');
    }
    // none 층은 칸이 없다 — 스택에서만 뺀다. 칸 없는 위층만 있으면(cur === token) 되감기 없이 동기로 끝낸다(교차 검증 2026-10-22 — 확인창이 서랍보다 늦게 닫히는 역순 방지)
    this.remove(above.filter((l) => l.kind === 'none'));
    const pushed = above.filter((l) => l.kind === 'pushed');
    if (cur <= token) return null;
    return new Promise<void>((resolve) => {
      this.gate.go(
        token - cur,
        'unwind',
        (pop) => {
          this.remove(pushed);
          this.fixChain(pushed, pop);
          resolve();
          return 'swallow';
        },
        () => resolve(),
      );
    });
  }

  // ── GateHandler ─────────────────────────────────────────────────────

  onPop(pop: GatePop): PopVerdict {
    const { fromIdx, toIdx, fromPath, toPath } = pop;
    const samePath = fromPath === toPath;
    if (toIdx > fromIdx) {
      // 앞으로 — 같은 URL이면 이미 닫힌 층의 죽은 칸이다(다시 열 수 없다) → 한 칸 더 건너뛴다
      if (samePath) {
        this.gate.skip(1);
        return 'swallow';
      }
      return 'pass';
    }
    if (toIdx === fromIdx) return samePath ? 'swallow' : 'pass';

    // ── 뒤로 ──
    const top = this.topOpen();
    if (top && top.kind === 'none' && fromIdx - toIdx === 1) {
      // C1 bounce-recovery: 칸 없는 층이 맨 위 — 삼키고(라우터 무반응) 한 칸 앞으로 되돌린 뒤 이 층만 닫는다.
      // 아래 층이 칸을 소유할 때뿐 아니라 단독 none(비동기 뒤 열림 등)도 — pass하면 겹침 하나 닫으려던 뒤로가기가 화면까지 떠난다
      // (교차 검증 2026-10-22). 앱 첫 칸(이전 칸이 다른 문서)에서는 popstate 자체가 없어 보장 불가(C1)
      this.gate.go(1, 'bounce', () => 'swallow');
      this.remove([top]);
      top.close('back');
      return 'swallow';
    }

    const closed: Layer[] = [];
    let urlRemoved = false;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const l = this.stack[i];
      if (l.kind === 'none' && !l.released) closed.push(l);
      else if (l.kind === 'pushed' && l.idx > toIdx) closed.push(l);
      else if (l.kind === 'url' && l.idx > toIdx && !samePath) urlRemoved = true; // 라우터가 URL로 닫는다
      else if (l.released) closed.push(l);
      else break;
    }
    this.remove(closed);
    if (urlRemoved) this.remove(this.stack.filter((l) => l.kind === 'url' && l.idx > toIdx));
    for (const l of closed) {
      if (l.released) continue;
      if (l.isLocked?.()) {
        // 잠긴 층(저장 중)은 닫지 않는다 — 칸은 이미 지나갔으니 'none'으로 강등해 남긴다
        l.kind = 'none';
        this.stack.push(l);
        continue;
      }
      l.close('back');
    }
    const closedPushed = closed.some((l) => l.kind === 'pushed');
    if (samePath) {
      if (closed.length === 0) {
        // 닫을 층이 없는 같은 URL 칸 = 죽은 칸(새로고침 뒤 고아 마커) — 헛 뒤로를 없애려 한 칸 더
        this.gate.skip(-1);
      }
      return 'swallow';
    }
    if (closedPushed && !urlRemoved && closed.some((l) => l.chain)) {
      // 체인 URL: 마커 칸에서 replaceUrl 미러로 바뀐 URL을 착지 칸에 옮기고 삼킨다(라우터는 이미 그 URL에 있다)
      this.gate.fixLandingPath(fromPath);
      return 'swallow';
    }
    return 'pass';
  }

  consumeReleasedAt(idx: number): boolean {
    const run = this.releasedRunAtTop();
    if (!run.length || run[0].idx !== idx) return false;
    // 맨 위 칸만 재활용 — 아래의 연속 released 칸은 고아로 남아 뒤로가기 때 같은 URL 건너뛰기로 정리된다
    this.remove(run);
    return true;
  }

  onReplacedPath(idx: number): void {
    for (const l of this.stack) if (l.kind === 'pushed' && l.idx === idx) l.chain = true;
  }

  onResync(idx: number): void {
    // bfcache 복귀 — 현재 칸 위의 pushed 층은 이미 칸이 없다
    const stale = this.stack.filter((l) => l.kind === 'pushed' && l.idx > idx);
    this.remove(stale);
    for (const l of stale) if (!l.released) l.close('bfcache-heal');
  }

  // ── 내부 ────────────────────────────────────────────────────────────

  private canPush(spec: BackLayerSpec): boolean {
    if (this.router?.getCurrentNavigation()) return false; // 가드 확인창 등 — 이동 중 push 금지
    if (spec.isLocked?.()) return false;
    if (this.gate.traversing) return false;
    return this.gate.activationProbe();
  }

  private topOpen(): Layer | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) if (!this.stack[i].released) return this.stack[i];
    return undefined;
  }

  private urlLayerIndex(): number {
    for (let i = this.stack.length - 1; i >= 0; i--) if (this.stack[i].kind === 'url') return i;
    return -1;
  }

  /** 스택 맨 위에서부터 연속된 released pushed 층(번호도 연속) — [위, 아래…] */
  private releasedRunAtTop(): Layer[] {
    const run: Layer[] = [];
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const l = this.stack[i];
      if (!l.released || l.kind !== 'pushed') break;
      if (run.length && run[run.length - 1].idx - 1 !== l.idx) break;
      run.push(l);
    }
    return run;
  }

  private remove(layers: Layer[]): void {
    for (const l of layers) {
      const i = this.stack.indexOf(l);
      if (i >= 0) this.stack.splice(i, 1);
    }
  }

  private fixChain(layers: Layer[], pop: GatePop): void {
    if (layers.some((l) => l.chain) && pop.toPath !== pop.fromPath) this.gate.fixLandingPath(pop.fromPath);
  }

  private scheduleSettle(): void {
    if (this.settleTimer) return;
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.settle();
    });
  }

  /** 닫힌 층의 마커 칸 되감기 — 같은 틱에 닫힌 여러 층은 historyGo(-k) 1회 */
  private settle(): void {
    if (this.router?.getCurrentNavigation()) {
      this.settleAfterNav = true; // 이동이 끝나면(그 사이 push는 replace로 소비된다) 다시
      return;
    }
    if (this.gate.traversing) {
      this.scheduleSettle();
      return;
    }
    const run = this.releasedRunAtTop();
    if (!run.length) return;
    if (run[0].idx !== this.gate.cur.idx) {
      // 마커 칸 위에 다른 칸이 쌓였다(쿼리 이동 등) — 되감을 수 없다. 고아로 버린다(뒤로가기 때 같은 URL 건너뛰기)
      this.remove(run);
      this.scheduleSettle();
      return;
    }
    this.gate.go(
      -run.length,
      'dismiss',
      (pop) => {
        this.remove(run);
        this.fixChain(run, pop);
        if (this.releasedRunAtTop().length) this.scheduleSettle();
        return 'swallow';
      },
      // 중단(정체·사용자 끼어듦) = 고아로 버린다 — 다시 되감으면 첫 이동의 pop이 아직 오는 중일 때 두 번 되감는다
      () => this.remove(run),
    );
  }

  private onRouterEvent(e: unknown): void {
    if (e instanceof NavigationStart) {
      // C3: 관문이 삼키지 않고 라우터에 넘긴 이동 중 경로가 바뀌면 열린 pushed·none 층 전부 닫는다(라우터 이동은 그대로).
      // pushed는 released로 — 곧 올 push가 그 칸을 replace로 재활용([B, 마커] → [B, NEW]), 이동이 취소되면 settle이 되감는다
      if (pathOf(e.url) === pathOf(this.router!.url)) return;
      const open = this.stack.filter((l) => !l.released && l.kind !== 'url');
      for (const l of [...open].reverse()) {
        if (l.kind === 'none') this.remove([l]);
        else l.released = true;
        l.close('route');
      }
      if (open.some((l) => l.kind === 'pushed')) this.settleAfterNav = true;
      return;
    }
    if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError || e instanceof NavigationSkipped) {
      if (e instanceof NavigationEnd && !overlayOf(e.urlAfterRedirects)) {
        // URL에서 오버레이가 내려갔는데 남은 url 층 — 정합 회복
        const urls = this.stack.filter((l) => l.kind === 'url');
        this.remove(urls);
        for (const l of urls) l.close('heal');
      }
      if (this.settleAfterNav) {
        this.settleAfterNav = false;
        this.scheduleSettle();
      }
    }
  }
}

function pathOf(url: string): string {
  const i = url.search(/[?#]/);
  return i < 0 ? url : url.slice(0, i);
}


export interface BindBackLayerOptions {
  /** 터치(hover:none) 기기에서만 — 팝오버(호버성 메뉴)는 데스크탑에서 칸을 쌓으면 과하다 */
  coarseOnly?: boolean;
  /** URL 오버레이 자리 claim 허용 */
  claim?: boolean;
  isLocked?: () => boolean;
  /** false면 등록하지 않는다(래퍼 `backLayer="off"`) */
  enabled?: () => boolean;
}

/**
 * 열림 신호 ↔ 뒤로가기 층 배선 (주입 컨텍스트 전용). 래퍼(app-dialog·app-drawer·app-sheet)·라이트박스·팝오버·raw p-drawer가 쓴다.
 * - 열림(true 전이) = 층 열기 / 닫힘(false 전이)·파괴 = dismiss
 * - 뒤로가기로 닫힐 때 `close(reason)`가 불린다 — 호출측은 **우발적 닫힘(ESC·마스크)과 같은 경로**로 닫는다(초안 보존)
 * - 반환 = G5 순간 닫힘 신호(닫힘이 터치 기기 popstate 500ms 안이면 true) — 래퍼가 `motionOptions {leave:false}`로 쓴다
 */
export function bindBackLayer(
  isOpen: () => boolean,
  close: (reason: BackLayerCloseReason) => void,
  opts: BindBackLayerOptions = {},
): Signal<boolean> {
  assertInInjectionContext(bindBackLayer);
  const layers = inject(BackLayerService);
  const instant = signal(false);
  let id: string | null = null;
  effect(() => {
    const shown = isOpen();
    const open = shown && (opts.enabled?.() ?? true);
    untracked(() => {
      instant.set(!shown && instantLeaveAfterPop());
      if (open && id === null) {
        if (opts.coarseOnly && !isCoarsePointer()) return;
        id = layers.open({
          claim: opts.claim,
          isLocked: opts.isLocked,
          close: (reason) => {
            id = null;
            close(reason);
          },
        });
      } else if (!open && id !== null) {
        const mine = id;
        id = null;
        layers.dismiss(mine);
      }
    });
  });
  inject(DestroyRef).onDestroy(() => {
    if (id !== null) layers.dismiss(id);
    id = null;
  });
  return instant.asReadonly();
}

/** G5 leave 애니메이션 끄기 값 — 래퍼 `[motionOptions]` */
export const LEAVE_INSTANT = { leave: false } as const;

/** 터치 위주 기기(호버 없음) — 팝오버 등록·G5 순간 닫힘 판정 */
export function isCoarsePointer(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
}

/** 래퍼 입력 `backLayer` — auto(기본) | off */
export type BackLayerMode = 'auto' | 'off';

/**
 * G5 순간 닫힘 — 터치 기기에서 popstate 직후 500ms 안의 닫힘이면 true(래퍼가 leave 애니메이션을 끈다).
 * iOS 가장자리 스와이프·안드로이드 백 전환 스냅샷이 이미 "닫히는 모습"을 보여 준 뒤 또 미끄러져 닫히는 깜빡임을 막는다(⚠️실기기).
 * 주입 컨텍스트 밖에서도 부를 수 있게 관문은 전역 인스턴스 참조로 읽는다.
 */
export function instantLeaveAfterPop(): boolean {
  return gateRef?.recentPop(500) === true && isCoarsePointer();
}

let gateRef: HistoryGate | null = null;

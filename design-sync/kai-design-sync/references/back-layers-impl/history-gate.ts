import { Injectable } from '@angular/core';

/**
 * 히스토리 관문(HistoryGate) — "뒤로가기 = 맨 위 겹침 한 겹 닫기"의 바닥 장치 (2026-10-22, 지침서 `.plan/back-closes-layers.md` G1·C2·C4·C7).
 * 규칙 원본: `docs/claude/overlays.md` "뒤로가기 층" 절.
 *
 * Router에 의존하지 않는다 — `LayerAwareLocationStrategy`가 생성될 때 `arm(platform)`으로 무장하고,
 * 그 strategy가 모든 push·replace·popstate를 이 관문에 통과시킨다. 무장되지 않으면(기존 spec 대부분 — provideLocationMocks)
 * 아무 일도 하지 않는다.
 *
 * 하는 일:
 *   ① 모든 히스토리 항목 state에 단조 증가 번호(`__churchonHIdx`)를 찍는다 — "지금 몇 번째 칸인가"를 popstate에서 안다
 *   ② 자기 트래버설(historyGo)을 직렬 상태기계로 — 목표 칸 popstate(ack)만 자기 것으로 삼키고, 그 사이 push·replace·go는 큐에 둔다(C4)
 *   ③ `?overlay=`(URL 오버레이)가 처음 붙은 칸 번호(urlTokenIdx) — 래퍼가 그 URL 층 자리를 claim할지 판정하는 근거
 *   ④ bfcache 복귀(pageshow.persisted)에서 현재 칸 재수립(C7)
 *   ⑤ 마지막 popstate 시각(G5 순간 닫힘 판정)
 */

/** 항목 번호 키 — gate 전용 키(라우터 키 navigationId·ɵrouterPageId·ɵrouterUrl과 겹치지 않는다, C6) */
export const HISTORY_IDX_KEY = '__churchonHIdx';
/** 뒤로가기 층 마커 키 — 값 = 층 id. "이 칸은 겹침을 열려고 같은 URL로 쌓은 칸" */
export const LAYER_MARK_KEY = '__churchonLayer';

/** URL(쿼리) 오버레이 파라미터 이름 — url-overlay.ts `OVERLAY_QUERY_PARAM`과 같은 값(순환 import 회피용 사본) */
const OVERLAY_PARAM = 'overlay';

export type HistoryState = Record<string, unknown>;

/** strategy가 관문에 넘기는 플랫폼 손잡이 — raw 호출은 관문을 다시 타지 않는다 */
export interface GatePlatform {
  /** 현재 경로(pathname+search+hash) — 같은 URL 판정용 */
  path(): string;
  state(): HistoryState | null;
  rawPush(state: HistoryState, path: string): void;
  rawReplace(state: HistoryState, path: string): void;
  rawGo(delta: number): void;
}

/** popstate 한 건의 요약 */
export interface GatePop {
  readonly fromIdx: number;
  readonly toIdx: number;
  readonly fromPath: string;
  readonly toPath: string;
}

export type PopVerdict = 'swallow' | 'pass';

/** 층 서비스가 관문에 거는 손잡이 (BackLayerService) */
export interface GateHandler {
  /** 자기 트래버설이 아닌 popstate — 삼킬지 판정 */
  onPop(pop: GatePop): PopVerdict;
  /** push 직전 — 현재 칸이 "닫힌(released) 층 마커"면 소비하고 true(→ push를 replace로 전환, G2) */
  consumeReleasedAt(idx: number): boolean;
  /** 같은 칸에서 URL이 바뀐 replace — 그 칸이 층 마커면 "체인 URL" 기록 */
  onReplacedPath(idx: number, path: string): void;
  /** bfcache 복귀 — 현재 칸 기준으로 층 정리 */
  onResync(idx: number): void;
}

interface Traversal {
  readonly purpose: string;
  readonly targetIdx: number;
  readonly onAck: (pop: GatePop) => PopVerdict;
  readonly onAbort?: () => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/** 자기 트래버설 안전 상한 — popstate가 끝내 오지 않으면 성공으로 치지 않고 history.state 기준으로 재동기화한다(C4) */
const TRAVERSAL_GUARD_MS = 1500;

/** 경로의 `?overlay=` 값 (없으면 null) */
export function overlayOf(path: string): string | null {
  const q = path.indexOf('?');
  if (q < 0) return null;
  const h = path.indexOf('#', q);
  const search = path.slice(q + 1, h < 0 ? undefined : h);
  return new URLSearchParams(search).get(OVERLAY_PARAM) || null;
}

function idxOf(state: unknown): number | null {
  const v = (state as HistoryState | null)?.[HISTORY_IDX_KEY];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

@Injectable({ providedIn: 'root' })
export class HistoryGate {
  /** strategy가 무장했는가 — false면 층 서비스 전체가 비활성(inert) */
  armed = false;
  /** 현재 칸 */
  readonly cur = { idx: 0, path: '' };
  /** `?overlay=`가 처음 붙은 칸 번호 (없으면 null) */
  urlTokenIdx: number | null = null;
  /** 마지막 popstate 시각(performance.now) */
  lastPopAt = -Infinity;
  /**
   * push 허용 판정 — 지금 사용자 활성화(transient activation) 중인가 (C2: `isActive`만, `hasBeenActive` 금지).
   * 활성화 없이 쌓은 칸은 Chrome이 뒤로가기에서 건너뛰므로 그런 칸은 쌓지 않는다. spec이 교체한다.
   */
  activationProbe: () => boolean = () =>
    (globalThis.navigator as Navigator & { userActivation?: { isActive: boolean } })?.userActivation?.isActive === true;

  private platform: GatePlatform | null = null;
  private handler: GateHandler | null = null;
  private traversal: Traversal | null = null;
  private readonly queue: Array<() => void> = [];
  private skipPending = false;
  /** 시간 초과로 폐기한 트래버설의 목표 칸 — 늦게 도착한 그 pop을 사용자 뒤로가기로 오인하지 않게 잠시 기억(교차 검증 2026-10-22) */
  private stale: { targetIdx: number; until: number } | null = null;
  private readonly onPageShow = (e: PageTransitionEvent): void => {
    if (e.persisted) this.resync();
  };

  /** strategy 생성자에서 1회 — 부트 칸에 번호가 없으면 찍고(있으면 이어 쓴다), URL 토큰을 세운다 */
  arm(platform: GatePlatform): void {
    if (this.armed) return;
    this.platform = platform;
    this.armed = true;
    const state = platform.state();
    const path = platform.path();
    const idx = idxOf(state);
    if (idx === null) {
      platform.rawReplace({ ...(state ?? {}), [HISTORY_IDX_KEY]: 0 }, path);
      this.cur.idx = 0;
    } else {
      this.cur.idx = idx;
    }
    this.cur.path = path;
    this.urlTokenIdx = overlayOf(path) ? this.cur.idx : null;
    globalThis.addEventListener?.('pageshow', this.onPageShow as EventListener);
  }

  setHandler(handler: GateHandler | null): void {
    this.handler = handler;
  }

  get traversing(): boolean {
    return this.traversal !== null;
  }

  /** pop 직후 ms 안인가 (G5 순간 닫힘) */
  recentPop(ms = 500): boolean {
    return now() - this.lastPopAt < ms;
  }

  // ── strategy가 부르는 통로 ─────────────────────────────────────────────

  /**
   * push — 자기 트래버설 중이면 큐(C4), 현재 칸이 닫힌 층 마커면 replace로 전환(G2), 아니면 번호 cur+1.
   * 라우터 키가 늘 우선이고 관문은 자기 키만 덧붙인다(C6).
   */
  push(state: HistoryState | null, path: string, onDone?: (idx: number) => void): void {
    const platform = this.platform;
    if (!platform) return;
    if (this.traversal) {
      this.queue.push(() => this.push(state, path, onDone));
      return;
    }
    const prevPath = this.cur.path;
    if (this.handler?.consumeReleasedAt(this.cur.idx)) {
      // 닫힌 층의 마커 칸을 새 칸으로 재활용 — [B, 마커] + push NEW = [B, NEW] (되감기 예약은 소비로 사라진다)
      platform.rawReplace({ ...(state ?? {}), [HISTORY_IDX_KEY]: this.cur.idx }, path);
    } else {
      const next = this.cur.idx + 1;
      platform.rawPush({ ...(state ?? {}), [HISTORY_IDX_KEY]: next }, path);
      this.cur.idx = next;
    }
    this.cur.path = platform.path();
    this.trackToken(prevPath, this.cur.path, true);
    onDone?.(this.cur.idx);
  }

  /**
   * replace — 같은 물리 칸이므로 관문 키(번호·층 마커)는 들어온 state에 없으면 이어 붙인다.
   * URL이 같고 들어온 state가 기존 키를 잃었으면(라우터 resetUrlToCurrentUrlTree 등) 기존 키도 재부착(C6).
   */
  replace(state: HistoryState | null, path: string): void {
    const platform = this.platform;
    if (!platform) return;
    if (this.traversal) {
      this.queue.push(() => this.replace(state, path));
      return;
    }
    const prevPath = this.cur.path;
    const curState = platform.state() ?? {};
    const merged: HistoryState = { ...(state ?? {}) };
    if (!(HISTORY_IDX_KEY in merged)) merged[HISTORY_IDX_KEY] = this.cur.idx;
    if (LAYER_MARK_KEY in curState && !(LAYER_MARK_KEY in merged)) merged[LAYER_MARK_KEY] = curState[LAYER_MARK_KEY];
    platform.rawReplace(merged, path);
    const newPath = platform.path();
    if (newPath === prevPath) {
      // 같은 URL replace — 라우터 state만 갈아 끼운 경우 기존 비라우터 키(오버레이 소유권 마커 등)를 잃지 않게
      let lost = false;
      for (const k of Object.keys(curState)) if (!(k in merged)) { merged[k] = curState[k]; lost = true; }
      if (lost) platform.rawReplace(merged, path);
    }
    this.cur.idx = idxOf(merged) ?? this.cur.idx;
    this.cur.path = newPath;
    this.trackToken(prevPath, newPath, false);
    if (newPath !== prevPath) this.handler?.onReplacedPath(this.cur.idx, newPath);
  }

  /** popstate — 'swallow'이면 strategy가 Location(→ 라우터·스크롤 복원·nav-progress·url-overlay)에 넘기지 않는다 */
  onPop(state: unknown): PopVerdict {
    const platform = this.platform;
    if (!platform) return 'pass';
    this.lastPopAt = now();
    this.skipPending = false;
    const toIdx = idxOf(state);
    const fromIdx = this.cur.idx;
    const fromPath = this.cur.path;
    const toPath = platform.path();
    if (toIdx === null) {
      // 관문 밖 칸(번호 없음) — 판정 불가. 진행 중 트래버설은 폐기하고 그대로 통과
      this.abortTraversal();
      this.cur.path = toPath;
      this.urlTokenIdx = overlayOf(toPath) ? this.cur.idx : null;
      this.flush();
      return 'pass';
    }
    this.cur.idx = toIdx;
    this.cur.path = toPath;
    const overlay = overlayOf(toPath);
    if (!overlay) this.urlTokenIdx = null;
    else if (this.urlTokenIdx === null || this.urlTokenIdx > toIdx) this.urlTokenIdx = toIdx;

    const pop: GatePop = { fromIdx, toIdx, fromPath, toPath };
    const stale = this.stale;
    this.stale = null;
    if (stale && !this.traversal && stale.targetIdx === toIdx && now() < stale.until) {
      // 시간 초과 뒤 늦게 온 자기 트래버설 pop — 이미 재동기화했으니 라우터에 넘기지 않고 칸만 맞춘다
      this.flush();
      return 'swallow';
    }
    const t = this.traversal;
    if (t) {
      this.traversal = null;
      if (t.timer) clearTimeout(t.timer);
      if (toIdx === t.targetIdx) {
        const verdict = t.onAck(pop);
        this.flush();
        return verdict;
      }
      // 목표와 다른 pop(사용자가 끼어듦) — 현 트래버설 폐기 후 일반 판정으로(C4)
      t.onAbort?.();
    }
    const verdict = this.handler ? this.handler.onPop(pop) : 'pass';
    this.flush();
    return verdict;
  }

  // ── 층 서비스가 부르는 통로 ───────────────────────────────────────────

  /** 층 마커 칸 쌓기 — 같은 URL, 현재 state + 마커. 실패(Safari 100회/10초 SecurityError)면 null */
  pushMarker(layerId: string): number | null {
    const platform = this.platform;
    if (!platform || this.traversal) return null;
    let idx: number | null = null;
    try {
      this.push({ ...(platform.state() ?? {}), [LAYER_MARK_KEY]: layerId }, platform.path(), (i) => (idx = i));
    } catch {
      return null;
    }
    return idx;
  }

  /**
   * 자기 트래버설 — 목표 칸 popstate(ack)를 자기 것으로 받는다. 상태는 **호출 전에** 세우고 실제 이동은 한 홉 뒤
   * (popstate 처리 중 재진입 방지 — 브라우저 popstate는 원래 비동기다). 진행 중이면 큐.
   */
  go(delta: number, purpose: string, onAck: (pop: GatePop) => PopVerdict, onAbort?: () => void): void {
    if (!this.platform || delta === 0) return;
    if (this.traversal) {
      this.queue.push(() => this.go(delta, purpose, onAck, onAbort));
      return;
    }
    const t: Traversal = { purpose, targetIdx: this.cur.idx + delta, onAck, onAbort, timer: null };
    this.traversal = t;
    t.timer = setTimeout(() => this.onTraversalStalled(t), TRAVERSAL_GUARD_MS);
    queueMicrotask(() => {
      if (this.traversal === t) this.platform?.rawGo(delta);
    });
  }

  /**
   * 죽은 칸 건너뛰기(같은 URL인데 닫을 층이 없는 칸 — 새로고침 뒤 고아 마커 등). 트래버설이 아니라 일반 이동이라
   * 도착 pop은 다시 일반 판정을 탄다. 이미 건너뛰는 중이거나 첫 칸(번호 0)에서 뒤로는 하지 않는다.
   */
  skip(delta: -1 | 1): void {
    if (!this.platform || this.skipPending || this.traversal) return;
    if (delta < 0 && this.cur.idx <= 0) return;
    this.skipPending = true;
    setTimeout(() => {
      if (this.skipPending && !this.traversal) this.platform?.rawGo(delta);
    });
  }

  /** 착지한 칸의 URL을 지금(라우터가 아는) URL로 고친다 — 체인 URL 보정 */
  fixLandingPath(path: string): void {
    const platform = this.platform;
    if (!platform) return;
    platform.rawReplace({ ...(platform.state() ?? {}) }, path);
    this.cur.path = platform.path();
    this.urlTokenIdx = overlayOf(this.cur.path) ? (this.urlTokenIdx ?? this.cur.idx) : null;
  }

  // ── 내부 ─────────────────────────────────────────────────────────────

  private trackToken(prevPath: string, nextPath: string, pushed: boolean): void {
    const before = overlayOf(prevPath);
    const after = overlayOf(nextPath);
    if (!after) this.urlTokenIdx = null;
    else if (!before || this.urlTokenIdx === null || (pushed && before !== after)) this.urlTokenIdx = this.cur.idx;
  }

  private flush(): void {
    while (!this.traversal && this.queue.length) this.queue.shift()!();
  }

  private abortTraversal(): void {
    const t = this.traversal;
    if (!t) return;
    this.traversal = null;
    if (t.timer) clearTimeout(t.timer);
    t.onAbort?.();
  }

  /** popstate가 오지 않았다 — 성공으로 치지 않고 history.state로 재동기화(C4) */
  private onTraversalStalled(t: Traversal): void {
    if (this.traversal !== t) return;
    this.traversal = null;
    this.resync();
    // 아직 목표 칸이 아니면 그 pop이 늦게 올 수 있다 — 5초간 기억
    if (this.cur.idx !== t.targetIdx) this.stale = { targetIdx: t.targetIdx, until: now() + 5000 };
    t.onAbort?.();
    this.flush();
  }

  /** bfcache 복귀·트래버설 정체 — 현재 칸을 history.state·주소로 재수립(C7) */
  private resync(): void {
    const platform = this.platform;
    if (!platform) return;
    this.abortTraversal();
    this.skipPending = false;
    const idx = idxOf(platform.state());
    if (idx !== null) this.cur.idx = idx;
    this.cur.path = platform.path();
    this.urlTokenIdx = overlayOf(this.cur.path) ? this.cur.idx : null;
    this.handler?.onResync(this.cur.idx);
    this.flush();
  }
}

function now(): number {
  return globalThis.performance?.now?.() ?? Date.now();
}

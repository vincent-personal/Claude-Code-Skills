import { APP_BASE_HREF, Location, LocationChangeListener, PathLocationStrategy, PlatformLocation } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { HistoryGate, HistoryState } from './history-gate';

/**
 * 뒤로가기 층을 아는 LocationStrategy (2026-10-22, 지침서 G2). `app.config.ts`에서
 * `{ provide: LocationStrategy, useClass: LayerAwareLocationStrategy }`로 교체한다.
 *
 * 왜 strategy인가: 라우터·스크롤 복원·h1 포커스·nav-progress·url-overlay가 모두 `Location`의 popstate 하나에 매달려 있다.
 * 겹침을 닫으려고 쌓은 "같은 URL 칸"의 popstate를 그 앞에서 삼키면, 라우터가 진행 중 이동을 취소(SupersededByNewNavigation)하거나
 * NavigationSkipped를 내는 일이 아예 없다(원안 pushState+무시 latch가 깨진 이유 — advisor 실코드 확인).
 *
 * - pushState/replaceState: 전부 `HistoryGate`를 통과 — 번호 찍기·released 마커 재활용·트래버설 중 큐(C4)·라우터 키 우선 병합(C6)
 * - onPopState: 관문이 'swallow'를 주면 Location에 넘기지 않는다(hashchange는 그대로 통과)
 * - ⚠️ `withRouterConfig({canceledNavigationResolution:'computed'})` 금지(C5) — 라우터 자체 historyGo가 관문 번호와 충돌한다
 */
@Injectable()
export class LayerAwareLocationStrategy extends PathLocationStrategy {
  private readonly gate: HistoryGate;
  private readonly pl: PlatformLocation;

  constructor() {
    const pl = inject(PlatformLocation);
    super(pl, inject(APP_BASE_HREF, { optional: true }) ?? undefined);
    this.pl = pl;
    this.gate = inject(HistoryGate);
    const raw = {
      path: () => this.path(true),
      state: () => (this.pl.getState() as HistoryState | null) ?? null,
      rawPush: (state: HistoryState, path: string) => super.pushState(state, '', path, ''),
      rawReplace: (state: HistoryState, path: string) => super.replaceState(state, '', path, ''),
      rawGo: (delta: number) => super.historyGo(delta),
    };
    this.gate.arm(raw);
  }

  override pushState(state: unknown, _title: string, url: string, queryParams: string): void {
    this.gate.push(state as HistoryState | null, url + Location.normalizeQueryParams(queryParams));
  }

  override replaceState(state: unknown, _title: string, url: string, queryParams: string): void {
    this.gate.replace(state as HistoryState | null, url + Location.normalizeQueryParams(queryParams));
  }

  override onPopState(fn: LocationChangeListener): void {
    super.onPopState((ev) => {
      if (ev.type === 'popstate' && this.gate.onPop(ev.state) === 'swallow') return;
      fn(ev);
    });
  }
}

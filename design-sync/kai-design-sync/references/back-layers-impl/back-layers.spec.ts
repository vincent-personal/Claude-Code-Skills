import { Component, Injectable, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LocationStrategy, PathLocationStrategy, PlatformLocation } from '@angular/common';
import { MOCK_PLATFORM_LOCATION_CONFIG, MockPlatformLocation } from '@angular/common/testing';
import { Event as RouterEvent, NavigationSkipped, Router, provideRouter } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';

import { BackLayerCloseReason, BackLayerService } from './back-layers';
import { HISTORY_IDX_KEY, HistoryGate, LAYER_MARK_KEY } from './history-gate';
import { LayerAwareLocationStrategy } from './layer-aware-location-strategy';
import { UrlOverlay, createUrlOverlay } from './url-overlay';
import { ConfirmService } from '../../shared/services/confirm.service';
import { AppSheet } from '../../shared/components/sheet/sheet';

/**
 * 뒤로가기 층 회귀 시험 (2026-10-22 — 지침서 `.plan/back-closes-layers.md` 시나리오 1~13 + C8).
 * 하네스 = 실 Location + LayerAwareLocationStrategy + MockPlatformLocation + 실 Router(setUpLocationChangeListener).
 * ⚠️ MockPlatformLocation은 popstate를 **동기**로 낸다(브라우저는 비동기) — 순서 의존 시나리오는 `AsyncMockPlatformLocation`으로 한 번 더 돈다.
 * ⚠️ MockPlatformLocation은 index 0에서 push하면 앞 항목을 자르지 않는다 — 시나리오는 늘 '/' 다음 칸에서 시작한다.
 */

@Component({ selector: 'app-bl-page', template: '' })
class BlPage {}

/** popstate를 한 홉 뒤에 내는 모의 플랫폼 — 실 브라우저 순서(이동 → 나중에 popstate) 재현 */
@Injectable()
class AsyncMockPlatformLocation extends MockPlatformLocation {
  constructor() {
    super({ startUrl: 'http://localhost/', appBaseHref: '' });
    const self = this as unknown as { emitEvents: (h: string, u: string) => void };
    const sync = self.emitEvents.bind(this);
    self.emitEvents = (h: string, u: string) => setTimeout(() => sync(h, u));
  }
}

const ROUTES = [
  { path: 'p', component: BlPage },
  { path: 'b', component: BlPage },
  { path: 'new', component: BlPage },
];

/** MockPlatformLocation 내부(d.ts상 private) — 히스토리 칸 관찰용 */
interface MockInternals {
  urlChanges: { pathname: string; search: string; state: unknown }[];
  urlChangeIndex: number;
}

interface FakeLayer {
  id: string;
  open: boolean;
  reasons: BackLayerCloseReason[];
}

const tick = () => new Promise<void>((r) => setTimeout(r));
const settle = async (n = 6) => {
  for (let i = 0; i < n; i++) {
    await tick();
    TestBed.tick();
  }
};

function setup(opts: { async?: boolean; strategy?: boolean; seed?: (pl: MockPlatformLocation) => void } = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideAnimationsAsync('noop'),
      providePrimeNG({}),
      provideRouter(ROUTES),
      { provide: MOCK_PLATFORM_LOCATION_CONFIG, useValue: { startUrl: 'http://localhost/', appBaseHref: '' } },
      opts.async
        ? { provide: PlatformLocation, useClass: AsyncMockPlatformLocation }
        : { provide: PlatformLocation, useClass: MockPlatformLocation },
      opts.strategy === false
        ? { provide: LocationStrategy, useClass: PathLocationStrategy }
        : { provide: LocationStrategy, useClass: LayerAwareLocationStrategy },
    ],
  });
  const platform = TestBed.inject(PlatformLocation) as MockPlatformLocation;
  opts.seed?.(platform);
  const gate = TestBed.inject(HistoryGate);
  gate.activationProbe = () => true; // 헤드리스에는 사용자 활성화가 없다
  const layers = TestBed.inject(BackLayerService);
  const router = TestBed.inject(Router);
  router.setUpLocationChangeListener();
  const events: RouterEvent[] = [];
  router.events.subscribe((e) => events.push(e));
  const mp = platform as unknown as MockInternals;
  const urls = () => mp.urlChanges.map((c) => c.pathname + c.search);
  const at = () => mp.urlChanges[mp.urlChangeIndex].pathname + mp.urlChanges[mp.urlChangeIndex].search;
  const openLayer = (claim = false): FakeLayer => {
    const l: FakeLayer = { id: '', open: true, reasons: [] };
    l.id = layers.open({
      claim,
      close: (r) => {
        l.open = false;
        l.reasons.push(r);
      },
    });
    return l;
  };
  /** 사용자가 X·ESC로 닫음 — 호출측이 스스로 닫고 dismiss를 알린다 */
  const dismiss = (l: FakeLayer) => {
    l.open = false;
    layers.dismiss(l.id);
  };
  /** 열린 층 종류(아래→위) — 서비스 내부 스택 관찰 */
  const kinds = () =>
    (layers as unknown as { stack: { kind: string; released: boolean }[] }).stack.filter((l) => !l.released).map((l) => l.kind);
  return { kinds, platform, mp, gate, layers, router, events, urls, at, openLayer, dismiss };
}

async function enterB(h: ReturnType<typeof setup>, b = '/b') {
  await h.router.navigateByUrl('/p');
  await h.router.navigateByUrl(b);
  await settle();
  h.events.length = 0;
}

describe('BackLayerService — 뒤로가기 = 맨 위 겹침 한 겹 닫기', () => {
  afterEach(() => TestBed.resetTestingModule());

  for (const variant of [{ async: false }, { async: true }]) {
    const tag = variant.async ? '[비동기 popstate]' : '[동기 popstate]';

    it(`${tag} 1 열기→뒤로 = 닫힘(라우터 무반응), 다시 뒤로 = 이전 화면`, async () => {
      const h = setup(variant);
      await enterB(h);
      const l = h.openLayer();
      expect(h.kinds()).toEqual(['pushed']);
      expect(h.urls().slice(-2)).toEqual(['/b', '/b']);
      h.platform.back();
      await settle();
      expect(l.open).toBeFalse();
      expect(l.reasons).toEqual(['back']);
      expect(h.router.url).toBe('/b');
      expect(h.events.length).toBe(0); // 13: 같은 URL pop은 라우터에 닿지 않는다
      h.platform.back();
      await settle();
      expect(h.router.url).toBe('/p');
    });

    it(`${tag} 2 X로 닫은 뒤 뒤로 = 재개방 없이 이전 화면 (마커 칸 되감기)`, async () => {
      const h = setup(variant);
      await enterB(h);
      const l = h.openLayer();
      h.dismiss(l);
      await settle();
      expect(h.at()).toBe('/b');
      expect(h.mp.urlChangeIndex).toBe(2); // [/, /p, /b, (/b 마커 — 앞으로 칸)]
      expect(h.events.length).toBe(0);
      h.platform.back();
      await settle();
      expect(h.router.url).toBe('/p');
      expect(h.kinds().length).toBe(0);
    });

    it(`${tag} 4 확인창 수락 + 동기 navigate = NEW 도착, 뒤로 = B (마커 칸 재활용)`, async () => {
      const h = setup(variant);
      await enterB(h);
      const confirm = TestBed.inject(ConfirmService);
      const opts = { message: 'm', accept: () => void h.router.navigateByUrl('/new') };
      confirm.open(opts);
      expect(h.kinds()).toEqual(['pushed']);
      // DialogConfirm.accept() 순서 = 닫기 먼저, 콜백 나중
      confirm.close(opts);
      opts.accept();
      await settle(10);
      expect(h.router.url).toBe('/new');
      expect(h.urls().slice(1, h.mp.urlChangeIndex + 1)).toEqual(['/p', '/b', '/new']);
      h.platform.back();
      await settle();
      expect(h.router.url).toBe('/b');
      h.platform.back();
      await settle();
      expect(h.router.url).toBe('/p');
    });

    it(`${tag} 11 같은 틱에 확인창→서랍 닫힘 = historyGo(-2) 1회`, async () => {
      const h = setup(variant);
      await enterB(h);
      const drawer = h.openLayer();
      const confirm = h.openLayer();
      const go = spyOn(h.platform, 'historyGo').and.callThrough();
      h.dismiss(confirm);
      h.dismiss(drawer);
      await settle();
      expect(go.calls.allArgs()).toEqual([[-2]]);
      expect(h.mp.urlChangeIndex).toBe(2);
      expect(h.events.length).toBe(0);
    });

    it(`${tag} C8 칸 없는(none) 층 위 뒤로 = none만 닫힘·아래 pushed 유지 (bounce — 두 pop 모두 삼킴)`, async () => {
      const h = setup(variant);
      await enterB(h);
      const drawer = h.openLayer();
      h.gate.activationProbe = () => false;
      const confirm = h.openLayer();
      expect(h.kinds()).toEqual(['pushed', 'none']);
      h.platform.back();
      await settle();
      expect(confirm.reasons).toEqual(['back']);
      expect(drawer.open).toBeTrue();
      expect(h.mp.urlChangeIndex).toBe(3); // 서랍 마커 칸으로 복귀
      expect(h.events.length).toBe(0);
      h.platform.back();
      await settle();
      expect(drawer.reasons).toEqual(['back']);
    });

    it(`${tag} C8 트래버설 중 라우터 push는 큐 — 되감기 ack 뒤에 실행`, async () => {
      const h = setup(variant);
      await enterB(h);
      const l = h.openLayer();
      h.dismiss(l);
      await tick(); // settle 예약 실행 → 트래버설 시작
      void h.router.navigateByUrl('/b?x=1');
      await settle(10);
      expect(h.router.url).toBe('/b?x=1');
      expect(h.urls().slice(1, h.mp.urlChangeIndex + 1)).toEqual(['/p', '/b', '/b?x=1']);
      h.platform.back();
      await settle();
      expect(h.router.url).toBe('/b');
    });
  }

  it('3 URL 서랍 위 확인창: 뒤로 1 = 확인창만, 뒤로 2 = 서랍', async () => {
    const h = setup();
    await enterB(h);
    const ov: UrlOverlay = TestBed.runInInjectionContext(() => createUrlOverlay());
    ov.open('demo');
    await settle();
    const drawer = h.openLayer(true);
    expect(h.kinds()).toEqual(['url']);
    const confirm = TestBed.inject(ConfirmService);
    let rejected = 0;
    confirm.open({ message: 'm', accept: () => undefined, reject: () => rejected++ });
    expect(h.kinds()).toEqual(['url', 'pushed']);
    h.platform.back();
    await settle();
    expect(confirm.options()).toBeNull();
    expect(rejected).toBe(1);
    expect(ov.param()).toBe('demo');
    h.platform.back();
    await settle();
    expect(ov.param()).toBeNull();
    expect(h.router.url).toBe('/b');
    // url 층은 서비스가 닫지 않는다(URL 규약 소유 — 래퍼는 visible false로 닫힌다). 스택에서만 빠진다
    expect(drawer.reasons).toEqual([]);
    expect(h.kinds()).toEqual([]);
  });

  it('3-d URL 서랍 위의 칸 없는(none) 층 — 서랍을 코드로 닫으면 위층부터 닫힌다(역순 금지, 교차 검증 2026-10-22)', async () => {
    const h = setup();
    await enterB(h);
    const ov: UrlOverlay = TestBed.runInInjectionContext(() => createUrlOverlay());
    ov.open('demo');
    await settle();
    h.openLayer(true);
    h.gate.activationProbe = () => false;
    const late = h.openLayer();
    expect(h.kinds()).toEqual(['url', 'none']);
    ov.close();
    expect(late.reasons).toEqual(['route']);
    await settle();
    expect(ov.param()).toBeNull();
    expect(h.router.url).toBe('/b');
    expect(h.kinds()).toEqual([]);
  });

  it('3-c 오버레이→오버레이 push에서 새 호스트가 옛 층 정리보다 먼저 열려도 claim한다(마커 없음)', async () => {
    const h = setup();
    await enterB(h);
    const ov: UrlOverlay = TestBed.runInInjectionContext(() => createUrlOverlay());
    ov.open('a');
    await settle();
    const a = h.openLayer(true);
    ov.open('b');
    await settle();
    const len = h.mp.urlChanges.length;
    h.openLayer(true);
    expect(h.mp.urlChanges.length).toBe(len);
    h.dismiss(a);
    expect(h.kinds()).toEqual(['url']);
  });

  it('3-b URL 서랍을 코드로 닫을 때 위의 마커 칸부터 되감는다(unwindAbove) — 서랍 칸까지 모두 사라진다', async () => {
    const h = setup();
    await enterB(h);
    const ov: UrlOverlay = TestBed.runInInjectionContext(() => createUrlOverlay());
    ov.open('demo');
    await settle();
    h.openLayer(true);
    const sub = h.openLayer();
    ov.close();
    await settle(10);
    expect(sub.reasons).toEqual(['route']);
    expect(ov.param()).toBeNull();
    expect(h.at()).toBe('/b');
    expect(h.mp.urlChangeIndex).toBe(2);
    h.platform.back();
    await settle();
    expect(h.router.url).toBe('/p');
  });

  it('5 시트 열림 중 경로 이동(routerLink) = [B, NEW] — 마커 칸 재활용', async () => {
    const h = setup();
    await enterB(h);
    const sheet = h.openLayer();
    await h.router.navigateByUrl('/new');
    await settle();
    expect(sheet.reasons).toEqual(['route']);
    expect(h.urls().slice(1, h.mp.urlChangeIndex + 1)).toEqual(['/p', '/b', '/new']);
    h.platform.back();
    await settle();
    expect(h.router.url).toBe('/b');
  });

  it('5-b 경로 이동이 취소되면 닫힌 층의 마커 칸을 되감는다', async () => {
    const h = setup();
    await enterB(h);
    const sheet = h.openLayer();
    // 가드 없이 취소를 재현 — 이동 시작 직후 다른 같은 URL 이동으로 대체는 번거로우니 NavigationStart 뒤 즉시 취소 대신
    // 존재하지 않는 경로로 이동(오류) → NavigationError → settle 되감기
    await h.router.navigateByUrl('/nope').catch(() => undefined);
    await settle();
    expect(sheet.reasons).toEqual(['route']);
    expect(h.router.url).toBe('/b');
    expect(h.mp.urlChangeIndex).toBe(2);
  });

  it('6 마커 위 replaceUrl 미러 후 뒤로 = 새 쿼리 유지(체인 URL 보정)', async () => {
    const h = setup();
    await enterB(h, '/b?q=1');
    const l = h.openLayer();
    await h.router.navigateByUrl('/b?q=2', { replaceUrl: true });
    await settle();
    expect(l.open).toBeTrue();
    h.events.length = 0;
    h.platform.back();
    await settle();
    expect(l.reasons).toEqual(['back']);
    expect(h.router.url).toBe('/b?q=2');
    expect(h.at()).toBe('/b?q=2');
    expect(h.events.length).toBe(0);
  });

  it('7 라우터 이동 중(가드 확인창) 열림 = 칸을 쌓지 않는다(none)', async () => {
    const h = setup();
    await enterB(h);
    const before = h.mp.urlChanges.length;
    void h.router.navigateByUrl('/new');
    h.openLayer();
    expect(h.kinds()).toEqual(['none']);
    expect(h.mp.urlChanges.length).toBe(before);
    await settle();
  });

  it('8 사용자 활성화 없는 열림 = none (C2)', async () => {
    const h = setup();
    await enterB(h);
    h.gate.activationProbe = () => false;
    const l = h.openLayer();
    expect(h.kinds()).toEqual(['none']);
    h.dismiss(l);
    expect(h.kinds()).toEqual([]);
  });

  it('C1 단독 none 층 위 뒤로 = 삼키고 한 칸 앞으로 복귀 후 none만 닫힘(화면 유지)', async () => {
    const h = setup();
    await enterB(h);
    h.gate.activationProbe = () => false;
    const l = h.openLayer();
    expect(h.kinds()).toEqual(['none']);
    h.platform.back();
    await settle();
    expect(l.reasons).toEqual(['back']);
    expect(h.router.url).toBe('/b');
    expect(h.at()).toBe('/b');
    expect(h.mp.urlChangeIndex).toBe(2);
    expect(h.events.length).toBe(0);
  });

  it('9 새로고침 뒤 고아 마커 칸 = 헛 뒤로 없이 이전 화면', async () => {
    const h = setup({
      seed: (pl) => {
        pl.replaceState({ [HISTORY_IDX_KEY]: 0 }, '', '/');
        pl.pushState({ [HISTORY_IDX_KEY]: 1, navigationId: 1 }, '', '/p');
        pl.pushState({ [HISTORY_IDX_KEY]: 2, navigationId: 2 }, '', '/b');
        pl.pushState({ [HISTORY_IDX_KEY]: 3, navigationId: 2, [LAYER_MARK_KEY]: 'bl-old' }, '', '/b');
      },
    });
    expect(h.gate.cur.idx).toBe(3);
    await h.router.navigateByUrl('/b');
    await settle();
    h.platform.back();
    await settle(10);
    expect(h.router.url).toBe('/p');
  });

  it('10 연타 뒤로 2회 = 두 층 모두', async () => {
    const h = setup();
    await enterB(h);
    const a = h.openLayer();
    const b = h.openLayer();
    h.platform.back();
    h.platform.back();
    await settle();
    expect(b.reasons).toEqual(['back']);
    expect(a.reasons).toEqual(['back']);
    expect(h.router.url).toBe('/b');
    expect(h.events.length).toBe(0);
  });

  it('12 딥링크 ?overlay= 진입: 래퍼는 그 칸을 claim(추가 push 없음), 닫기 = replace(앱 유지)', async () => {
    const h = setup();
    await h.router.navigateByUrl('/b?overlay=demo');
    await settle();
    const ov: UrlOverlay = TestBed.runInInjectionContext(() => createUrlOverlay());
    const len = h.mp.urlChanges.length;
    h.openLayer(true);
    expect(h.kinds()).toEqual(['url']);
    expect(h.mp.urlChanges.length).toBe(len);
    ov.close();
    await settle();
    expect(h.router.url).toBe('/b');
    expect(h.mp.urlChanges.length).toBe(len);
  });

  it('13 대조: strategy 없이 같은 URL 칸 뒤로 = 라우터가 NavigationSkipped를 낸다', async () => {
    const h = setup({ strategy: false });
    await enterB(h);
    h.platform.pushState({ navigationId: 99 }, '', '/b');
    h.platform.back();
    await settle();
    expect(h.events.some((e) => e instanceof NavigationSkipped)).toBeTrue();
    expect((h.layers as unknown as { router: unknown }).router).toBeNull(); // 비무장 = 완전 비활성
    h.openLayer();
    expect(h.kinds()).toEqual([]);
  });

  it('C8 popstate 경로 이동(앞으로 다른 화면) = 남은 확인창·시트 close(route)', async () => {
    const h = setup();
    await enterB(h);
    h.platform.back(); // /p
    await settle();
    h.gate.activationProbe = () => false;
    const sheet = h.openLayer(); // none
    h.platform.forward(); // /b (경로 바뀜)
    await settle();
    expect(h.router.url).toBe('/b');
    expect(sheet.reasons).toEqual(['route']);
  });

  it('C8 bfcache 복귀 = 현재 칸 재수립, 칸 없는 pushed 층 정리', async () => {
    const h = setup();
    await enterB(h);
    const l = h.openLayer();
    // 브라우저가 이벤트 없이 앞 칸 상태로 복원된 상황
    h.mp.urlChangeIndex = 2;
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    expect(h.gate.cur.idx).toBe(2);
    expect(l.reasons).toEqual(['bfcache-heal']);
  });

  it('C6 라우터 state 키 보존 — 마커 칸·체인 보정 뒤에도 navigationId가 남는다', async () => {
    const h = setup();
    await enterB(h);
    const navId = (h.platform.getState() as Record<string, unknown>)['navigationId'];
    expect(navId).toBeDefined();
    const l = h.openLayer();
    const marker = h.platform.getState() as Record<string, unknown>;
    expect(marker['navigationId']).toBe(navId);
    expect(marker[LAYER_MARK_KEY]).toBe(l.id);
    expect(marker[HISTORY_IDX_KEY]).toBe(3);
    h.dismiss(l);
    await settle();
    const base = h.platform.getState() as Record<string, unknown>;
    expect(base['navigationId']).toBe(navId);
    expect(base[HISTORY_IDX_KEY]).toBe(2);
  });
});

@Component({
  imports: [AppSheet],
  template: `<app-sheet [visible]="open()" (visibleChange)="open.set($event)"><p>body</p></app-sheet>`,
})
class SheetHost {
  readonly open = signal(false);
}

describe('app-sheet 래퍼 — 뒤로가기 층 자동 등록', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('[더보기] 시트 열고 뒤로 = 시트만 닫힘(페이지 그대로), 한 번 더 = 이전 화면', async () => {
    const h = setup();
    await enterB(h);
    const fixture = TestBed.createComponent(SheetHost);
    fixture.componentInstance.open.set(true);
    await settle();
    expect(h.kinds()).toEqual(['pushed']);
    h.platform.back();
    await settle();
    expect(fixture.componentInstance.open()).toBeFalse();
    expect(h.router.url).toBe('/b');
    h.platform.back();
    await settle();
    expect(h.router.url).toBe('/p');
    fixture.destroy();
  });

  it('X로 닫으면(visible false) 칸을 되감고, 파괴되면 열린 층을 정리한다', async () => {
    const h = setup();
    await enterB(h);
    const fixture = TestBed.createComponent(SheetHost);
    fixture.componentInstance.open.set(true);
    await settle();
    fixture.componentInstance.open.set(false);
    await settle();
    expect(h.kinds()).toEqual([]);
    expect(h.mp.urlChangeIndex).toBe(2);
    fixture.componentInstance.open.set(true);
    await settle();
    fixture.destroy();
    await settle();
    expect(h.kinds()).toEqual([]);
    expect(h.mp.urlChangeIndex).toBe(2);
  });
});

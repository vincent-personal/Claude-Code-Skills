import {Subject} from 'rxjs';
import {NavigationEnd} from '@angular/router';
import {ReaderExitService, decideBack, readerBackTarget, tabOfUrl, READER_BACK_PRIORITY} from './reader-exit.service';

describe('성경 탭에서 들어왔던 탭으로 — 규칙', () => {
  it('탭 주소만 탭으로 읽는다', () => {
    expect(tabOfUrl('/main/tabs/bible')).toEqual({shell: 'main', tab: 'bible'});
    expect(tabOfUrl('/guest/tabs/more?x=1')).toEqual({shell: 'guest', tab: 'more'});
    expect(tabOfUrl('/main/reading-progress')).toBeUndefined();
    expect(tabOfUrl('/guest/tabs/cell')).toBeUndefined();   // 손님 셸에 없는 탭
  });

  it('출발 탭이 없거나 성경이면 홈', () => {
    expect(readerBackTarget('main', undefined)).toBe('home');
    expect(readerBackTarget('main', 'bible')).toBe('home');
    expect(readerBackTarget('main', 'notes')).toBe('notes');
    expect(readerBackTarget('guest', 'notes')).toBe('home');
  });
});

describe('ReaderExitService', () => {
  function make(url: string, canGoBack = false) {
    const events = new Subject<any>();
    const router: any = {url, events, navigateByUrl: jest.fn(() => Promise.resolve(true))};
    let handler: ((next: () => void) => void) | undefined;
    let priority = -1;
    const platform: any = {backButton: {subscribeWithPriority: (p: number, h: any) => { priority = p; handler = h; }}};
    const svc = new ReaderExitService(router, platform, {canGoBack: () => canGoBack} as any);
    svc.start();
    const go = (u: string) => { router.url = u; events.next(new NavigationEnd(1, u, u)); };
    return {svc, router, go, back: (next = jest.fn()) => { handler!(next); return next; }, priority: () => priority};
  }

  it('홈 → 성경 → 뒤로 = 홈, 노트 → 성경 → 뒤로 = 노트', () => {
    const t = make('/main/tabs/notes');
    t.go('/main/tabs/bible');
    const next = t.back();
    expect(next).not.toHaveBeenCalled();
    expect(t.router.navigateByUrl).toHaveBeenCalledWith('/main/tabs/notes');
  });

  it('전면 화면을 거쳐 성경으로 가도 그 밑의 탭으로 돌아간다', () => {
    const t = make('/main/tabs/cell');
    t.go('/main/reading-progress');
    t.go('/main/tabs/bible');
    t.back();
    expect(t.router.navigateByUrl).toHaveBeenCalledWith('/main/tabs/cell');
  });

  it('콜드 스타트로 곧장 성경이면 홈', () => {
    const t = make('/guest/tabs/bible');
    t.back();
    expect(t.router.navigateByUrl).toHaveBeenCalledWith('/guest/tabs/home');
  });

  it('전면 화면이 덮여 있으면 다음 처리자(NavController)에게 넘긴다', () => {
    const a = make('/main/tabs/home', true);
    expect(a.back()).toHaveBeenCalled();
    const b = make('/main/tabs/bible', true);
    expect(b.back()).toHaveBeenCalled();
    expect(b.router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('우선순위는 NavController(0)보다 위, 메뉴(99)·오버레이(100)보다 아래', () => {
    const t = make('/main/tabs/home');
    expect(t.priority()).toBe(READER_BACK_PRIORITY);
    expect(READER_BACK_PRIORITY).toBeGreaterThan(0);
    expect(READER_BACK_PRIORITY).toBeLessThan(99);
  });

  it('셸 밖(로그인 화면)을 지나면 출발 탭을 잊는다', () => {
    const t = make('/main/tabs/notes');
    t.go('/auth/login');
    t.go('/main/tabs/bible');
    t.back();
    expect(t.router.navigateByUrl).toHaveBeenCalledWith('/main/tabs/home');
  });

  it('뒤로 판정 — 전면 화면 > 성경 > 다른 탭 > 홈(안내 → 나감)', () => {
    const b = {canGoBack: false, now: 10_000, warnedAt: 0, lastBackAt: 0, moving: false};
    expect(decideBack({...b, url: '/main/tabs/notes', canGoBack: true})).toBe('pass');
    expect(decideBack({...b, url: '/main/tabs/bible'})).toBe('reader');
    expect(decideBack({...b, url: '/main/tabs/notes'})).toBe('home');
    expect(decideBack({...b, url: '/guest/tabs/more'})).toBe('home');
    expect(decideBack({...b, url: '/main/tabs/home'})).toBe('warn');
    expect(decideBack({...b, url: '/main/tabs/home', warnedAt: 9_000})).toBe('exit');
    expect(decideBack({...b, url: '/main/tabs/home', warnedAt: 7_000})).toBe('warn');   // 2초가 지났다
    expect(decideBack({...b, url: '/auth/login'})).toBe('warn');
  });

  it('연타로 홈에 닿으면 손이 멈출 때까지 흘려보낸다(실수로 나가지 않게)', () => {
    const b = {canGoBack: false, warnedAt: 0, url: '/main/tabs/home'};
    // 노트에서 홈으로 막 옮긴 직후의 누름
    expect(decideBack({...b, now: 1_300, lastBackAt: 1_000, moving: true})).toBe('settle');
    // 손을 멈췄다가 누르면 그때 안내
    expect(decideBack({...b, now: 2_000, lastBackAt: 1_300, moving: true})).toBe('warn');
    // 홈에서 시작해 누른 것은 곧바로 안내
    expect(decideBack({...b, now: 2_000, lastBackAt: 1_900, moving: false})).toBe('warn');
  });

  it('연타 시나리오 — 노트 탭에서 300ms 간격으로 다섯 번 눌러도 앱은 나가지 않는다', () => {
    let warnedAt = 0, lastBackAt = 0, moving = false, url = '/main/tabs/notes';
    const acts: string[] = [];
    for (let i = 0; i < 5; i++) {
      const now = 1_000 + i * 300;
      const a = decideBack({url, canGoBack: false, now, warnedAt, lastBackAt, moving});
      acts.push(a);
      lastBackAt = now; moving = a !== 'warn' && a !== 'exit';
      if (a === 'home') url = '/main/tabs/home';
      if (a === 'warn') warnedAt = now;
    }
    expect(acts).toEqual(['home', 'settle', 'settle', 'settle', 'settle']);
  });

  it('모임 집중 화면 — 안의 칸이면 모임 홈 칸으로, 모임 홈이면 들어왔던 탭으로, 집중이 아니면 홈 탭으로', () => {
    const b = {canGoBack: false, now: 10_000, warnedAt: 0, lastBackAt: 0, moving: false, url: '/main/tabs/cell'};
    expect(decideBack({...b, groupFocus: true, groupInner: true})).toBe('inner');
    expect(decideBack({...b, groupFocus: true, groupInner: false})).toBe('reader');
    expect(decideBack({...b, groupFocus: false})).toBe('home');
    expect(decideBack({...b, groupFocus: true, groupInner: true, canGoBack: true})).toBe('pass');
  });

  it('모임 집중 화면에서 나가면 들어왔던 탭으로 (성경을 거쳐 왔으면 성경)', () => {
    const events = new Subject<any>();
    const router: any = {url: '/main/tabs/notes', events, navigateByUrl: jest.fn(() => Promise.resolve(true))};
    const platform: any = {backButton: {subscribeWithPriority: () => undefined}};
    const svc = new ReaderExitService(router, platform, {canGoBack: () => false} as any, undefined, undefined, {available: true} as any);
    svc.start();
    const go = (u: string) => { router.url = u; events.next(new NavigationEnd(1, u, u)); };
    go('/main/tabs/bible'); go('/main/tabs/cell');
    expect(svc.exit()).toBe(true);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/main/tabs/bible');
    expect(readerBackTarget('main', 'cell', 'cell')).toBe('home');
  });

  it('안내 뒤 화면이 바뀌었다 돌아오면 다시 안내부터 한다', () => {
    const t = make('/main/tabs/home');
    (t.svc as any).warnedAt = Date.now();      // 방금 안내했다
    t.go('/main/tabs/notes'); t.go('/main/tabs/home');
    expect((t.svc as any).warnedAt).toBe(0);   // 화면이 바뀌었으니 다음 누름은 다시 안내
  });
});

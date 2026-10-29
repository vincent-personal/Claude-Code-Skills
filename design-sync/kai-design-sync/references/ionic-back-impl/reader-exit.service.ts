import {Injectable, NgZone} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {Platform, ToastController} from '@ionic/angular';
import {TranslateService} from '@ngx-translate/core';
import {App} from '@capacitor/app';
import {filter} from 'rxjs';
import {EDGE_SWIPE_PX} from './edge-swipe.service';
import {PageNavService} from './page-nav.service';
import {GroupFocusService} from './group-focus.service';

/**
 * 성경 탭에서 **들어왔던 탭으로** 빠져나간다 (전하 분부 2026-10-15
 * "홈탭에서 성경 탭으로 들어가면, 밀어서 뒤로가기·안드로이드 뒤로가기로 들어왔던 탭으로").
 *
 * ★ 성경 탭은 앱 탭바를 감추므로(1b '성경 집중') 다른 탭으로 가는 길이 상단 홈 버튼뿐이었다.
 * 🔴 Ionic 탭은 스택이 아니라서 `NavController.pop()` 도, 라우터 아웃렛의 밀어서 뒤로가기도
 *    탭 루트에서는 **절대 돌지 않는다** — 둘 다 여기서 따로 만든다.
 *
 * 출발 탭: 라우터의 `/main|guest/tabs/<탭>` 주소를 보고 **마지막으로 본 탭**을 셸마다 적어 둔다.
 *   성경 탭에 들어오는 순간 그 값이 출발지다. 전면 화면(읽기 진도 등)을 거쳐 왔어도 그 밑의 탭이 남는다.
 *   모르면(콜드 스타트·딥링크로 곧장 성경) 홈으로 간다 — 리더의 홈 버튼과 같은 출구다.
 */
export type ReaderShell = 'main' | 'guest';

const SHELL_TABS: Record<ReaderShell, readonly string[]> = {
  main: ['home', 'bible', 'cell', 'notes', 'video', 'settings'],
  guest: ['home', 'bible', 'more'],
};

/** 주소에서 (셸, 탭) — 탭 화면이 아니면 undefined */
export function tabOfUrl(url: string): {shell: ReaderShell; tab: string} | undefined {
  const m = /^\/(main|guest)\/tabs\/([^/?#]+)/.exec(url || '');
  if (!m) return undefined;
  const shell = m[1] as ReaderShell;
  return SHELL_TABS[shell].includes(m[2]) ? {shell, tab: m[2]} : undefined;
}

/**
 * 집중 탭(성경, 그리고 모임 '집중' 화면 — 2026-10-19)에서 나갈 곳 —
 * 출발 탭이 자기 자신이 아닌 그 셸의 탭이면 그곳, 아니면 홈.
 */
export function readerBackTarget(shell: ReaderShell, origin: string | undefined, from = 'bible'): string {
  return origin && origin !== from && SHELL_TABS[shell].includes(origin) ? origin : 'home';
}

/** 탭 → 그 탭 화면의 요소 이름 (탭 라우트의 컴포넌트 selector 와 같아야 한다) */
const TAB_TAGS: Record<ReaderShell, Record<string, string>> = {
  main: {home: 'app-home', cell: 'app-group', notes: 'app-notes', video: 'app-videos', settings: 'app-more'},
  guest: {home: 'app-guest-home', more: 'app-guest-more'},
};

/**
 * 안드로이드 뒤로 버튼 — 무엇을 할 것인가 (순수 판정, spec 고정).
 *
 * 전하 분부 2026-10-15: "홈 화면에서 뒤로 가기로 앱을 나가는 경우가 많다. 처음에는 한 번 더 누르면 나간다고 알려 줘."
 * 규칙(안드로이드 Material 하단 탭 + 한국 앱 관례):
 *  ① 전면 화면이 쌓여 있으면 그것을 닫는다(Ionic NavController 에 넘긴다)
 *  ② 성경 탭이면 들어왔던 탭으로
 *  ③ 홈이 아닌 탭이면 홈 탭으로 — 시작 탭으로 먼저 돌아오는 것이 안드로이드 하단 탭의 표준이다(유튜브·인스타그램)
 *  ④ 홈(또는 더 돌아갈 곳이 없는 화면)이면 — 첫 번째는 안내, 2초 안에 한 번 더 누르면 나간다
 */
export type BackAction = 'pass' | 'reader' | 'inner' | 'home' | 'settle' | 'warn' | 'exit';
export const EXIT_WINDOW_MS = 2000;
/**
 * 연타로 홈에 닿은 뒤 남은 누름을 흘려보내는 간격.
 * 🔴 안드로이드 사용자는 홈으로 가려고 뒤로를 **연달아** 누른다(전하 관찰 2026-10-15).
 *    홈에 닿자마자 남은 누름이 '안내 → 나감'으로 이어지면 원치 않게 앱이 닫힌다.
 *    그래서 뒤로로 화면이 바뀐 직후의 누름은, 손이 이만큼 멈출 때까지 **홈에 멈춘 채 흘려보낸다.**
 */
export const SETTLE_MS = 600;

export function decideBack(o: {url: string; canGoBack: boolean; now: number; warnedAt: number;
  /** 직전 뒤로 누름 시각 */ lastBackAt: number;
  /** 직전 누름이 화면을 바꿨거나 흘려보냈는가(= 아직 연타 중) */ moving: boolean;
  /** 모임 탭이 '집중' 화면인가(앱 탭바가 없다) */ groupFocus?: boolean;
  /** 모임 집중 화면 안에서 '홈' 칸이 아닌 칸에 있는가 — 그러면 모임 홈 칸으로 먼저 */ groupInner?: boolean}): BackAction {
  if (o.canGoBack) return 'pass';
  const at = tabOfUrl(o.url);
  if (at?.tab === 'bible') return 'reader';
  // ★ 모임 집중 화면은 성경과 같은 '집중 탭'이다 — 안의 칸이면 모임 홈 칸으로, 모임 홈이면 들어왔던 탭으로 (2026-10-19)
  if (at?.tab === 'cell' && o.groupFocus) return o.groupInner ? 'inner' : 'reader';
  if (at && at.tab !== 'home') return 'home';
  if (o.moving && o.now - o.lastBackAt < SETTLE_MS) return 'settle';
  return o.now - o.warnedAt < EXIT_WINDOW_MS ? 'exit' : 'warn';
}

/** 안드로이드 뒤로 버튼 우선순위 — NavController(0)보다 위, 메뉴(99)·오버레이(100)보다 아래 */
export const READER_BACK_PRIORITY = 10;

@Injectable({providedIn: 'root'})
export class ReaderExitService {
  private lastTab: Partial<Record<ReaderShell, string>> = {};
  /** 집중 탭마다의 출발 탭 — 키 `${셸}/${탭}` (성경·모임) */
  private origin: Partial<Record<string, string>> = {};
  private started = false;

  private warnedAt = 0;
  private lastUrl = '';
  private lastBackAt = 0;
  private moving = false;
  private warnToast?: HTMLIonToastElement;

  constructor(private router: Router,
              private platform: Platform,
              private pageNav: PageNavService,
              private toastCtrl?: ToastController,
              private translate?: TranslateService,
              private groupFocus?: GroupFocusService) {
  }

  /** 🔴 생산 호출 트리거 — `AppComponent.ngOnInit` 한 곳. 중복 호출에 안전하다. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.noteUrl(this.router.url);
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(e => this.noteUrl(e.urlAfterRedirects));
    // 시트·컨펌(100)·메뉴(99)가 떠 있으면 그쪽이 먼저 받고 우리에게 넘기지 않는다
    this.platform.backButton.subscribeWithPriority(READER_BACK_PRIORITY, next => {
      const now = Date.now();
      const action = decideBack({url: this.router.url, canGoBack: this.pageNav.canGoBack(),
        now, warnedAt: this.warnedAt, lastBackAt: this.lastBackAt, moving: this.moving,
        groupFocus: this.groupFocus?.available === true, groupInner: this.groupFocus?.inner?.notHome() === true});
      this.lastBackAt = now;
      // 화면을 바꾸거나 흘려보낸 누름은 '아직 연타 중' — 안내·나감은 연타를 끊는다
      this.moving = action !== 'warn' && action !== 'exit';
      switch (action) {
        case 'pass': return next();
        case 'reader': return void (this.exit() || next());
        case 'inner': return void this.groupFocus?.inner?.goHome();
        case 'home': {
          const at = tabOfUrl(this.router.url)!;
          return void this.router.navigateByUrl(`/${at.shell}/tabs/home`);
        }
        case 'settle': return;   // 홈에 멈춘다 — 손이 멈춘 뒤의 누름부터 안내한다
        case 'warn': return void this.warnExit();
        case 'exit': return void this.leaveApp();
      }
    });
  }

  /** 첫 번째 뒤로 — "한 번 더 누르면 나가요" (2초) */
  private async warnExit(): Promise<void> {
    this.warnedAt = Date.now();
    try {
      await this.warnToast?.dismiss();
      const t = await this.toastCtrl?.create({
        message: this.translate?.instant('common.back_again_exit') ?? '',
        duration: EXIT_WINDOW_MS, position: 'bottom', cssClass: 'ds-toast-exit',
      });
      this.warnToast = t;
      await t?.present();
    } catch { /* 안내가 실패해도 다음 누름은 나간다 */ }
  }

  /**
   * 두 번째 뒤로 — 앱을 **죽이지 않고 뒤로 보낸다**(moveTaskToBack).
   * ★ 안드로이드 12+ 의 루트 화면 뒤로 기본 동작과 같다 — 다시 열면 곧바로, 읽던 자리 그대로 뜬다.
   *   exitApp 은 프로세스를 끝내 다음 실행이 콜드 스타트가 된다.
   */
  private async leaveApp(): Promise<void> {
    this.warnedAt = 0;
    try { await this.warnToast?.dismiss(); } catch { /* 이미 닫혔다 */ }
    this.warnToast = undefined;
    try { await App.minimizeApp(); } catch { /* 안드로이드가 아니면 아무것도 하지 않는다 */ }
  }

  /** 지금 성경 탭에 있고, 그 위에 덮인 전면 화면이 없는가 */
  inReader(): ReaderShell | undefined {
    const at = this.inFocusTab();
    return at?.tab === 'bible' ? at.shell : undefined;
  }

  /** 지금 집중 탭(성경 또는 모임 집중 화면)에 있고, 그 위에 덮인 전면 화면이 없는가 */
  inFocusTab(): {shell: ReaderShell; tab: string} | undefined {
    const at = tabOfUrl(this.router.url);
    if (!at) return undefined;
    const focus = at.tab === 'bible' || (at.tab === 'cell' && this.groupFocus?.available === true);
    if (!focus) return undefined;
    if (this.pageNav.canGoBack()) return undefined;   // 전면 화면이 덮여 있으면 그쪽이 뒤로가기의 주인이다
    return at;
  }

  /**
   * 밀기 동안 아래에 깔 탭 화면 — 리더와 같은 부모에 Ionic 이 감춰 둔 그 탭의 페이지.
   * 한 번도 연 적 없는 탭(콜드 스타트로 곧장 성경)이면 없다 → 리더만 밀린다.
   */
  underlayFor(page: HTMLElement): HTMLElement | undefined {
    const at = this.inFocusTab();
    if (!at) return undefined;
    const tag = TAB_TAGS[at.shell][readerBackTarget(at.shell, this.origin[`${at.shell}/${at.tab}`], at.tab)];
    const parent = page.parentElement;
    if (!tag || !parent) return undefined;
    return Array.from(parent.children).find(e => e.tagName.toLowerCase() === tag) as HTMLElement | undefined;
  }

  /** 들어왔던 탭으로 나간다 — 나갔으면 true */
  exit(): boolean {
    const at = this.inFocusTab();
    if (!at) return false;
    const target = readerBackTarget(at.shell, this.origin[`${at.shell}/${at.tab}`], at.tab);
    void this.router.navigateByUrl(`/${at.shell}/tabs/${target}`);
    return true;
  }

  private noteUrl(url: string): void {
    // 🔴 화면이 바뀌면 '한 번 더' 안내를 무효로 한다 — 안내 뒤 다른 탭에 갔다 2초 안에 돌아와 누르면 곧바로 닫혔다(교차 검증 지적)
    if (url !== this.lastUrl) { this.lastUrl = url; this.warnedAt = 0; }
    // 🔴 셸 밖(로그인·온보딩 등)으로 나가면 기억을 비운다 — 로그아웃 뒤 다른 사람이 앞사람의 출발 탭을 물려받지 않게(교차 검증 지적)
    if (!/^\/(main|guest)(\/|$)/.test(url || '')) { this.lastTab = {}; this.origin = {}; return; }
    const at = tabOfUrl(url);
    if (!at) return;
    // 집중 탭(성경·모임)에 들어오는 순간 직전 탭이 출발지다
    if (at.tab === 'bible' || at.tab === 'cell') {
      const prev = this.lastTab[at.shell];
      if (prev && prev !== at.tab) this.origin[`${at.shell}/${at.tab}`] = prev;
    }
    this.lastTab[at.shell] = at.tab;
  }
}

/**
 * 리더 왼쪽 모서리에서 오른쪽으로 밀면 들어왔던 탭으로 나간다 — iOS 처럼 리더가 손가락을 따라 밀리고,
 * **들어왔던 탭이 아래에서 살짝 뒤처져 따라 나온다**(전하 분부 2026-10-15 "아래 탭이 보이게").
 *
 * 🔴 zone 밖·`{passive:false}` 로 직접 붙인다(리더의 칸 밀기와 같은 규칙).
 * 🔴 왼쪽 EDGE_SWIPE_PX 에서 시작한 터치만 — 칸 밀기는 그 띠를 비워 두므로 다투지 않는다.
 * 🔴 축이 가로로 확정된 뒤에만 preventDefault(세로 스크롤을 뺏는다). 세로면 그 제스처를 놓는다.
 * ★ 아래 탭은 Ionic 이 `ion-page-hidden`(display:none)으로 감춰 둔 **같은 부모의 형제**다.
 *   가로가 확정되는 순간 그 클래스만 잠시 걷어 리더 밑에 깔고, 취소하면 되돌린다.
 *   나가기로 하면 Ionic 의 탭 전환이 그 페이지를 정식으로 보이게 하므로 우리는 스타일만 지운다.
 * ⚠️ 그 탭을 한 번도 연 적 없으면(콜드 스타트로 곧장 성경) 깔 것이 없어 리더만 밀린다.
 * @returns 떼어 내는 함수
 */
export function attachReaderEdgeExit(page: HTMLElement, zone: NgZone,
                                     opts: {canStart: () => boolean; exit: () => boolean;
                                       underlay?: () => HTMLElement | undefined}): () => void {
  const SLOP = 8, RATIO = 1.4, LAG = 0.3, EASE = 'cubic-bezier(.2,.8,.2,1)';
  let drag: {x: number; y: number; axis: 'none' | 'x'; dx: number; t: number; w: number} | undefined;
  let busy = false;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let under: {el: HTMLElement; hid: boolean} | undefined;
  let w = 0;

  const paint = (x: number, animate: boolean) => {
    const tr = animate ? `transform .22s ${EASE}, filter .22s ${EASE}` : 'none';
    page.style.transition = tr;
    page.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    page.style.boxShadow = x ? '-8px 0 24px rgba(0,0,0,.18)' : '';
    if (under && w) {
      const p = Math.min(1, x / w);
      under.el.style.transition = tr;
      under.el.style.transform = `translate3d(${-LAG * w * (1 - p)}px,0,0)`;
      under.el.style.filter = `brightness(${0.84 + 0.16 * p})`;
    }
  };

  /** 아래 탭을 리더 밑에 드러낸다 */
  const reveal = () => {
    if (under) return;
    const el = opts.underlay?.();
    if (!el || el === page) return;
    const hid = el.classList.contains('ion-page-hidden');
    el.classList.remove('ion-page-hidden');
    el.style.zIndex = '1';
    page.style.zIndex = '2';
    under = {el, hid};
  };

  /** 아래 탭의 스타일을 지운다 — hideAgain 이면 원래대로 다시 감춘다(취소) */
  const release = (hideAgain: boolean) => {
    const u = under;
    under = undefined;
    page.style.zIndex = '';
    if (!u) return;
    u.el.style.transition = '';
    u.el.style.transform = '';
    u.el.style.filter = '';
    u.el.style.zIndex = '';
    if (hideAgain && u.hid) u.el.classList.add('ion-page-hidden');
  };

  /** 제자리로 되돌린다(취소) — 애니메이션이 끝난 뒤 아래 탭을 다시 감춘다 */
  const settleBack = () => {
    busy = true;
    paint(0, true);
    timers.push(setTimeout(() => { release(true); paint(0, false); busy = false; }, 240));
  };

  const onStart = (ev: TouchEvent) => {
    drag = undefined;
    if (busy || ev.touches.length !== 1) return;
    const t = ev.touches[0];
    if (t.clientX > EDGE_SWIPE_PX) return;
    if (!opts.canStart() || isOverlayOpen()) return;
    w = page.getBoundingClientRect().width || 0;
    if (!w) return;
    drag = {x: t.clientX, y: t.clientY, axis: 'none', dx: 0, t: performance.now(), w};
  };

  const onMove = (ev: TouchEvent) => {
    const d = drag;
    if (!d) return;
    if (ev.touches.length !== 1) { drag = undefined; if (d.axis === 'x') settleBack(); return; }
    const t = ev.touches[0];
    const dx = t.clientX - d.x, dy = t.clientY - d.y;
    if (d.axis === 'none') {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (dx <= 0 || Math.abs(dx) <= Math.abs(dy) * RATIO) { drag = undefined; return; }
      d.axis = 'x';
      reveal();
    }
    ev.preventDefault();
    d.dx = Math.max(0, dx);
    paint(d.dx, false);
  };

  // 🔴 취소(OS 제스처가 가로챔 등)는 제자리로만 — 스스로 나가지 않는다. OS 가 뒤로 버튼으로 보내면 그쪽 처리기가 맡는다
  const onCancel = () => {
    const d = drag;
    drag = undefined;
    if (d?.axis === 'x') settleBack();
  };

  const onEnd = () => {
    const d = drag;
    drag = undefined;
    if (!d || d.axis !== 'x') return;
    const v = d.dx / Math.max(1, performance.now() - d.t);   // px/ms
    const go = d.dx >= Math.min(d.w * 0.35, 140) || (v > 0.5 && d.dx > 40);
    if (!go) { settleBack(); return; }
    busy = true;
    paint(d.w, true);
    timers.push(setTimeout(() => {
      let left = false;
      zone.run(() => { left = opts.exit(); });
      if (!left) { settleBack(); return; }
      // 탭 전환이 아래 탭을 정식으로 보이게 한 뒤 스타일만 지운다 — 리더는 감춰진 뒤 제자리로
      timers.push(setTimeout(() => { release(false); paint(0, false); busy = false; }, 120));
    }, 220));
  };

  zone.runOutsideAngular(() => {
    page.addEventListener('touchstart', onStart, {passive: true});
    page.addEventListener('touchmove', onMove, {passive: false});
    page.addEventListener('touchend', onEnd, {passive: true});
    page.addEventListener('touchcancel', onCancel, {passive: true});
  });
  return () => {
    page.removeEventListener('touchstart', onStart);
    page.removeEventListener('touchmove', onMove as EventListener);
    page.removeEventListener('touchend', onEnd);
    page.removeEventListener('touchcancel', onCancel);
    timers.forEach(clearTimeout);
    timers = [];
    busy = false;
    release(true);
    paint(0, false);
  };
}

function isOverlayOpen(): boolean {
  return !!document.querySelector(
    'ion-modal.show-modal, ion-action-sheet.show-action-sheet, ion-alert.show-alert, ion-popover.show-popover',
  );
}

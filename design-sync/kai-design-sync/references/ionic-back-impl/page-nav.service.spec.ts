import {PageNavService} from './page-nav.service';
import {RootOutletService} from './root-outlet.service';

/**
 * `PageNavService` 계약 — 핵심은 **`back()` 의 두 분기**다.
 * 스택이 없을 때 `navigateBack` 을 부르면 아무 일도 일어나지 않아 **닫기 버튼이 먹지 않는 화면**이 된다.
 */
describe('PageNavService', () => {
  let nav: {navigateForward: jest.Mock; navigateBack: jest.Mock; navigateRoot: jest.Mock};
  let outlet: RootOutletService;
  let svc: PageNavService;

  beforeEach(() => {
    nav = {
      navigateForward: jest.fn().mockResolvedValue(true),
      navigateBack: jest.fn().mockResolvedValue(true),
      navigateRoot: jest.fn().mockResolvedValue(true),
    };
    outlet = new RootOutletService();
    svc = new PageNavService(nav as any, outlet);
  });

  let pop: jest.Mock;
  const setCanGoBack = (v: boolean, popped = true) => {
    pop = jest.fn().mockResolvedValue(popped);
    outlet.register({canGoBack: () => v, pop, swipeGesture: true} as any);
  };

  it('forward 는 NavController 를 지난다 — router.navigate 면 전환 시간이 0 이 된다', async () => {
    await svc.forward(['/main/settings']);
    expect(nav.navigateForward).toHaveBeenCalledWith(['/main/settings'], undefined);
  });

  it('🔴 스택이 있으면 back 은 스택을 걷는다 — fallback 주소로 가지 않는다(밀어서 뒤로가기와 같은 화면)', async () => {
    setCanGoBack(true);
    await svc.back('/main/tabs/bible');
    expect(pop).toHaveBeenCalled();
    expect(nav.navigateBack).not.toHaveBeenCalled();
    expect(nav.navigateRoot).not.toHaveBeenCalled();
  });

  it('걷기에 실패하면 fallback 으로 간다 — 닫기 버튼이 먹지 않는 화면을 만들지 않는다', async () => {
    setCanGoBack(true, false);
    await svc.back('/main/tabs/bible');
    expect(nav.navigateRoot).toHaveBeenCalledWith('/main/tabs/bible', undefined);
  });

  it('🔴 스택이 없으면 back 은 navigateRoot(fallback) — URL 직접 진입에서도 닫기가 살아야 한다', async () => {
    setCanGoBack(false);
    await svc.back('/main/tabs/settings');
    expect(nav.navigateRoot).toHaveBeenCalledWith('/main/tabs/settings', undefined);
    expect(pop).not.toHaveBeenCalled();
  });

  it('아웃렛이 아직 등록되지 않았으면 canGoBack 은 false — 부팅 직후에도 터지지 않는다', () => {
    expect(svc.canGoBack()).toBe(false);
  });

  it('아웃렛이 던져도 canGoBack 은 false 로 삼킨다', () => {
    outlet.register({
      canGoBack: () => {
        throw new Error('not ready');
      },
    } as any);
    expect(svc.canGoBack()).toBe(false);
  });

  it('root 는 스택을 비운다 — 본문으로 이동(go)이 여러 겹을 한 번에 걷는 자리다', async () => {
    await svc.root('/main/tabs/bible');
    expect(nav.navigateRoot).toHaveBeenCalledWith('/main/tabs/bible', undefined);
  });
});

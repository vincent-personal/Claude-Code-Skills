import {Injectable} from '@angular/core';
import {RootOutletService} from './root-outlet.service';

/**
 * 모서리 뒤로가기를 **잠시 끄는** 정책 창구.
 *
 * ★ 종전 `ModalSwipeBackService` 의 **opt-in**(붙이라 한 모달에만 붙인다)을 대체한다.
 *   라우팅에서는 스와이프가 전역으로 켜지므로, 이제 필요한 것은 "어디에 붙일까"가 아니라
 *   **"어디서 잠시 끌까"** 다. 끄는 곳은 지금으로선 **편집 화면**뿐이다 —
 *   쓸어서 조용히 닫히면 **쓰던 글이 사라진다.**
 *
 * 🔴 **`canDeactivate` 가드로는 대신할 수 없다.** Ionic 은 라우터 가드보다 **먼저 전환 애니메이션을
 *    돌리므로**, 가드가 거절하면 반쯤 밀린 화면이 남는다. 제스처 자체를 꺼야 한다.
 *
 * 🔴 **복구는 `ionViewWillLeave` 에서 한다 — `ngOnDestroy` 가 아니다.**
 *    Ionic 아웃렛은 떠난 화면을 **스택에 보존**하므로 destroy 가 늦거나 오지 않을 수 있고,
 *    그러면 그 뒤 **전 화면에서 스와이프가 영영 죽는다.**
 *    (`ngOnDestroy` 에도 같은 복구를 한 번 더 두는 것은 무해하다 — 멱등이다.)
 *
 * ⚠️ 아웃렛 참조는 `RootOutletService` 가 보관한다 (`AppComponent.ngAfterViewInit` 에서 1회 등록).
 *    등록 전에 켜고 끄면 조용히 아무 일도 하지 않는다(부팅 직후 방어).
 */
@Injectable({providedIn: 'root'})
export class SwipeBackPolicyService {

  constructor(private rootOutlet: RootOutletService) {
  }

  /** 켜고 끈다. 편집기 진입에서 `false`, 이탈에서 `true`. */
  set(enabled: boolean): void {
    this.rootOutlet.setSwipeEnabled(enabled);
  }

  /** 지금 켜져 있는가 (테스트·진단용). */
  get enabled(): boolean {
    return this.rootOutlet.swipeEnabled;
  }
}

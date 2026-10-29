import {Injectable} from '@angular/core';
import {NavController} from '@ionic/angular';
import {NavigationExtras} from '@angular/router';
import {RootOutletService} from './root-outlet.service';

/**
 * 전면 화면 이동의 **단일 창구** (2026-09-16 전면 모달 → 라우팅 전환).
 *
 * 🔴 **이동은 반드시 `NavController` 를 지난다 — 평범한 `router.navigate` 를 쓰지 말 것.**
 *    `NavController` 는 다음 이동의 **방향(forward/back/root)** 을 `ion-router-outlet` 에 미리 알려 준다.
 *    그 정보가 없으면 아웃렛이 전환 애니메이션을 고르지 못해 **전환 시간이 0 이 되고**, 화면이
 *    애니메이션 없이 툭 바뀐다(형제 앱 costra 가 같은 이유로 같은 서비스를 두고 있다).
 *
 * ⚠️ 시트·오버레이(컨펌·액션 메뉴·이미지 뷰어)는 **여전히 모달**이다 — 이 서비스를 쓰지 않는다.
 */
@Injectable({providedIn: 'root'})
export class PageNavService {

  constructor(private nav: NavController, private rootOutlet: RootOutletService) {
  }

  /** 하위 화면을 연다 (스택에 쌓는다). 모달의 `present()` 자리. */
  forward(commands: any[] | string, extras?: NavigationExtras): Promise<boolean> {
    return this.nav.navigateForward(commands, extras);
  }

  /**
   * 한 단계 뒤로. 모달의 `dismiss()` 자리.
   *
   * 🔴 **`fallback` 이 필수인 까닭**: 이 화면에 스택을 거쳐 온 것이 아니라 **URL 로 곧장 들어올 수** 있다
   *    (새로고침·딥링크·OTA 재시작 뒤 복원). 그때 스택이 비어 있어 뒤로 갈 곳이 없는데,
   *    `navigateBack` 은 아무 일도 하지 않아 **닫기 버튼이 먹지 않는 화면**이 된다.
   *    그래서 되돌아갈 자리를 호출부가 지정하고, 스택이 없으면 그리로 보낸다.
   */
  async back(fallback: any[] | string, extras?: NavigationExtras): Promise<boolean> {
    // 🔴 스택이 있으면 **걷어낸다** — `navigateBack(fallback)` 은 '뒤로 가는 모양'으로 fallback 주소에
    //    갈 뿐이라, 홈에서 연 화면의 ← 버튼이 성경 탭으로 가는 등 **밀어서 뒤로가기와 목적지가 갈렸다**
    //    (2026-10-02 전하 지적: 읽기 진도). 걷어내면 제스처와 같은 화면으로 돌아간다.
    if (this.canGoBack() && await this.rootOutlet.pop()) return true;
    return this.nav.navigateRoot(fallback, extras);
  }

  /**
   * 스택을 비우고 그 화면을 루트로 삼는다.
   *
   * ★ 성경 본문으로 이동하는 경로(`'go'`)가 이것을 쓴다 — 북마크 → 구절 목록처럼 **여러 겹**을
   *   한 번에 걷어내야 하기 때문이다(종전에는 dismiss role 을 부모가 전파해 같은 일을 했다).
   */
  root(commands: any[] | string, extras?: NavigationExtras): Promise<boolean> {
    return this.nav.navigateRoot(commands, extras);
  }

  /**
   * 뒤로 갈 것이 스택에 있는가. `EdgeSwipeService` 가 모서리 잠금 여부를 이걸로 정한다.
   * ⚠️ `NavController` 에는 이 메서드가 **없다** — `IonRouterOutlet` 의 것이라 아웃렛에 물어본다.
   */
  canGoBack(): boolean {
    return this.rootOutlet.canGoBack();
  }
}

import {Injectable} from '@angular/core';
import {IonRouterOutlet} from '@ionic/angular';

/**
 * 루트 `ion-router-outlet` 을 한 곳에 보관한다.
 *
 * ★ 왜 별도 서비스인가: 뒤로가기와 관련된 것들이 **전부 아웃렛을 물어봐야 하는데**
 *   (`canGoBack()` 으로 모서리 잠금 여부를 정하고, `swipeGesture` 로 제스처를 끄고 켠다)
 *   `NavController` 에는 **`canGoBack()` 이 없다** — 그것은 `IonRouterOutlet` 의 것이다(실측 TS2339).
 *   참조를 여러 서비스가 각자 들고 있으면 등록을 한 곳만 빠뜨려도 조용히 죽으므로 하나로 모은다.
 *
 * ⚠️ 등록 지점은 `AppComponent.ngAfterViewInit` **하나뿐**이다.
 * ⚠️ 전면 화면은 **루트 아웃렛**에 쌓인다(라우트를 `tabs` 의 형제로 두었기 때문).
 *    탭 안쪽 아웃렛이 아니다 — 그 전제가 깨지면 여기 물음들이 전부 엉뚱한 답을 준다.
 */
@Injectable({providedIn: 'root'})
export class RootOutletService {

  private outlet?: IonRouterOutlet;

  register(outlet: IonRouterOutlet): void {
    this.outlet = outlet;
  }

  /** 뒤로 갈 것이 스택에 있는가. 아웃렛이 아직 없으면 안전하게 false. */
  canGoBack(): boolean {
    try {
      return !!this.outlet?.canGoBack();
    } catch {
      return false;
    }
  }

  /**
   * 스택에서 한 장 걷어 **실제로 들어온 화면**으로 돌아간다. 밀어서 뒤로가기와 같은 길이다.
   * 걷을 것이 없거나 아웃렛이 없으면 false.
   */
  async pop(): Promise<boolean> {
    try {
      return !!this.outlet && this.outlet.canGoBack() && await this.outlet.pop();
    } catch {
      return false;
    }
  }

  /** 모서리 제스처를 끄고 켠다 (편집 화면이 잠시 끈다). */
  setSwipeEnabled(enabled: boolean): void {
    if (this.outlet) this.outlet.swipeGesture = enabled;
  }

  get swipeEnabled(): boolean {
    return !!this.outlet?.swipeGesture;
  }
}

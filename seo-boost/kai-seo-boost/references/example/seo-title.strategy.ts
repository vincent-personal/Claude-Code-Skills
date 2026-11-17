import { Injectable, inject } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { PageSeo, SeoService } from './seo.service';

// 라우트가 바뀔 때마다 그 라우트의 data.seo 로 <head> 를 갱신한다.
// 서버 렌더에서도 실행되므로 크롤러가 완성된 메타를 받는다.
@Injectable({ providedIn: 'root' })
export class SeoTitleStrategy extends TitleStrategy {
  private readonly seo = inject(SeoService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    let route = snapshot.root;
    let pageSeo: PageSeo | undefined;
    while (route) {
      const data = route.data as { seo?: PageSeo };
      if (data?.seo) pageSeo = data.seo;
      if (!route.firstChild) break;
      route = route.firstChild;
    }
    if (pageSeo) this.seo.apply(pageSeo);
  }
}

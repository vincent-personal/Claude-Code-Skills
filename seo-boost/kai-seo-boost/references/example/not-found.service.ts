import { Injectable, RESPONSE_INIT, inject } from '@angular/core';
import { SeoService } from './seo.service';

// 없는 글(소식·설교·앨범) — 화면은 안내를 보여 주되, 검색엔진에는 진짜 404 를 준다.
// 200 + 목록 canonical 로 내보내면 "목록과 같은 페이지가 여러 개"로 잡힌다(soft 404).
// RESPONSE_INIT 은 서버 렌더에서만 있다(브라우저에선 null) — 서버 렌더가 끝날 때 응답 상태로 쓰인다.
@Injectable({ providedIn: 'root' })
export class NotFoundService {
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private readonly seo = inject(SeoService);

  mark(title: string, path: string): void {
    if (this.responseInit) this.responseInit.status = 404;
    this.seo.apply({ title, description: '요청하신 글을 찾을 수 없습니다.', path, noindex: true });
  }
}

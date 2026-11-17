import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { marked } from 'marked';
import { LandingService } from '../../../core/services/landing.service';
import { FileUrlService } from '../../../core/services/file-url.service';
import { DateFormatService } from '../../../core/services/date-format.service';
import { SeoService } from '../../../core/services/seo.service';
import { NotFoundService } from '../../../core/services/not-found.service';
import { CHURCH_ID, SITE_ORIGIN, WEBSITE_ID, churchRef } from '../../../core/services/site-graph';
import { AppIcon } from '../../../shared/components/app-icon/app-icon';
import {
  ImageViewerComponent,
  ViewerImage,
} from '../../../shared/dialogs/image-viewer/image-viewer';
import { LandingNews, LandingNewsImage } from '../../../core/models/api.models';

// 소식 상세 — 개별 URL 을 가지므로 제목·본문으로 메타를 다시 채워 공유·검색에 대비한다.
// 스타일 캡슐화를 끈 까닭: 마크다운 본문은 [innerHTML] 로 들어와 컴포넌트 범위 속성이 붙지 않는다.
//   → 이 파일의 CSS 는 전부 `.news-md`·`.news-slides` 접두로만 쓴다(다른 화면에 새지 않게).
@Component({
  selector: 'app-view-news-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterLink, AppIcon, ImageViewerComponent],
  templateUrl: './view-news-detail.html',
  styleUrl: './view-news-detail.css',
})
export class ViewNewsDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly landing = inject(LandingService);
  private readonly fileUrl = inject(FileUrlService);
  private readonly dateFormat = inject(DateFormatService);
  private readonly seo = inject(SeoService);
  private readonly notFound = inject(NotFoundService);

  readonly news = signal<LandingNews | null>(null);
  readonly loading = signal(true);

  // 첨부 이미지 — 서버가 images 를 주면 그대로, 구 서버 응답이면 file_url 한 장으로 본다.
  readonly images = computed<LandingNewsImage[]>(() => {
    const data = this.news();
    if (!data) return [];
    if (data.images?.length) return data.images.filter((image) => !!image.file_url?.trim());
    return data.file_url?.trim()
      ? [{ id: null, file_name: data.file_name, file_url: data.file_url, thumb_url: null }]
      : [];
  });

  // ⚠️ 마크다운 렌더는 content_format 이 'md' 인 글만. 기존 글(전부 text)에는
  //    "1)예배국…" 같은 줄이 있어, 렌더러에 넣으면 목록으로 바뀌어 원문이 깨진다.
  readonly bodyHtml = computed<string | null>(() => {
    const data = this.news();
    if (data?.content_format !== 'md' || !data.content_md?.trim()) return null;
    const html = marked.parse(data.content_md, { async: false, gfm: true, breaks: true });
    // 바깥 링크는 새 탭으로. 위험한 마크업은 [innerHTML] 의 Angular 기본 살균이 걸러낸다.
    return html.replace(/<a href="(https?:)/g, '<a target="_blank" rel="noopener noreferrer" href="$1');
  });

  // 전체 보기 — 슬라이드 사진 전부(+ 마크다운 본문에서 누른 사진 한 장)
  readonly viewerOpen = signal(false);
  readonly viewerIndex = signal(0);
  readonly viewerImages = signal<ViewerImage[]>([]);

  openViewer(index: number): void {
    const title = this.news()?.title ?? '교회소식';
    this.viewerImages.set(
      this.images().map((image, i) => ({
        url: this.imageUrl(image.file_url),
        alt: `${title} 사진 ${i + 1}`,
        caption: title,
      })),
    );
    this.viewerIndex.set(index);
    this.viewerOpen.set(true);
  }

  /** 마크다운 본문 속 사진을 누르면 그 사진 한 장을 전체 보기로 연다 */
  onBodyClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLImageElement) || target.closest('a')) return;
    this.viewerImages.set([{ url: target.currentSrc || target.src, alt: target.alt, caption: this.news()?.title ?? null }]);
    this.viewerIndex.set(0);
    this.viewerOpen.set(true);
  }

  // 슬라이드 — 가로 scroll-snap 이 실제 이동을 맡고, 여기서는 "지금 몇 번째인지"만 읽는다.
  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  readonly slideIndex = signal(0);

  constructor() {
    void this.hydrate();
  }

  private async hydrate(): Promise<void> {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isFinite(id)) {
      this.loading.set(false);
      this.notFound.mark('소식', `/news/${this.route.snapshot.paramMap.get('id') ?? ''}`);
      return;
    }
    const data = await firstValueFrom(this.landing.getNews(id));
    this.news.set(data);
    this.loading.set(false);

    if (!data) {
      this.notFound.mark('소식', `/news/${id}`);
      return;
    }
    // 글의 첫 사진을 미리보기·검색 대표 그림으로 — 없으면 소식 공용 그림
    const photos = this.images().map((image) => this.imageUrl(image.file_url)).filter((url) => /^https?:/.test(url));
    const text = (data.content_format === 'md' ? data.content_md : data.description) ?? '';
    const plain = text.replace(/[#>*_`~[\]!]/g, '').replace(/\s+/g, ' ').trim();
    const url = `${SITE_ORIGIN}/news/${id}`;
    this.seo.apply({
      title: data.title?.trim() || '소식',
      pageTitle: `${data.title?.trim() || '소식'} — 교회 소식`,
      description: plain.slice(0, 120) || `${data.title ?? ''} — {{ORG_NAME}} 소식`,
      path: `/news/${id}`,
      image: `/og/news/${id}.png`,
      type: 'article',
      publishedAt: data.created_at_utc,
      section: '교회소식',
      // 누가(교회)·언제·무엇을 — 글 단위 출처를 사이트 전역 교회 노드(@id)에 묶는다
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        '@id': `${url}#article`,
        headline: (data.title ?? '소식').trim().slice(0, 110),
        description: plain.slice(0, 300),
        articleBody: plain.slice(0, 5000) || undefined,
        datePublished: data.created_at_utc ?? undefined,
        inLanguage: 'ko-KR',
        url,
        mainEntityOfPage: url,
        image: photos.length ? photos.slice(0, 10) : [`${SITE_ORIGIN}/images/og-news.png`],
        author: churchRef,
        publisher: churchRef,
        sourceOrganization: { '@id': CHURCH_ID },
        isPartOf: { '@id': WEBSITE_ID },
        articleSection: '교회소식',
      },
    });
  }

  onSlideScroll(): void {
    const element = this.track()?.nativeElement;
    if (!element || element.clientWidth === 0) return;
    this.slideIndex.set(Math.round(element.scrollLeft / element.clientWidth));
  }

  goToSlide(index: number): void {
    const element = this.track()?.nativeElement;
    if (!element) return;
    const target = Math.max(0, Math.min(index, this.images().length - 1));
    element.scrollTo({ left: target * element.clientWidth, behavior: 'smooth' });
  }

  imageUrl(url: string | null): string {
    return this.fileUrl.original(url);
  }
  formatDate(value: string | null): string {
    return this.dateFormat.toLongDate(value);
  }
}

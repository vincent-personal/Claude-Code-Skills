import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { marked } from 'marked';
import { LandingSermon } from '../../../core/models/api.models';
import { LandingService } from '../../../core/services/landing.service';
import { SeoService } from '../../../core/services/seo.service';
import { LocalStorageService } from '../../../core/services/local-storage.service';
import { AppIcon } from '../../../shared/components/app-icon/app-icon';
import {
  parseSermonBody,
  readingMinutes,
  sermonDate,
  sermonExcerpt,
  sermonImage,
  youtubeId,
} from '../../../shared/utils/sermon';
import { NotFoundService } from '../../../core/services/not-found.service';
import { SITE_ORIGIN, WEBSITE_ID, churchRef, preacherNode } from '../../../core/services/site-graph';

const FONT_STEPS = [16, 17.5, 19, 21] as const;
const FONT_KEY = 'sermon-font-step';

// 설교문 읽기 — 신문 지면처럼 넓은 여백·명조 본문·한 단.
//  · 머리: 날짜·설교자·제목·성경 본문 / 영상(누르면 그때 유튜브를 불러온다 — 첫 화면을 가볍게)
//  · 성경 말씀 상자: 본문 첫머리의 절 번호 줄을 따로 뽑아 보인다(shared/utils/sermon.ts)
//  · 읽기 도구: 글자 크기(기억), 링크 복사, 인쇄 / 위쪽 읽은 만큼 막대
// 캡슐화를 끈 까닭: 본문은 [innerHTML] 로 들어온다 → CSS 는 전부 .sermon- 접두로만 쓴다.
@Component({
  selector: 'app-view-sermon-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterLink, AppIcon],
  templateUrl: './view-sermon-detail.html',
  styleUrl: './view-sermon-detail.css',
})
export class ViewSermonDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly landing = inject(LandingService);
  private readonly seo = inject(SeoService);
  private readonly notFound = inject(NotFoundService);
  private readonly storage = inject(LocalStorageService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly sermon = signal<LandingSermon | null>(null);
  readonly all = signal<LandingSermon[]>([]);

  readonly date = computed(() => sermonDate(this.sermon()?.preached_at));
  readonly minutes = computed(() => {
    const s = this.sermon();
    return s ? readingMinutes(s) : 0;
  });
  readonly parsed = computed(() => {
    const s = this.sermon();
    return s ? parseSermonBody(s) : { verses: [], body: '' };
  });

  readonly bodyHtml = computed(() => {
    const body = this.parsed().body;
    if (!body) return '';
    const html = marked.parse(body, { async: false, gfm: true, breaks: true });
    return html.replace(/<a href="(https?:)/g, '<a target="_blank" rel="noopener noreferrer" href="$1');
  });

  // ── 영상: 처음엔 썸네일만, 누르면 iframe ──
  readonly videoId = computed(() => youtubeId(this.sermon()?.video_url));
  readonly poster = computed(() => {
    const s = this.sermon();
    return s ? sermonImage(s, true) : null;
  });
  readonly playing = signal(false);
  readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const id = this.videoId();
    return id
      ? this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
        )
      : null;
  });

  // ── 앞뒤 설교 (목록은 최신순) ──
  private readonly index = computed(() => this.all().findIndex((s) => s.slug === this.sermon()?.slug));
  readonly newer = computed(() => (this.index() > 0 ? this.all()[this.index() - 1] : null));
  readonly older = computed(() => {
    const i = this.index();
    return i >= 0 && i < this.all().length - 1 ? this.all()[i + 1] : null;
  });

  // ── 읽기 도구 ──
  readonly fontStep = signal(1);
  readonly fontSize = computed(() => FONT_STEPS[this.fontStep()]);
  readonly copied = signal(false);
  readonly progress = signal(0);
  private readonly article = viewChild<ElementRef<HTMLElement>>('article');

  constructor() {
    // ⚠️ Number(null) 은 0 이다 — 저장값이 없을 때 가장 작은 글자로 떨어지지 않게 먼저 거른다
    const raw = this.storage.get(FONT_KEY);
    const saved = raw === null ? NaN : Number(raw);
    if (Number.isInteger(saved) && saved >= 0 && saved < FONT_STEPS.length) this.fontStep.set(saved);

    // 같은 화면에서 앞뒤 설교로 옮겨 갈 때도 다시 불러온다
    const sub = this.route.paramMap.subscribe((params) => void this.load(params.get('slug') ?? ''));
    this.destroyRef.onDestroy(() => sub.unsubscribe());

    if (this.isBrowser) {
      const onScroll = () => this.updateProgress();
      window.addEventListener('scroll', onScroll, { passive: true });
      this.destroyRef.onDestroy(() => window.removeEventListener('scroll', onScroll));
    }
  }

  private async load(slug: string): Promise<void> {
    this.loading.set(true);
    this.playing.set(false);
    this.progress.set(0);
    const [sermon, all] = await Promise.all([
      slug ? firstValueFrom(this.landing.getSermon(slug)) : Promise.resolve(null),
      this.all().length ? Promise.resolve(this.all()) : firstValueFrom(this.landing.getSermons()),
    ]);
    this.all.set(all.filter((s) => !!s.slug));
    this.sermon.set(sermon);
    this.loading.set(false);

    if (!sermon) {
      this.notFound.mark('주일 설교', `/sermons/${slug}`);
    } else {
      this.applySeo(sermon);
    }
    if (this.isBrowser) window.scrollTo({ top: 0 });
  }

  /**
   * 설교 한 편 = 누가(설교자·교회·교단) 언제(설교일) 어떤 본문으로 전한 말씀인가.
   * 화면에 보이는 설교문 전문과 같은 내용을 구조화 데이터로도 밝혀, 검색엔진·AI 가 출처를 확정하게 한다.
   */
  private applySeo(sermon: LandingSermon): void {
    const url = `${SITE_ORIGIN}/sermons/${encodeURIComponent(sermon.slug ?? '')}`;
    const image = sermonImage(sermon);
    const videoId = youtubeId(sermon.video_url);
    const body = parseSermonBody(sermon).body.replace(/[#>*_`~[\]]/g, '').replace(/\s+/g, ' ').trim();
    const description =
      [sermon.scripture_reference, sermonExcerpt(sermon, 110)].filter(Boolean).join(' — ') ||
      '{{ORG_NAME}} 주일 설교';
    const preacher = preacherNode(sermon.preacher_name);
    this.seo.apply({
      title: sermon.title,
      pageTitle: `${sermon.title}${sermon.scripture_reference ? ` (${sermon.scripture_reference})` : ''} — 주일 설교`,
      description,
      path: `/sermons/${sermon.slug}`,
      image: `/og/sermon/${encodeURIComponent(sermon.slug ?? '')}.png`,
      type: 'article',
      publishedAt: sermon.preached_at,
      section: '주일 설교',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        '@id': `${url}#sermon`,
        additionalType: 'https://schema.org/CreativeWork',
        genre: '설교',
        headline: sermon.title.slice(0, 110),
        alternativeHeadline: sermon.scripture_reference ?? undefined,
        description,
        articleBody: body.slice(0, 20000) || undefined,
        wordCount: body ? body.replace(/\s+/g, '').length : undefined,
        datePublished: sermon.preached_at ?? undefined,
        inLanguage: 'ko-KR',
        url,
        mainEntityOfPage: url,
        image: image ? [image] : undefined,
        author: preacher,
        publisher: churchRef,
        sourceOrganization: churchRef,
        isPartOf: { '@id': WEBSITE_ID },
        articleSection: '주일 설교',
        about: sermon.scripture_reference
          ? { '@type': 'CreativeWork', name: `성경 ${sermon.scripture_reference}` }
          : undefined,
        keywords: ['주일 설교', '{{ORG_NAME}}', sermon.scripture_reference, sermon.preacher_name]
          .filter(Boolean)
          .join(', '),
        video: videoId
          ? {
              '@type': 'VideoObject',
              name: sermon.title,
              description,
              thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              uploadDate: sermon.preached_at ?? undefined,
              embedUrl: `https://www.youtube.com/embed/${videoId}`,
              contentUrl: `https://www.youtube.com/watch?v=${videoId}`,
              publisher: churchRef,
            }
          : undefined,
      },
    });
  }

  private updateProgress(): void {
    const el = this.article()?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    const value = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
    if (Math.abs(value - this.progress()) > 0.002) this.progress.set(value);
  }

  setFont(delta: number): void {
    const next = Math.max(0, Math.min(FONT_STEPS.length - 1, this.fontStep() + delta));
    this.fontStep.set(next);
    this.storage.set(FONT_KEY, String(next));
  }

  async copyLink(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      /* 클립보드가 막힌 브라우저 — 조용히 넘어간다 */
    }
  }

  print(): void {
    if (this.isBrowser) window.print();
  }

  dateOf(value: string): string {
    return sermonDate(value);
  }
}

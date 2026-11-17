import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';

export interface PageSeo {
  /** 경로 표시(breadcrumb)·짧은 이름 */
  title: string;
  /** <title>·og:title 에 쓸 검색용 제목(검색어를 앞에) — 없으면 title */
  pageTitle?: string;
  description: string;
  /** 라우트 경로(앞에 / 포함). canonical·og:url 을 만든다 */
  path: string;
  /** /images/og-*.png (사이트 안) 또는 https://… 절대 주소(글 사진·유튜브 썸네일) */
  image?: string;
  /** 이 페이지만의 추가 키워드 */
  keywords?: string[];
  /** 소식 상세처럼 글 성격인 페이지 */
  type?: 'website' | 'article';
  /** article 일 때 발행일(ISO) */
  publishedAt?: string | null;
  /** article 일 때 분류 — 기본 '교회소식' */
  section?: string;
  /** 검색 결과에서 빼야 하는 화면(없는 글·404·이전 안내) — canonical 도 내지 않는다 */
  noindex?: boolean;
  /** 영문 페이지(/en) — 제목 접미사·og:locale·html lang·hreflang 이 영어로 */
  lang?: 'en';
  /** 이 페이지에 붙일 구조화 데이터 (JSON-LD) */
  jsonLd?: Record<string, unknown>;
}

// 페이지별 <head> 를 완성한다 — 랜딩의 최우선 비기능 요건이 SEO 다.
// 검색엔진(구글·빙·네이버·다음) · AI 크롤러 · 카카오톡/페이스북/트위터 미리보기를 모두 겨냥한다.
function encodePath(path: string): string {
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return encodeURI(path);
  }
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  private readonly siteName = '{{ORG_NAME}}';
  private readonly defaultImage = '/og/page/home.png';

  // 사이트 전역 키워드 — 말레이시아 한인 성도가 실제로 검색할 말들
  private readonly baseKeywords = [
    '{{ORG_NAME}}',
    '열린연합교회',
    '쿠알라룸푸르 한인교회',
    '말레이시아 한인교회',
    'KL 한인교회',
    '쿠알라룸푸르 교회',
    '말레이시아 교회',
    '{{ORG_NAME_EN}}',
    '몬키아라 교회',
    '암팡 교회',
    '한인 예배',
    '주일예배',
    '새벽기도',
    '{{LEADER_NAME}}',
  ];

  apply(seo: PageSeo): void {
    const en = seo.lang === 'en';
    const fullTitle = en
      ? `${seo.pageTitle ?? seo.title} | {{ORG_NAME_EN}}`
      : seo.path === '/' ? `${this.siteName} | 말레이시아 쿠알라룸푸르 한인교회` : `${seo.pageTitle ?? seo.title} | ${this.siteName}`;
    this.document.documentElement.setAttribute('lang', en ? 'en' : 'ko');
    // 한글 slug 를 sitemap·JSON-LD 와 같은 퍼센트 인코딩으로 맞춘다(이미 인코딩된 값은 한 번 풀고 다시)
    const url = `${environment.landingUrl}${seo.path === '/' ? '' : encodePath(seo.path)}`;
    const rawImage = seo.image ?? this.defaultImage;
    const external = /^https?:\/\//.test(rawImage);
    const image = external ? rawImage : `${environment.landingUrl}${rawImage}`;
    const keywords = [...(seo.keywords ?? []), ...(en ? [] : this.baseKeywords)].join(', ');

    this.title.setTitle(fullTitle);
    this.setName('description', seo.description);
    this.setName('keywords', keywords);

    // ── 크롤링 지시 — 스니펫·이미지·영상 미리보기를 최대로 허용해야 검색 결과가 풍성해진다
    const robots = seo.noindex
      ? 'noindex, follow'
      : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
    this.setName('robots', robots);
    this.setName('googlebot', robots);
    this.setName('googlebot-news', seo.noindex ? 'noindex' : 'index, follow');
    this.setName('bingbot', seo.noindex ? 'noindex, follow' : 'index, follow');
    // 소유 확인(google-site-verification·naver-site-verification)은 index.html 에 정적으로 둔다
    this.setName('author', this.siteName);
    this.setName('publisher', this.siteName);
    this.setName('copyright', this.siteName);
    this.setName('rating', 'general');
    this.setName('format-detection', 'telephone=yes');

    // ── 지역 정보 — 지역 검색(로컬 SEO)에서 유리하다
    this.setName('geo.region', 'MY-14');
    this.setName('geo.placename', 'Kuala Lumpur');
    this.setName('geo.position', '{{LAT}};{{LNG}}');
    this.setName('ICBM', '{{LAT}}, {{LNG}}');

    // ── Open Graph (카카오톡·페이스북·라인 미리보기)
    this.setProperty('og:title', fullTitle);
    this.setProperty('og:description', seo.description);
    this.setProperty('og:type', seo.type ?? 'website');
    this.setProperty('og:url', url);
    this.setProperty('og:image', image);
    this.setProperty('og:image:secure_url', image);
    // 치수·형식은 우리가 만든 og-*.png 만 안다 — 글 사진·유튜브 썸네일에 틀린 값을 내느니 뺀다
    if (external) {
      this.removeTag("property='og:image:width'");
      this.removeTag("property='og:image:height'");
      this.removeTag("property='og:image:type'");
    } else {
      this.setProperty('og:image:width', '1200');
      this.setProperty('og:image:height', '630');
      this.setProperty('og:image:type', 'image/png');
    }
    this.setProperty('og:image:alt', `${seo.title} — ${this.siteName}`);
    this.setProperty('og:site_name', en ? '{{ORG_NAME_EN}}' : this.siteName);
    this.setProperty('og:locale', en ? 'en_US' : 'ko_KR');
    this.setProperty('og:locale:alternate', en ? 'ko_KR' : 'en_US');
    if (seo.type === 'article' && seo.publishedAt) {
      this.setProperty('article:published_time', seo.publishedAt);
      this.setProperty('article:publisher', environment.landingUrl);
      this.setProperty('article:section', seo.section ?? '교회소식');
    } else {
      this.removeTag("property='article:published_time'");
      this.removeTag("property='article:section'");
    }

    // ── Twitter / X
    this.setName('twitter:card', 'summary_large_image');
    this.setName('twitter:title', fullTitle);
    this.setName('twitter:description', seo.description);
    this.setName('twitter:image', image);
    this.setName('twitter:image:alt', `${seo.title} — ${this.siteName}`);

    // ── 카카오톡은 og 를 쓰지만, 일부 앱이 참조하는 표준 링크도 채운다
    this.setName('application-name', this.siteName);
    this.setName('apple-mobile-web-app-title', this.siteName);

    if (seo.noindex) {
      // 없는 글의 canonical 을 목록 주소로 내면 검색엔진이 목록과 같은 페이지로 착각한다 — 아예 뺀다
      this.removeLink('canonical');
      this.removeLink('alternate-ko-KR');
      this.removeLink('alternate-x-default');
      this.removeLink('alternate-en');
    } else {
      this.setCanonical(url);
      this.setAlternates(url, seo.path);
    }
    this.setBreadcrumb(seo);
    this.setPageJsonLd(seo);
  }

  private setName(name: string, content: string): void {
    if (!content) {
      this.removeTag(`name='${name}'`);
      return;
    }
    this.meta.updateTag({ name, content });
  }

  private setProperty(property: string, content: string): void {
    this.meta.updateTag({ property, content });
  }

  private removeTag(selector: string): void {
    try {
      this.meta.removeTag(selector);
    } catch {
      /* 없으면 그만 */
    }
  }

  private setLink(rel: string, href: string, extra: Record<string, string> = {}): void {
    const head = this.document.head;
    const key = `${rel}${extra['hreflang'] ? `-${extra['hreflang']}` : ''}`;
    // index.html 이 미리 잡아 둔 자리를 먼저 찾는다(없을 때만 새로 만든다) —
    // 그래야 메타가 head 최상단에 머물러 소셜 봇이 읽는다.
    let link =
      head.querySelector<HTMLLinkElement>(`link[data-seo="${key}"]`) ??
      (rel === 'canonical' && !extra['hreflang']
        ? head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
        : null);
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('data-seo', key);
      link.setAttribute('rel', rel);
      head.appendChild(link);
    }
    link.setAttribute('href', href);
    for (const [name, value] of Object.entries(extra)) link.setAttribute(name, value);
  }

  private removeLink(key: string): void {
    const head = this.document.head;
    head.querySelector(`link[data-seo="${key}"]`)?.remove();
    if (key === 'canonical') head.querySelector('link[rel="canonical"]')?.remove();
  }

  private setCanonical(url: string): void {
    this.setLink('canonical', url);
  }

  // 한국어 단일 사이트지만 hreflang 을 명시하면 검색엔진이 대상 지역을 정확히 잡는다.
  // 홈(/)과 영문 안내(/en)는 서로의 언어판으로 묶는다 — 영어로 검색하면 /en 이, 한국어면 / 가 뜨게.
  private setAlternates(url: string, path: string): void {
    if (path === '/' || path === '/en') {
      const home = environment.landingUrl;
      this.setLink('alternate', home, { hreflang: 'ko-KR' });
      this.setLink('alternate', `${home}/en`, { hreflang: 'en' });
      this.setLink('alternate', home, { hreflang: 'x-default' });
      return;
    }
    this.removeLink('alternate-en');
    this.setLink('alternate', url, { hreflang: 'ko-KR' });
    this.setLink('alternate', url, { hreflang: 'x-default' });
  }

  private writeJsonLd(id: string, data: Record<string, unknown> | null): void {
    const head = this.document.head;
    head.querySelector(`script[data-seo="${id}"]`)?.remove();
    if (!data) return;
    const script = this.document.createElement('script');
    script.setAttribute('data-seo', id);
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(data);
    head.appendChild(script);
  }

  // 홈이 아닌 모든 페이지에 breadcrumb 구조화 데이터를 넣는다.
  private setBreadcrumb(seo: PageSeo): void {
    if (seo.path === '/' || seo.noindex || seo.lang === 'en') {
      this.writeJsonLd('breadcrumb', null);
      return;
    }
    const labels: Record<string, string> = {
      about: '교회안내',
      bylaws: '교회정관',
      'operation-policy': '운영세칙',
      org: '조직도',
      services: '예배안내',
      news: '소식',
      sermons: '설교',
      gallery: '갤러리',
    };
    const segments = seo.path.split('/').filter(Boolean);
    const items = [
      { '@type': 'ListItem', position: 1, name: '홈', item: environment.landingUrl },
      ...segments.map((segment, index) => ({
        '@type': 'ListItem',
        position: index + 2,
        name:
          index === segments.length - 1
            ? seo.title
            : (labels[segment] ?? segment),
        item: `${environment.landingUrl}/${segments.slice(0, index + 1).join('/')}`,
      })),
    ];
    this.writeJsonLd('breadcrumb', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items,
    });
  }

  private setPageJsonLd(seo: PageSeo): void {
    this.writeJsonLd('page', seo.jsonLd ?? null);
  }
}

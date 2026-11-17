import { Routes } from '@angular/router';
import { PageSeo } from './core/services/seo.service';
import { CHURCH_ID, PASTOR_ID, WEBSITE_ID } from './core/services/site-graph';

// 🔴 구 사이트의 URL 은 계약이다 — 검색엔진 색인·인쇄물 QR·외부 링크가 걸려 있다.
//    경로를 바꾸지 않는다. 바꿔야 하면 301 리다이렉트를 반드시 남긴다.
//    (redesign-handoff 01 §2)
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/view-home/view-home').then((m) => m.ViewHomeComponent),
    data: {
      seo: {
        title: '홈',
        description:
          '말레이시아 쿠알라룸푸르 한인교회 {{ORG_NAME}}입니다. 주일예배 오전 9시·11시(세타팍 본당), 새벽기도회 월~금 오전 5시 30분. 다음세대 예배와 교회 소식을 안내합니다.',
        path: '/',
        image: '/og/page/home.png',
        keywords: ['쿠알라룸푸르 예배', '말레이시아 주일예배', 'KL 교회 추천'],
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          '@id': 'https://{{DOMAIN}}/#webpage',
          name: '{{ORG_NAME}} | 말레이시아 쿠알라룸푸르 한인교회',
          url: 'https://{{DOMAIN}}',
          inLanguage: 'ko-KR',
          isPartOf: { '@id': WEBSITE_ID },
          about: { '@id': CHURCH_ID },
          publisher: { '@id': CHURCH_ID },
        },
      } satisfies PageSeo,
    },
  },
  { path: 'landing', redirectTo: '', pathMatch: 'full' }, // 구 URL 호환
  {
    // 영문 안내 — 영어 검색("Korean church Kuala Lumpur")과 영어로 묻는 AI 를 위한 실제 페이지
    path: 'en',
    loadComponent: () =>
      import('./pages/english/view-english/view-english').then((m) => m.ViewEnglishComponent),
    data: {
      seo: {
        title: 'Korean Church in Kuala Lumpur',
        pageTitle: 'Korean Church in Kuala Lumpur, Malaysia — Sunday Service 9 & 11 AM',
        description:
          '{{ORG_NAME_EN}} ({{ORG_NAME}}) is a Korean Presbyterian church in Kuala Lumpur, Malaysia, since 1988. Sunday worship 9:00 & 11:00 AM at Taman P Ramlee, Setapak. Kids, youth and young adults ministries.',
        path: '/en',
        lang: 'en',
        image: '/og/page/home.png',
        keywords: [
          'Korean church Kuala Lumpur',
          'Korean church Malaysia',
          '{{ORG_NAME_EN}}',
          'Korean Presbyterian church KL',
          'Korean service Kuala Lumpur',
          'church Setapak',
        ],
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebPage',
              '@id': 'https://{{DOMAIN}}/en#webpage',
              name: '{{ORG_NAME_EN}} — Korean Church in Kuala Lumpur',
              url: 'https://{{DOMAIN}}/en',
              inLanguage: 'en',
              isPartOf: { '@id': WEBSITE_ID },
              about: { '@id': CHURCH_ID },
              publisher: { '@id': CHURCH_ID },
              mentions: { '@id': PASTOR_ID },
            },
            {
              '@type': 'FAQPage',
              '@id': 'https://{{DOMAIN}}/en#faq',
              inLanguage: 'en',
              mainEntity: [
                ['Is there a Korean church in Kuala Lumpur?', 'Yes. {{ORG_NAME_EN}} ({{ORG_NAME}}) has held Korean-language worship services in Kuala Lumpur (Taman P Ramlee, Setapak) since 1988.'],
                ['What time is the Sunday service?', 'Sunday worship is at 9:00 AM (1st service) and 11:00 AM (2nd service), Malaysia time.'],
                ['Are services in English?', 'Services are held in Korean. Everyone is welcome — feel free to contact us on WhatsApp before your first visit.'],
                ['Which denomination is the church?', 'We belong to the Presbyterian Church in Korea (HapShin), 대한예수교장로회(합신).'],
              ].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
            },
          ],
        },
      } satisfies PageSeo,
    },
  },

  {
    path: 'about',
    loadComponent: () =>
      import('./pages/about/view-about/view-about').then((m) => m.ViewAboutComponent),
    data: {
      seo: {
        title: '교회안내',
        pageTitle: '교회안내 — 담임목사 인사말·오시는 길',
        description:
          '{{LEADER_NAME}} 인사말과 예배당 위치, 주차 안내입니다. 주소는 Korea School, Taman P Ramlee, 53000 Kuala Lumpur 이며 구글 지도·Waze 길찾기를 제공합니다.',
        path: '/about',
        image: '/og/page/about.png',
        keywords: ['교회 오시는 길', '쿠알라룸푸르 교회 위치', 'Taman P Ramlee 교회', '교회 주차'],
        // 교회 자체(주소·좌표·연락처)는 index.html @graph 에 한 번만 — 여기서는 가리키기만 한다
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          url: 'https://{{DOMAIN}}/about',
          inLanguage: 'ko-KR',
          isPartOf: { '@id': WEBSITE_ID },
          about: { '@id': CHURCH_ID },
          mentions: { '@id': PASTOR_ID },
        },
      } satisfies PageSeo,
    },
  },
  {
    path: 'about/bylaws',
    loadComponent: () =>
      import('./pages/about/view-bylaws/view-bylaws').then((m) => m.ViewBylawsComponent),
    data: {
      seo: {
        title: '교회정관',
        pageTitle: '교회정관 — 대한예수교장로회(합신)',
        description:
          '{{ORG_NAME}} 정관 전문입니다. 장·조·항·세목과 부칙, 개정 이력을 모두 열람하실 수 있으며 PDF 로도 내려받으실 수 있습니다.',
        path: '/about/bylaws',
        image: '/og/page/bylaws.png',
        keywords: ['교회 정관', '교회 규약', '대한예수교장로회 합신'],
      } satisfies PageSeo,
    },
  },
  {
    path: 'about/operation-policy',
    loadComponent: () =>
      import('./pages/about/view-operation-policy/view-operation-policy').then(
        (m) => m.ViewOperationPolicyComponent,
      ),
    data: {
      seo: {
        title: '운영세칙',
        pageTitle: '조직 및 운영세칙',
        description:
          '{{ORG_NAME}} 조직 및 운영세칙 전문입니다. 당회·교역자회·예배국·교육국·선교국 등 각 국과 부서의 세칙을 목차에서 바로 찾아보실 수 있습니다.',
        path: '/about/operation-policy',
        image: '/og/page/policy.png',
        keywords: ['교회 운영세칙', '교회 조직 규정', '당회', '선교국', '교육국'],
      } satisfies PageSeo,
    },
  },
  {
    path: 'about/org',
    loadComponent: () => import('./pages/about/view-org/view-org').then((m) => m.ViewOrgComponent),
    data: {
      seo: {
        title: '조직도',
        pageTitle: '교회 조직도',
        description: '{{ORG_NAME}} 교회조직도입니다. 당회와 각 국·부서의 구성을 한눈에 보실 수 있으며 PDF 로도 내려받으실 수 있습니다.',
        path: '/about/org',
        image: '/og/page/org.png',
        keywords: ['교회 조직도', '교회 부서'],
      } satisfies PageSeo,
    },
  },
  {
    path: 'services',
    loadComponent: () =>
      import('./pages/services/view-services/view-services').then((m) => m.ViewServicesComponent),
    data: {
      seo: {
        title: '예배안내',
        pageTitle: '예배안내 — 주일예배 9시·11시, 새벽기도 시간',
        description:
          '주일예배 1부 오전 9시·2부 오전 11시(세타팍 본당), 수요예배 오전 10시, 금요 마중물 예배 밤 9시, 새벽기도회 월~금 오전 5시 30분. 유치부·유초등부·청소년부·청년부 다음세대 예배도 안내합니다.',
        path: '/services',
        image: '/og/page/services.png',
        keywords: ['주일예배 시간', '새벽기도 시간', '수요예배', '금요예배', '청년부', '유초등부'],
        // 예배 시각(openingHoursSpecification)은 index.html @graph 의 교회 노드에 있다
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          url: 'https://{{DOMAIN}}/services',
          name: '예배안내 — {{ORG_NAME}}',
          inLanguage: 'ko-KR',
          isPartOf: { '@id': WEBSITE_ID },
          about: { '@id': CHURCH_ID },
        },
      } satisfies PageSeo,
    },
  },
  {
    path: 'news',
    loadComponent: () => import('./pages/news/view-news/view-news').then((m) => m.ViewNewsComponent),
    data: {
      seo: {
        title: '소식',
        pageTitle: '교회 소식·공지사항',
        description: '{{ORG_NAME}}의 최근 소식과 공지사항입니다. 예배 안내, 각 부서 행사, 임명과 공동의회 소식을 전해드립니다.',
        path: '/news',
        image: '/og/page/news.png',
        keywords: ['교회 소식', '교회 공지', '교회 행사'],
      } satisfies PageSeo,
    },
  },
  {
    // 소식 개별 페이지 — 구 사이트는 다이얼로그뿐이라 검색에 잡히지 않았다.
    path: 'news/:id',
    loadComponent: () =>
      import('./pages/news/view-news-detail/view-news-detail').then(
        (m) => m.ViewNewsDetailComponent,
      ),
    data: {
      seo: {
        title: '소식',
        description: '{{ORG_NAME}}의 소식입니다.',
        path: '/news',
        image: '/og/page/news.png',
        // 상세 기본값은 noindex — 글을 받아 오면 컴포넌트가 글별 SEO(index)로 덮는다.
        //   없는 주소(/news/abc)가 "목록과 같은 페이지"로 색인되지 않게 한다(교차 검증 지적).
        noindex: true,
      } satisfies PageSeo,
    },
  },

  {
    path: 'sermons',
    loadComponent: () =>
      import('./pages/sermons/view-sermons/view-sermons').then((m) => m.ViewSermonsComponent),
    data: {
      seo: {
        title: '주일 설교',
        pageTitle: '주일 설교 — {{LEADER_NAME}} 설교문·예배 영상',
        description:
          '{{ORG_NAME}} 주일 설교문을 글로 다시 읽습니다. 성경 본문과 예배 영상을 함께 보실 수 있습니다.',
        path: '/sermons',
        image: '/og/page/sermons.png',
        keywords: ['주일 설교', '설교문', '말레이시아 한인교회 설교'],
      } satisfies PageSeo,
    },
  },
  {
    // 설교 개별 페이지 — 주소는 포탈이 만든 slug (날짜-제목-숫자)
    path: 'sermons/:slug',
    loadComponent: () =>
      import('./pages/sermons/view-sermon-detail/view-sermon-detail').then(
        (m) => m.ViewSermonDetailComponent,
      ),
    data: {
      seo: {
        title: '주일 설교',
        description: '{{ORG_NAME}} 주일 설교입니다.',
        path: '/sermons',
        image: '/og/page/sermons.png',
        noindex: true,
      } satisfies PageSeo,
    },
  },

  {
    path: 'gallery',
    loadComponent: () =>
      import('./pages/gallery/view-gallery/view-gallery').then((m) => m.ViewGalleryComponent),
    data: {
      seo: {
        title: '갤러리',
        pageTitle: '갤러리 — 예배·행사·다음세대 사진',
        description:
          '{{ORG_NAME}} 갤러리 — 예배와 세례, 절기 행사, 다음세대와 교제의 순간을 앨범으로 모았습니다.',
        path: '/gallery',
        image: '/og/page/gallery.png',
        keywords: ['교회 갤러리', '교회 사진', '쿠알라룸푸르 한인교회 행사'],
      } satisfies PageSeo,
    },
  },
  {
    path: 'gallery/:id',
    loadComponent: () =>
      import('./pages/gallery/view-gallery-album/view-gallery-album').then(
        (m) => m.ViewGalleryAlbumComponent,
      ),
    data: {
      seo: {
        title: '갤러리',
        description: '{{ORG_NAME}} 갤러리 앨범입니다.',
        path: '/gallery',
        image: '/og/page/gallery.png',
        noindex: true,
      } satisfies PageSeo,
    },
  },

  // 서버 이전 안내 화면 — 운영 전환 시 필요하면 이 경로를 '' 로 바꿔 쓴다.
  {
    path: 'migration',
    loadComponent: () =>
      import('./pages/migration/view-migration/view-migration').then(
        (m) => m.ViewMigrationComponent,
      ),
    data: {
      seo: {
        title: '서버 이전 안내',
        description: '{{ORG_NAME}} 홈페이지를 새 서버로 옮기고 있습니다.',
        path: '/migration',
        noindex: true,
      } satisfies PageSeo,
    },
  },

  // 🔴 404 — 구 사이트는 잘못된 주소를 조용히 홈으로 보냈다(SEO 불리). 제대로 된 화면을 준다.
  {
    path: '**',
    loadComponent: () =>
      import('./pages/not-found/view-not-found/view-not-found').then(
        (m) => m.ViewNotFoundComponent,
      ),
    data: {
      seo: {
        title: '페이지를 찾을 수 없습니다',
        description: '요청하신 페이지를 찾을 수 없습니다.',
        path: '/404',
        noindex: true,
      } satisfies PageSeo,
    },
  },
];

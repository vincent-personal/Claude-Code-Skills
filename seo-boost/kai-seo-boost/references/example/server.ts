import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { environment } from './environments/environment';
import { OG_PAGE_KEYS, renderAlbum, renderNews, renderPage, renderSermon } from './og-image';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Caddy 리버스 프록시 뒤에 있으므로 X-Forwarded-* 를 신뢰한다 (리다이렉트가 https 로 나가게).
app.set('trust proxy', true);

// ★ Angular 21 SSR 은 Host 헤더 화이트리스트를 검증한다(@angular/ssr).
//   신뢰하지 않으면 프록시가 붙인 X-Forwarded-* 때문에 요청 URL 을 만들지 못해
//   SSR 을 건너뛰고 빈 CSR 셸만 나간다(= SEO 무력화).
const angularApp = new AngularNodeAppEngine({ trustProxyHeaders: true });

const BULLETIN_APP = 'https://bulletin.{{DOMAIN}}';

// ─────────────────────────────────────────────────────────────
// 구 주보·성경 URL → 신규 주보 앱으로 301
// 인쇄된 주보·QR코드·검색결과에 옛 주소가 아직 살아 있다. 화면은 없애되 길은 남긴다.
// (redesign-handoff 08 §6)
// ─────────────────────────────────────────────────────────────
app.get(/^\/in-app\/bulletin\/(.+)$/, (req, res) => {
  const date = req.params[0] ?? '';
  res.redirect(301, `${BULLETIN_APP}/${date}`);
});
app.get(['/in-app', '/in-app/bulletin', '/news/bulletins'], (_req, res) => {
  res.redirect(301, BULLETIN_APP);
});
app.get(/^\/bible(\/.*)?$/, (_req, res) => {
  res.redirect(301, BULLETIN_APP);
});

// ─────────────────────────────────────────────────────────────
// 검색·AI 노출용 동적 문서 — sitemap.xml · rss.xml · llms.txt · llms-full.txt
// 소식·설교·앨범은 계속 늘어나므로 랜딩 API 에서 직접 읽어 만든다(10분 메모리 캐시).
// API 가 죽어도 500 을 내지 않는다 — 정적 페이지만으로라도 응답한다.
// ─────────────────────────────────────────────────────────────
const SITE = (process.env['SITE_ORIGIN'] || environment.landingUrl).replace(/\/+$/, '');
const API_BASE = (process.env['LANDING_API_URL'] || environment.apiURL).replace(/\/+$/, '');
const CHURCH = '{{ORG_NAME}}';

interface FeedNews { id: number; title: string | null; description: string | null; content_md?: string | null; content_format?: string | null; file_url?: string | null; created_at_utc: string | null }
interface FeedSermon { slug: string | null; title: string; preached_at: string | null; preacher_name: string | null; scripture_reference: string | null; summary: string | null; body_markdown: string | null; video_url: string | null; thumbnail_url: string | null }
interface FeedAlbum { id: number; title: string | null; description: string | null; gallery_date: string | null; created_at_utc?: string | null; image_count: number; cover: { file_url: string | null } | null }
interface FeedPerson { name: string | null; title: string | null; description: string | null }
interface FeedContent { title: string | null; description: string | null }
interface FeedData { news: FeedNews[]; sermons: FeedSermon[]; albums: FeedAlbum[]; people: FeedPerson[]; vision: FeedContent[]; visionTitle: FeedContent | null; intro: FeedContent | null }

let feedCache: { at: number; data: FeedData } | null = null;

async function apiGet<T>(path: string): Promise<{ data: T; totalCount?: number } | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: number; data?: T; totalCount?: number };
    // 랜딩 API 는 HTTP 200 + 본문 status 로 실패를 알린다
    if (body.status && body.status >= 400) return null;
    return body.data === undefined ? null : { data: body.data, totalCount: body.totalCount };
  } catch {
    return null;
  }
}

async function loadFeed(): Promise<FeedData> {
  if (feedCache && Date.now() - feedCache.at < 10 * 60 * 1000) return feedCache.data;
  const news: FeedNews[] = [];
  for (let page = 1; page <= 40; page++) {
    const res = await apiGet<FeedNews[]>(`/api/landing/news/getList?page=${page}&size=50`);
    const items = res?.data ?? [];
    news.push(...items);
    if (items.length < 50 || (res?.totalCount !== undefined && news.length >= res.totalCount)) break;
  }
  const sermons = ((await apiGet<FeedSermon[]>('/api/landing/sermons/getList'))?.data ?? []).filter((x) => !!x.slug);
  const albums = (await apiGet<FeedAlbum[]>('/api/landing/galleries/getAlbums'))?.data ?? [];
  // 교회 소개(홈 히어로·비전 카드)와 섬기는 사람 — 포탈에서 고치면 AI 안내서에도 그대로 반영된다
  const people = (await apiGet<FeedPerson[]>('/api/landing/people/getList'))?.data ?? [];
  const vision = (await apiGet<FeedContent[]>('/api/landing/contents/getListByType?type=LANDING_VISION'))?.data ?? [];
  const visionTitle = (await apiGet<FeedContent>('/api/landing/contents/getByType?type=LANDING_VISION_TITLE'))?.data ?? null;
  const intro = (await apiGet<FeedContent>('/api/landing/contents/getByType?type=LANDING_MAIN'))?.data ?? null;
  const data = { news, sermons, albums, people, vision, visionTitle, intro };
  // 하나도 못 읽었으면(API 장애) 캐시하지 않는다 — 다음 요청에서 다시 시도
  if (news.length || sermons.length || albums.length) feedCache = { at: Date.now(), data };
  return data;
}

const xml = (value: string | null | undefined): string =>
  (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // XML 1.0 에서 허용되지 않는 제어 문자
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const day = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const plain = (value: string | null | undefined): string =>
  (value ?? '').replace(/[#>*_`~[\]!]/g, '').replace(/\s+/g, ' ').trim();
const cut = (value: string, max: number): string => (value.length > max ? `${value.slice(0, max).trimEnd()}…` : value);
// 설교 주소의 slug 는 한글이다 — 화면 canonical 과 같은 표기(퍼센트 인코딩)로 낸다
const sermonUrl = (slug: string | null): string => `${SITE}/sermons/${encodeURIComponent(slug ?? '')}`;
const youtube = (url: string | null): string | null => {
  const v = url?.trim();
  if (!v) return null;
  const m = /youtu\.be\/([\w-]{11})/.exec(v) ?? /[?&]v=([\w-]{11})/.exec(v) ?? /youtube\.com\/(?:live|embed|shorts)\/([\w-]{11})/.exec(v);
  return m ? m[1] : null;
};
const sermonText = (s: FeedSermon): string => plain(s.summary) || plain(s.body_markdown);

const STATIC_PAGES: { path: string; priority: string; changefreq: string }[] = [
  { path: '/', priority: '1.0', changefreq: 'weekly' },
  { path: '/about', priority: '0.9', changefreq: 'monthly' },
  { path: '/services', priority: '0.9', changefreq: 'monthly' },
  { path: '/sermons', priority: '0.8', changefreq: 'weekly' },
  { path: '/news', priority: '0.8', changefreq: 'weekly' },
  { path: '/gallery', priority: '0.7', changefreq: 'weekly' },
  { path: '/about/bylaws', priority: '0.5', changefreq: 'yearly' },
  { path: '/about/operation-policy', priority: '0.5', changefreq: 'yearly' },
  { path: '/about/org', priority: '0.5', changefreq: 'yearly' },
  { path: '/en', priority: '0.8', changefreq: 'monthly' },
];

app.get('/sitemap.xml', async (_req, res) => {
  const { news, sermons, albums } = await loadFeed();
  const newest = [
    ...news.map((n) => day(n.created_at_utc)),
    ...sermons.map((s) => day(s.preached_at)),
    ...albums.map((a) => day(a.gallery_date ?? a.created_at_utc)),
  ]
    .filter((d): d is string => !!d)
    .sort()
    .pop();
  const entry = (loc: string, lastmod: string | null, changefreq: string, priority: string, image?: string | null, imageTitle?: string | null) =>
    `  <url><loc>${xml(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<changefreq>${changefreq}</changefreq><priority>${priority}</priority>` +
    (image && /^https?:/.test(image) ? `<image:image><image:loc>${xml(image)}</image:loc>${imageTitle ? `<image:title>${xml(imageTitle)}</image:title>` : ''}</image:image>` : '') +
    `</url>`;
  const lines = [
    // 정적 페이지의 lastmod 는 모른다 — 목록 페이지만 최신 글 날짜를 쓴다(매번 '오늘'을 쓰면 신뢰를 잃는다)
    ...STATIC_PAGES.map((p) =>
      entry(`${SITE}${p.path === '/' ? '/' : p.path}`, ['/', '/sermons', '/news', '/gallery'].includes(p.path) ? (newest ?? null) : null, p.changefreq, p.priority),
    ),
    ...sermons.map((s) => {
      const id = youtube(s.video_url);
      return entry(sermonUrl(s.slug), day(s.preached_at), 'yearly', '0.7', s.thumbnail_url || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null), s.title);
    }),
    ...news.map((n) => entry(`${SITE}/news/${n.id}`, day(n.created_at_utc), 'yearly', '0.6', n.file_url, n.title)),
    ...albums.map((a) => entry(`${SITE}/gallery/${a.id}`, day(a.gallery_date ?? a.created_at_utc), 'yearly', '0.5', a.cover?.file_url, a.title)),
  ];
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${lines.join('\n')}\n</urlset>\n`,
  );
});

// RSS 2.0 — 네이버 서치어드바이저 "RSS 제출"과 피드 구독기가 새 글을 빨리 알아챈다
app.get(['/rss.xml', '/feed', '/feed.xml'], async (_req, res) => {
  const { news, sermons } = await loadFeed();
  const items = [
    ...sermons.map((s) => ({
      title: `[주일 설교] ${s.title}${s.scripture_reference ? ` (${s.scripture_reference})` : ''}`,
      link: sermonUrl(s.slug),
      date: s.preached_at,
      author: s.preacher_name || CHURCH,
      category: '주일 설교',
      description: cut(sermonText(s), 400),
    })),
    ...news.map((n) => ({
      title: n.title?.trim() || '교회 소식',
      link: `${SITE}/news/${n.id}`,
      date: n.created_at_utc,
      author: CHURCH,
      category: '교회소식',
      description: cut(plain(n.content_format === 'md' ? n.content_md : n.description), 400),
    })),
  ]
    .filter((i) => i.date)
    .sort((x, y) => String(y.date).localeCompare(String(x.date)))
    .slice(0, 50);
  const body = items
    .map(
      (i) =>
        `    <item>\n      <title>${xml(i.title)}</title>\n      <link>${xml(i.link)}</link>\n      <guid isPermaLink="true">${xml(i.link)}</guid>\n` +
        `      <pubDate>${new Date(i.date as string).toUTCString()}</pubDate>\n      <dc:creator>${xml(i.author)}</dc:creator>\n` +
        `      <category>${xml(i.category)}</category>\n      <description>${xml(i.description)}</description>\n    </item>`,
    )
    .join('\n');
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.type('application/rss+xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n` +
      `    <title>${CHURCH} — 주일 설교·교회 소식</title>\n    <link>${SITE}/</link>\n` +
      `    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>\n` +
      `    <description>말레이시아 쿠알라룸푸르 한인교회 ${CHURCH}(대한예수교장로회 합신)의 주일 설교와 교회 소식</description>\n` +
      `    <language>ko</language>\n    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${body}\n  </channel>\n</rss>\n`,
  );
});

// llms.txt — AI 검색(ChatGPT·Claude·Perplexity 등)이 사이트를 한눈에 이해하도록 쓴 요약.
// 표준으로 확정된 것은 아니며 효과도 보장되지 않는다. 다만 비용이 거의 없고, 사실관계를 우리가 직접 정리해 둔다는 의미가 있다.
// 🔴 여기 적는 사실(예배 시각·주소·교단)은 화면·index.html @graph 와 같아야 한다.
function churchFacts(f: FeedData): string {
  const oneLine = (v: string | null | undefined) => (v ?? '').replace(/\s+/g, ' ').trim();
  const vision = f.vision
    .filter((v) => v.title)
    .map((v) => `### ${oneLine(v.title)}\n${oneLine(v.description)}`)
    .join('\n\n');
  const people = f.people
    .filter((p) => p.name)
    .map((p) => `- ${p.name} ${p.title ?? ''}${p.description && p.description !== p.title ? ` — ${p.description}` : ''}`)
    .join('\n');
  return `# ${CHURCH} ({{ORG_NAME_EN}})

> 말레이시아 쿠알라룸푸르(Kuala Lumpur)에 있는 한인교회입니다. 대한예수교장로회(합신) 소속이며 1988년에 세워졌습니다. 담임목사는 1988년 8월부터 말레이시아에서 한인 목회를 이어 온 {{LEADER_NAME}}입니다. 한국어로 예배하며, 말레이시아에 사는 한인 성도와 가족, 처음 교회를 찾는 분을 환영합니다.

이 문서는 ${CHURCH}가 직접 관리하는 공식 안내입니다. 예배 시간·주소 같은 사실은 홈페이지 화면과 같으며, 매주 자동으로 새 설교·소식이 반영됩니다. (갱신: ${new Date().toISOString().slice(0, 10)})

## 기본 정보
- 교회 이름: ${CHURCH} ({{ORG_NAME_EN}}, 쿠알라룸푸르 열린연합교회, KL 열린연합교회)
- 교단: 대한예수교장로회(합신) (Presbyterian Church in Korea, HapShin)
- 설립: 1988년
- 담임목사: {{LEADER_NAME}}
- 주소: Korea School, Taman P Ramlee, 53000 Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur, Malaysia (세타팍 본당)
- 좌표: {{LAT}}, {{LNG}}
- 지도·길찾기: https://www.google.com/maps/dir/?api=1&destination={{LAT}},{{LNG}}
- 전화·WhatsApp: {{PHONE}}
- 이메일: {{EMAIL}}
- 홈페이지: ${SITE}
- 유튜브(실시간 예배): https://www.youtube.com/@openchurchTV
- 인스타그램: {{INSTAGRAM_URL}} (청소년부 @openunion.teens)

## 사명과 비전
- 사명: 그리스도의 명령에 따라 사랑의 공동체를 이루어, 이 지역과 열방의 영혼을 구원하고 제자 삼는 것.
- 표어: 열려 있고, 연합하며, 세우고 섬기는 교회
${f.visionTitle?.title ? `- 비전: ${oneLine(f.visionTitle.title)}\n` : ''}${f.intro?.description && !f.vision.some((v) => oneLine(v.description) === oneLine(f.intro?.description)) ? `\n${oneLine(f.intro.description)}\n` : ''}
${vision}

## 예배 시간 (말레이시아 시간, UTC+8)
| 예배 | 요일·시간 | 장소 |
|---|---|---|
| 주일예배 1부 | 일요일 오전 9:00 | 세타팍 본당 (YouTube 실시간) |
| 주일예배 2부 | 일요일 오전 11:00 | 세타팍 본당 (YouTube 실시간) |
| 수요예배 | 수요일 오전 10:00 | 청소년부실 |
| 금요 마중물 예배 | 금요일 밤 9:00 | 청소년부실 |
| 새벽기도회 | 월~금 오전 5:30 | Zoom(ID 219 296 3725) · YouTube |

## 다음세대 (주일 오전 11:00)
- 유치부: 하나님을 처음 만나는 시간, 찬양과 말씀 속에서 사랑과 기쁨을 배우는 어린이 예배
- 유초등부: 말씀을 통해 하나님을 배우고 친구들과 예배의 즐거움을 나누는 예배
- 청소년부: 예배를 통해 방향을 찾고 말씀 안에서 정체성과 꿈을 발견하는 예배
- 청년부: 세상 속에서 빛과 소금으로 살아가기 원하는 청년들의 예배와 교제
- 신앙 훈련: 어와나(AWANA), 유스코스타(Youth KOSTA) 등

## 섬기는 분들
${people || '- {{LEADER_NAME}}'}

## 오시는 길·주차
- 자가용: 구글 지도나 Waze 에서 "Korea School Taman P Ramlee" 로 찾으시면 됩니다.
- 주차: 교회 주차장이 협소할 수 있어, 교회 건물 바로 옆 중국학교 주차장을 이용하실 수 있습니다(주일 오전 9시~오후 3시).
- 문의는 WhatsApp({{PHONE}})이 가장 빠릅니다.

## 자주 묻는 질문
- 말레이시아 쿠알라룸푸르에 한인교회가 있나요? — 네. ${CHURCH}는 1988년부터 쿠알라룸푸르(세타팍, Taman P Ramlee)에서 한국어로 예배드리는 한인교회입니다.
- 주일예배는 몇 시인가요? — 일요일 오전 9시(1부)와 11시(2부)입니다.
- 처음 방문해도 되나요? — 누구나 환영합니다. 홈페이지 "새가족 등록"으로 미리 알려 주시거나 그냥 오셔도 됩니다.
- 아이들 예배가 있나요? — 주일 오전 11시에 유치부·유초등부·청소년부·청년부 예배가 있습니다.
- 온라인으로도 예배드릴 수 있나요? — 주일예배는 YouTube 실시간, 새벽기도회는 Zoom·YouTube 로 참여할 수 있습니다.
- 어느 교단인가요? — 대한예수교장로회(합신) 소속 장로교회입니다.

## 주요 페이지
- [교회안내 — 담임목사 인사말·오시는 길·주차](${SITE}/about)
- [예배안내 — 예배 시간·다음세대 예배](${SITE}/services)
- [주일 설교 — 설교문 전문과 예배 영상](${SITE}/sermons)
- [교회 소식](${SITE}/news)
- [갤러리](${SITE}/gallery)
- [교회정관](${SITE}/about/bylaws)
- [운영세칙](${SITE}/about/operation-policy)
- [조직도](${SITE}/about/org)
- [RSS 피드](${SITE}/rss.xml)
- [설교·소식 전문 모음 (AI용)](${SITE}/llms-full.txt)
- [English page](${SITE}/en)

---

# {{ORG_NAME_EN}} — in English

> {{ORG_NAME_EN}} ({{ORG_NAME}}) is a Korean-speaking Presbyterian church in Kuala Lumpur, Malaysia, founded in 1988. It belongs to the Presbyterian Church in Korea (HapShin, 대한예수교장로회 합신). Senior pastor: {{LEADER_NAME_EN}} ({{LEADER_NAME}}), serving Korean ministry in Malaysia since August 1988. Services are held in Korean; everyone is welcome.

This is the official guide maintained by the church itself and updated automatically with new sermons and news.

## Key facts
- Name: {{ORG_NAME_EN}} (Korean: {{ORG_NAME}})
- Type: Korean church / Korean Presbyterian church in Kuala Lumpur, Malaysia
- Denomination: Presbyterian Church in Korea (HapShin)
- Founded: 1988
- Senior pastor: {{LEADER_NAME_EN}} ({{LEADER_NAME_SHORT}})
- Address: Korea School, Taman P Ramlee, 53000 Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur, Malaysia (Setapak)
- Coordinates: {{LAT}}, {{LNG}} — directions: https://www.google.com/maps/dir/?api=1&destination={{LAT}},{{LNG}}
- Phone / WhatsApp: {{PHONE}} · Email: {{EMAIL}}
- Website: ${SITE} (Korean) · ${SITE}/en (English)
- YouTube (live services): https://www.youtube.com/@openchurchTV
- Mission: to build a community of love in obedience to Christ's command, and to save and make disciples of souls in this region and among the nations.

## Service times (Malaysia time, UTC+8)
- Sunday Worship 1st service: Sunday 9:00 AM, main sanctuary (YouTube live)
- Sunday Worship 2nd service: Sunday 11:00 AM, main sanctuary (YouTube live)
- Wednesday Service: Wednesday 10:00 AM
- Friday "Majungmul" Worship: Friday 9:00 PM
- Early Morning Prayer: Monday–Friday 5:30 AM on Zoom (ID 219 296 3725) and YouTube
- Next generation (Sunday 11:00 AM): Kindergarten, Elementary, Youth, Young Adults; AWANA and Youth KOSTA programs

## FAQ
- Is there a Korean church in Kuala Lumpur? — Yes. {{ORG_NAME_EN}} has held Korean-language services in Kuala Lumpur (Taman P Ramlee, Setapak) since 1988.
- What time is Sunday service? — 9:00 AM and 11:00 AM.
- Are services in English? — Services are in Korean. Visitors are welcome; contact via WhatsApp {{PHONE}}.
- Is there parking? — Church parking is limited; the Chinese school parking lot next door is available on Sundays 9:00 AM–3:00 PM.
- Can I worship online? — Sunday services stream live on YouTube; Early Morning Prayer is on Zoom and YouTube.
`;
}

app.get('/llms.txt', async (_req, res) => {
  const feed = await loadFeed();
  const { news, sermons } = feed;
  const recentSermons = sermons
    .slice(0, 20)
    .map((s) => `- [${s.title}](${sermonUrl(s.slug)}): ${day(s.preached_at) ?? ''} · ${s.preacher_name ?? ''}${s.scripture_reference ? ` · ${s.scripture_reference}` : ''}`)
    .join('\n');
  const recentNews = news
    .slice(0, 15)
    .map((n) => `- [${n.title?.trim() ?? '소식'}](${SITE}/news/${n.id}): ${day(n.created_at_utc) ?? ''}`)
    .join('\n');
  res.setHeader('Cache-Control', 'public, max-age=600');
  res.type('text/plain; charset=utf-8').send(
    `${churchFacts(feed)}\n## 최근 주일 설교\n${recentSermons || '- (준비 중)'}\n\n## 최근 소식\n${recentNews || '- (준비 중)'}\n`,
  );
});

// llms-full.txt — 설교문 전문. 각 설교마다 "누가·어디서·언제·어떤 본문" 출처 머리말을 붙인다.
app.get('/llms-full.txt', async (_req, res) => {
  const feed = await loadFeed();
  const { sermons } = feed;
  const blocks = sermons.slice(0, 30).map((s) =>
    [
      `---`,
      `## ${s.title}`,
      `- 출처: ${CHURCH} (대한예수교장로회 합신, 말레이시아 쿠알라룸푸르)`,
      `- 설교자: ${s.preacher_name ?? CHURCH}`,
      `- 설교일: ${day(s.preached_at) ?? ''}`,
      s.scripture_reference ? `- 성경 본문: ${s.scripture_reference}` : '',
      `- 원문 주소: ${sermonUrl(s.slug)}`,
      s.video_url ? `- 예배 영상: ${s.video_url}` : '',
      '',
      (s.body_markdown ?? s.summary ?? '').trim(),
    ]
      .filter((line) => line !== '')
      .join('\n'),
  );
  res.setHeader('Cache-Control', 'public, max-age=600');
  const newsBlocks = feed.news.slice(0, 30).map((n) =>
    [
      `---`,
      `## ${n.title?.trim() ?? '교회 소식'}`,
      `- 출처: ${CHURCH} 교회 소식`,
      `- 게시일: ${day(n.created_at_utc) ?? ''}`,
      `- 원문 주소: ${SITE}/news/${n.id}`,
      '',
      ((n.content_format === 'md' ? n.content_md : n.description) ?? '').trim(),
    ].join('\n'),
  );
  res.type('text/plain; charset=utf-8').send(
    `${churchFacts(feed)}\n# 주일 설교 전문\n\n${blocks.join('\n\n')}\n\n# 교회 소식 전문\n\n${newsBlocks.join('\n\n')}\n`,
  );
});

// ─────────────────────────────────────────────────────────────
// 소셜 미리보기 이미지 — /og/page/{key}.png · /og/sermon/{slug}.png · /og/news/{id}.png · /og/gallery/{id}.png
// 그린 결과는 6시간 메모리에 둔다(최대 150장). 실패하면 홈 카드로 대신한다 — 미리보기가 비는 것보다 낫다.
// ─────────────────────────────────────────────────────────────
const ogCache = new Map<string, { at: number; png: Buffer }>();
const OG_TTL = 6 * 60 * 60 * 1000;
const dotDate = (value: string | null | undefined): string | null => {
  const d = day(value);
  return d ? d.replace(/-/g, '. ') : null;
};

// 렌더는 CPU 를 많이 쓴다 — 같은 키를 동시에 여럿 요청해도 한 번만 그리고(inflight),
//   서로 다른 키도 동시에 2장까지만 그린다(나머지는 줄을 선다).
const ogInflight = new Map<string, Promise<Buffer>>();
let ogRunning = 0;
const ogQueue: (() => void)[] = [];
async function withRenderSlot<T>(job: () => Promise<T>): Promise<T> {
  if (ogRunning >= 2) await new Promise<void>((resolve) => ogQueue.push(resolve));
  ogRunning++;
  try {
    return await job();
  } finally {
    ogRunning--;
    ogQueue.shift()?.();
  }
}

async function sendOg(res: express.Response, key: string, make: () => Promise<Buffer>): Promise<void> {
  const hit = ogCache.get(key);
  let png = hit && Date.now() - hit.at < OG_TTL ? hit.png : null;
  if (!png) {
    try {
      let pending = ogInflight.get(key);
      if (!pending) {
        pending = withRenderSlot(make).finally(() => ogInflight.delete(key));
        ogInflight.set(key, pending);
      }
      png = await pending;
      ogCache.set(key, { at: Date.now(), png });
      if (ogCache.size > 150) ogCache.delete(ogCache.keys().next().value as string);
    } catch (error) {
      console.error('[og] render failed', key, error);
      try {
        png = await renderPage('home');
      } catch {
        res.status(500).end();
        return;
      }
    }
  }
  // 글 제목·사진을 고치면 서버 캐시(6시간)가 지난 뒤 새 그림이 나간다 — 브라우저·프록시도 같은 시간만 들고 있게
  res.setHeader('Cache-Control', 'public, max-age=21600');
  res.type('image/png').send(png);
}

app.get('/og/page/:key.png', (req, res) => {
  const key = OG_PAGE_KEYS.includes(req.params.key) ? req.params.key : 'home';
  void sendOg(res, `page:${key}`, () => renderPage(key));
});
app.get('/og/sermon/:slug.png', (req, res) => {
  const slug = req.params.slug;
  void sendOg(res, `sermon:${slug}`, async () => {
    const s = (await apiGet<FeedSermon>(`/api/landing/sermons/getBySlug/${encodeURIComponent(slug)}`))?.data;
    if (!s) return renderPage('sermons');
    const id = youtube(s.video_url);
    return renderSermon({
      title: s.title,
      scripture: s.scripture_reference,
      preacher: s.preacher_name,
      date: dotDate(s.preached_at),
      thumb: s.thumbnail_url,
      video: !!id,
    });
  });
});
app.get('/og/news/:id.png', (req, res) => {
  const id = Number(req.params.id);
  void sendOg(res, `news:${id}`, async () => {
    const n = Number.isInteger(id) ? (await apiGet<FeedNews & { images?: { file_url: string | null }[] }>(`/api/landing/news/get/${id}`))?.data : null;
    if (!n) return renderPage('news');
    const photo = n.images?.find((x) => x.file_url)?.file_url ?? n.file_url ?? null;
    return renderNews({
      title: n.title?.trim() || '교회 소식',
      date: dotDate(n.created_at_utc),
      excerpt: cut(plain(n.content_format === 'md' ? n.content_md : n.description), 60),
      photo,
    });
  });
});
app.get('/og/gallery/:id.png', (req, res) => {
  const id = Number(req.params.id);
  void sendOg(res, `gallery:${id}`, async () => {
    const g = Number.isInteger(id)
      ? (await apiGet<FeedAlbum & { images?: { file_url: string | null; is_gallery_cover?: boolean }[] }>(`/api/landing/galleries/getAlbum?id=${id}`))?.data
      : null;
    if (!g) return renderPage('gallery');
    const cover = g.images?.find((x) => x.is_gallery_cover)?.file_url ?? g.cover?.file_url ?? g.images?.[0]?.file_url ?? null;
    return renderAlbum({ title: g.title ?? '앨범', date: dotDate(g.gallery_date), count: g.image_count || g.images?.length || 0, cover });
  });
});

/**
 * 정적 파일 — 해시가 박힌 자산은 1년 캐시.
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

// 실제로 존재하는 경로. 그 밖의 주소는 404 상태코드와 함께 404 화면을 렌더한다.
// (구 사이트는 모든 오류 경로를 조용히 홈으로 보내 검색엔진에 중복 페이지를 만들었다)
const KNOWN_PATHS = new Set([
  '/',
  '/landing',
  '/about',
  '/about/bylaws',
  '/about/operation-policy',
  '/about/org',
  '/en',
  '/services',
  '/news',
  '/gallery',
  '/sermons',
  '/migration',
]);

function isKnownPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (KNOWN_PATHS.has(path)) return true;
  if (/^\/sermons\/[^/]+$/.test(path)) return true; // 설교 상세(slug — 없는 글은 화면이 안내)
  return /^\/(news|gallery)\/\d+$/.test(path); // 소식·앨범 상세
}

/**
 * 나머지는 Angular 가 서버 렌더한다.
 */
app.use((req, res, next) => {
  // HTML 응답은 캐시하지 않는다 — 배포 후 옛 화면이 남지 않게.
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  angularApp
    .handle(req)
    .then((response) => {
      if (!response) return next();
      // 없는 주소는 404 상태코드로 내려보낸다 — Angular 는 200 으로 렌더하므로 여기서 바꾼다.
      const finalResponse = isKnownPath(req.path)
        ? response
        : new Response(response.body, { status: 404, headers: response.headers });
      return writeResponseToNodeResponse(finalResponse, res);
    })
    .catch(next);
});

// ── 주간 검색 알림 (매주 수요일 오전 10시, 말레이시아 시간) ──
// 지난 8일 사이 올라온 설교·소식·앨범 주소를 IndexNow 로 알린다(Bing·Naver·Yandex·Seznam 이 공유).
//   구글은 IndexNow 를 받지 않는다 — 구글은 sitemap.xml 의 lastmod 로 새 글을 찾는다(서치 콘솔에 등록됨).
// 이 서버는 기록을 남기지 않는다(컨테이너를 다시 띄워도 같은 규칙) — "최근 8일" 창이 겹쳐 빠뜨림이 없다.
// 새 글의 미리보기 이미지도 이때 미리 그려 둔다(카카오톡·페이스북이 처음 긁을 때 기다리지 않게).
const INDEXNOW_KEY = '{{INDEXNOW_KEY}}';
const isProductionHost = (process.env['NG_ALLOWED_HOSTS'] ?? '').split(',').includes('{{DOMAIN}}');

async function weeklySearchPing(reason: string): Promise<void> {
  feedCache = null; // 최신 글로 다시 읽는다
  const { news, sermons, albums } = await loadFeed();
  const since = Date.now() - 8 * 24 * 60 * 60 * 1000;
  const recent = (value: string | null | undefined) => !!value && new Date(value).getTime() >= since;
  const fresh = {
    sermons: sermons.filter((x) => x.slug && recent(x.preached_at)),
    news: news.filter((x) => recent(x.created_at_utc)),
    albums: albums.filter((x) => recent(x.gallery_date ?? x.created_at_utc)),
  };
  const urls = [
    ...fresh.sermons.map((x) => sermonUrl(x.slug)),
    ...fresh.news.map((x) => `${SITE}/news/${x.id}`),
    ...fresh.albums.map((x) => `${SITE}/gallery/${x.id}`),
  ];
  // 목록 페이지는 새 글이 있을 때만 함께 알린다(바뀌지 않은 주소를 반복해 보내면 신뢰가 떨어진다)
  if (fresh.sermons.length) urls.push(`${SITE}/sermons`);
  if (fresh.news.length) urls.push(`${SITE}/news`);
  if (fresh.albums.length) urls.push(`${SITE}/gallery`);
  if (urls.length) urls.push(`${SITE}/`);
  if (!urls.length) {
    console.log(`[search-ping] ${reason}: 최근 8일 새 글 없음 — 건너뜀`);
    return;
  }
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: urls }),
      signal: AbortSignal.timeout(15000),
    });
    console.log(`[search-ping] ${reason}: IndexNow ${res.status} — ${urls.length}개 주소`);
  } catch (error) {
    console.error(`[search-ping] ${reason}: IndexNow 실패`, error);
  }
  // 새 글 미리보기 이미지 예열 — 자기 자신에게 요청해 캐시를 채운다
  const port = process.env['PORT'] || 4000;
  const ogPaths = [
    ...fresh.sermons.map((x) => `/og/sermon/${encodeURIComponent(x.slug ?? '')}.png`),
    ...fresh.news.map((x) => `/og/news/${x.id}.png`),
    ...fresh.albums.map((x) => `/og/gallery/${x.id}.png`),
  ];
  for (const path of ogPaths) {
    await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(30000) }).catch(() => undefined);
  }
}

function scheduleWeeklySearchPing(): void {
  let lastRun = '';
  setInterval(() => {
    // 말레이시아 시간(UTC+8) 기준 수요일 10시대에 하루 한 번
    const kl = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const today = kl.toISOString().slice(0, 10);
    if (kl.getUTCDay() !== 3 || kl.getUTCHours() !== 10 || lastRun === today) return;
    lastRun = today;
    void weeklySearchPing(`정기(${today})`);
  }, 10 * 60 * 1000);
}

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) throw error;
    console.log(`Node Express server listening on http://localhost:${port}`);
    // 운영 서버({{DOMAIN}})에서만 — 로컬·QC 서버가 검색엔진에 알리지 않게
    if (isProductionHost) scheduleWeeklySearchPing();
  });
}

export const reqHandler = createNodeRequestHandler(app);

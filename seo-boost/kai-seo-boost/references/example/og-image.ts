// 소셜 미리보기(OG) 이미지 — 서버가 페이지·글마다 1200×630 PNG 를 그린다.
// satori(HTML 모양 → SVG) + resvg(SVG → PNG, wasm). 교회 로고·실제 사진·사이트 색을 쓴다.
// 글꼴·로고·배경 사진·wasm 은 og-assets/ 에 있다(도커 이미지에 함께 복사 — Dockerfile).
import satori from 'satori';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const W = 1200;
const H = 630;
const C = {
  accent: '#1F4D3A',
  accentDeep: '#122E23',
  gold: '#D8C79A',
  goldText: '#866B3C',
  paper: '#F7F3EC',
  ink: '#211E19',
  muted: '#6B6358',
};

// dist/<앱>/server → 앱 루트의 og-assets (로컬·도커 모두 같은 상대 위치)
function assetsDir(): string {
  const candidates = [
    join(import.meta.dirname, '../../../og-assets'),
    join(process.cwd(), 'og-assets'),
  ];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0];
}

interface Assets {
  fonts: { name: string; data: Buffer; weight: 400 | 600 | 700 | 800; style: 'normal' }[];
  logo: string;
  photos: Record<string, string>;
}
let assetsPromise: Promise<Assets> | null = null;

async function loadAssets(): Promise<Assets> {
  const dir = assetsDir();
  const font = (file: string) => readFile(join(dir, 'fonts', file));
  await initWasm(await readFile(join(dir, 'resvg.wasm')));
  const photo = async (name: string) => `data:image/jpeg;base64,${(await readFile(join(dir, 'photos', `${name}.jpg`))).toString('base64')}`;
  return {
    fonts: [
      { name: 'Myeongjo', data: await font('NanumMyeongjo-ExtraBold.ttf'), weight: 800, style: 'normal' },
      { name: 'Myeongjo', data: await font('NanumMyeongjo-Bold.ttf'), weight: 700, style: 'normal' },
      { name: 'Sans', data: await font('NotoSansKR-400.ttf'), weight: 400, style: 'normal' },
      { name: 'Sans', data: await font('NotoSansKR-600.ttf'), weight: 600, style: 'normal' },
      { name: 'Sans', data: await font('NotoSansKR-700.ttf'), weight: 700, style: 'normal' },
    ],
    logo: `data:image/png;base64,${(await readFile(join(dir, 'logo.png'))).toString('base64')}`,
    photos: {
      worship: await photo('church-life-1'),
      fellowship: await photo('nextgen-young-adults'),
      nextgen: await photo('nextgen-youth'),
      kids: await photo('nextgen-kids'),
      cross: await photo('morning-service'),
    },
  };
}
function assets(): Promise<Assets> {
  // 실패하면 다음 요청에서 다시 시도한다
  assetsPromise ??= loadAssets().catch((error) => {
    assetsPromise = null;
    throw error;
  });
  return assetsPromise;
}

// ── 아주 작은 JSX 대용 ──
type Node = { type: string; props: Record<string, unknown> };
type Child = Node | string | null | undefined | false;
const h = (type: string, style: Record<string, unknown>, ...children: Child[]): Node => {
  const kids = children.filter((c): c is Node | string => !!c);
  return { type, props: { style: { display: 'flex', ...style }, children: kids.length === 1 ? kids[0] : kids } };
};
const img = (src: string, style: Record<string, unknown>): Node => ({ type: 'img', props: { src, style } });
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

// ── 공통 조각 ──
function brand(logo: string, dark: boolean): Node {
  return h(
    'div',
    { alignItems: 'center', gap: 18 },
    img(logo, { width: 64, height: 64, borderRadius: 12 }),
    h(
      'div',
      { flexDirection: 'column' },
      h('div', { fontFamily: 'Myeongjo', fontWeight: 800, fontSize: 30, color: dark ? '#fff' : C.ink, letterSpacing: -0.5 }, '{{ORG_NAME}}'),
      h('div', { fontFamily: 'Sans', fontWeight: 600, fontSize: 17, color: dark ? C.gold : C.goldText, letterSpacing: 3, marginTop: 2 }, 'KUALA LUMPUR · 한인교회'),
    ),
  );
}
function kicker(text: string, color: string): Node {
  return h(
    'div',
    { alignItems: 'center', gap: 14, fontFamily: 'Sans', fontWeight: 700, fontSize: 22, letterSpacing: 4, color },
    h('div', { width: 40, height: 2, backgroundColor: color }),
    text,
  );
}
function titleSize(text: string, big: number): number {
  if (text.length <= 10) return big;
  if (text.length <= 18) return big - 8;
  if (text.length <= 28) return big - 16;
  return big - 22;
}

// ── 사진 카드 — 정적 페이지·사진 있는 소식·앨범 ──
export interface PhotoCard {
  photo: string; // data URI
  kicker: string;
  title: string;
  subtitle?: string;
  footer?: string;
  badge?: string;
}
function photoCard(a: Assets, card: PhotoCard): Node {
  const title = clip(card.title, 44);
  return h(
    'div',
    { width: W, height: H, position: 'relative', backgroundColor: C.accentDeep },
    img(card.photo, { position: 'absolute', left: 0, top: 0, width: W, height: H, objectFit: 'cover' }),
    h('div', {
      position: 'absolute', left: 0, top: 0, width: W, height: H,
      backgroundImage: 'linear-gradient(90deg, rgba(14,38,29,0.96) 0%, rgba(14,38,29,0.86) 48%, rgba(14,38,29,0.30) 100%)',
    }),
    h('div', { position: 'absolute', left: 0, top: 0, width: 10, height: H, backgroundColor: C.gold }),
    card.badge
      ? h('div', {
          position: 'absolute', right: 56, top: 56, padding: '10px 22px', borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.92)', color: C.accent, fontFamily: 'Sans', fontWeight: 700, fontSize: 22,
        }, card.badge)
      : null,
    h(
      'div',
      { position: 'absolute', left: 76, top: 60, right: 76, bottom: 54, flexDirection: 'column', justifyContent: 'space-between' },
      brand(a.logo, true),
      h(
        'div',
        { flexDirection: 'column', maxWidth: 820 },
        kicker(card.kicker, C.gold),
        h('div', { marginTop: 18, fontFamily: 'Myeongjo', fontWeight: 800, fontSize: titleSize(title, 76), lineHeight: 1.22, color: '#fff', letterSpacing: -1, wordBreak: 'keep-all' }, title),
        card.subtitle
          ? h('div', { marginTop: 18, fontFamily: 'Sans', fontWeight: 400, fontSize: 27, lineHeight: 1.5, color: 'rgba(255,255,255,0.86)', wordBreak: 'keep-all' }, clip(card.subtitle, 64))
          : null,
      ),
      h('div', { fontFamily: 'Sans', fontWeight: 600, fontSize: 21, color: 'rgba(255,255,255,0.72)' }, card.footer ?? '{{DOMAIN}}'),
    ),
  );
}

// ── 종이 카드 — 설교·글만 있는 소식·정관 같은 문서 ──
export interface PaperCard {
  kicker: string;
  eyebrow?: string; // 설교의 성경 본문처럼 제목 위 강조
  title: string;
  subtitle?: string;
  footer?: string;
  side?: string | null; // 오른쪽 사진(설교 영상 썸네일 등) data URI
  play?: boolean;
}
function paperCard(a: Assets, card: PaperCard): Node {
  const side = !!card.side;
  const title = clip(card.title, side ? 40 : 52);
  return h(
    'div',
    { width: W, height: H, position: 'relative', backgroundColor: C.paper },
    // 은은한 원 장식 — 기존 og 이미지의 결을 잇는다
    h('div', { position: 'absolute', left: -140, top: -180, width: 520, height: 520, borderRadius: 999, backgroundColor: 'rgba(31,77,58,0.06)' }),
    h('div', { position: 'absolute', right: side ? 360 : -120, bottom: -240, width: 560, height: 560, borderRadius: 999, backgroundColor: 'rgba(216,199,154,0.28)' }),
    h('div', { position: 'absolute', left: 0, top: 0, width: 10, height: H, backgroundColor: C.accent }),
    side
      ? h(
          'div',
          { position: 'absolute', right: 0, top: 0, width: 430, height: H, overflow: 'hidden' },
          img(card.side as string, { width: 430, height: H, objectFit: 'cover' }),
          h('div', { position: 'absolute', left: 0, top: 0, width: 430, height: H, backgroundImage: 'linear-gradient(90deg, rgba(247,243,236,1) 0%, rgba(247,243,236,0) 26%, rgba(18,46,35,0.35) 100%)' }),
          card.play
            ? h('div', {
                position: 'absolute', left: 165, top: 265, width: 100, height: 100, borderRadius: 999,
                backgroundColor: 'rgba(31,77,58,0.92)', alignItems: 'center', justifyContent: 'center',
              }, h('div', { width: 0, height: 0, marginLeft: 8, borderTop: '20px solid transparent', borderBottom: '20px solid transparent', borderLeft: `32px solid ${C.gold}` }))
            : null,
        )
      : null,
    h(
      'div',
      { position: 'absolute', left: 76, top: 60, right: side ? 480 : 90, bottom: 54, flexDirection: 'column', justifyContent: 'space-between' },
      brand(a.logo, false),
      h(
        'div',
        { flexDirection: 'column' },
        kicker(card.kicker, C.goldText),
        card.eyebrow
          ? h('div', { marginTop: 18, fontFamily: 'Myeongjo', fontWeight: 700, fontSize: 30, color: C.accent }, clip(card.eyebrow, 30))
          : null,
        h('div', { marginTop: card.eyebrow ? 8 : 18, fontFamily: 'Myeongjo', fontWeight: 800, fontSize: titleSize(title, side ? 66 : 74), lineHeight: 1.24, color: C.ink, letterSpacing: -1, wordBreak: 'keep-all' }, title),
        card.subtitle
          ? h('div', { marginTop: 16, fontFamily: 'Sans', fontWeight: 400, fontSize: 25, lineHeight: 1.5, color: C.muted, wordBreak: 'keep-all' }, clip(card.subtitle, side ? 48 : 70))
          : null,
      ),
      h('div', { fontFamily: 'Sans', fontWeight: 600, fontSize: 21, color: C.muted }, card.footer ?? '{{DOMAIN}}'),
    ),
  );
}

async function render(node: Node): Promise<Buffer> {
  const a = await assets();
  const svg = await satori(node as never, { width: W, height: H, fonts: a.fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  return Buffer.from(png);
}

// ── 바깥 그림(글 사진·유튜브 썸네일)을 data URI 로 — satori 는 jpeg·png 만 읽는다 ──
// 미리보기 사진은 우리 CDN·스토리지·유튜브 썸네일에서만 받는다 — DB 에 엉뚱한 주소(내부망 등)가
//   들어가도 서버가 그곳으로 요청을 보내지 않게(SSRF 방지, 교차 검증 지적).
const IMAGE_HOSTS = [/^{{CDN_HOST_REGEX}}$/, /\.your-objectstorage\.com$/, /^i\.ytimg\.com$/, /^img\.youtube\.com$/];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export async function fetchImage(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !IMAGE_HOSTS.some((re) => re.test(parsed.hostname))) return null;
  try {
    const res = await fetch(parsed, { signal: AbortSignal.timeout(6000), redirect: 'error' });
    if (!res.ok) return null;
    if (Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) return null;
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim();
    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) return null;
    return `data:${type === 'image/jpg' ? 'image/jpeg' : type};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

// ── 정적 페이지 카드 ──
type PhotoKey = keyof Assets['photos'];
const PAGES: Record<string, { photo?: PhotoKey; kicker: string; title: string; subtitle: string; footer?: string }> = {
  home: { photo: 'worship', kicker: 'WELCOME', title: '말레이시아 KL 한인교회', subtitle: '열려 있고, 연합하며, 세우고 섬기는 교회', footer: '주일예배 오전 9시 · 11시  ·  {{DOMAIN}}' },
  about: { photo: 'fellowship', kicker: 'ABOUT US', title: '교회안내', subtitle: '담임목사 인사말 · 오시는 길 · 주차 안내', footer: 'Korea School, Taman P Ramlee, Kuala Lumpur' },
  services: { photo: 'cross', kicker: 'WORSHIP', title: '예배안내', subtitle: '주일 9시·11시 · 수요 10시 · 금요 마중물 21시 · 새벽 5시 30분', footer: '다음세대 예배 · {{DOMAIN}}' },
  sermons: { photo: 'worship', kicker: 'SERMONS', title: '주일 설교', subtitle: '{{LEADER_NAME}} · 설교문 전문과 예배 영상', footer: '매주 새 설교 · {{DOMAIN}}/sermons' },
  news: { photo: 'kids', kicker: 'NEWS', title: '교회 소식', subtitle: '예배·행사·부서 소식과 공지사항', footer: '{{DOMAIN}}/news' },
  gallery: { photo: 'nextgen', kicker: 'GALLERY', title: '갤러리', subtitle: '예배와 절기, 다음세대와 교제의 순간', footer: '{{DOMAIN}}/gallery' },
  bylaws: { kicker: 'BYLAWS', title: '교회정관', subtitle: '대한예수교장로회(합신) {{ORG_NAME}} 정관 전문', footer: '{{DOMAIN}}/about/bylaws' },
  policy: { kicker: 'OPERATING POLICY', title: '조직 및 운영세칙', subtitle: '당회·교역자회와 각 국·부서의 운영 규정', footer: '{{DOMAIN}}/about/operation-policy' },
  org: { kicker: 'ORGANIZATION', title: '교회 조직도', subtitle: '당회와 각 국·부서 구성을 한눈에', footer: '{{DOMAIN}}/about/org' },
};
export const OG_PAGE_KEYS = Object.keys(PAGES);

export async function renderPage(key: string): Promise<Buffer> {
  const a = await assets();
  const page = PAGES[key] ?? PAGES['home'];
  if (page.photo) return render(photoCard(a, { photo: a.photos[page.photo], kicker: page.kicker, title: page.title, subtitle: page.subtitle, footer: page.footer }));
  return render(paperCard(a, { kicker: page.kicker, title: page.title, subtitle: page.subtitle, footer: page.footer }));
}

export async function renderSermon(s: { title: string; scripture: string | null; preacher: string | null; date: string | null; thumb: string | null; video: boolean }): Promise<Buffer> {
  const a = await assets();
  // 유튜브 썸네일은 대개 설교 제목 슬라이드라 세로로 자르면 글자가 잘린다 — 예배당 사진을 쓴다.
  //   포탈이 따로 지정한 썸네일(thumbnail_url, 유튜브 아님)이 있으면 그것을 쓴다.
  const custom = s.thumb && !/i\.ytimg\.com/.test(s.thumb) ? await fetchImage(s.thumb) : null;
  const side = custom ?? a.photos['worship'];
  return render(
    paperCard(a, {
      kicker: `주일 설교${s.date ? `  ·  ${s.date}` : ''}`,
      eyebrow: s.scripture ?? undefined,
      title: s.title,
      subtitle: s.preacher ?? '{{LEADER_NAME}}',
      footer: '{{DOMAIN}}/sermons',
      side,
      play: s.video,
    }),
  );
}

export async function renderNews(n: { title: string; date: string | null; excerpt: string; photo: string | null }): Promise<Buffer> {
  const a = await assets();
  const photo = await fetchImage(n.photo);
  const kickerText = `교회 소식${n.date ? `  ·  ${n.date}` : ''}`;
  if (photo) return render(photoCard(a, { photo, kicker: kickerText, title: n.title, subtitle: n.excerpt || undefined, footer: '{{DOMAIN}}/news' }));
  return render(paperCard(a, { kicker: kickerText, title: n.title, subtitle: n.excerpt || undefined, footer: '{{DOMAIN}}/news' }));
}

export async function renderAlbum(g: { title: string; date: string | null; count: number; cover: string | null }): Promise<Buffer> {
  const a = await assets();
  const photo = (await fetchImage(g.cover)) ?? a.photos['nextgen'];
  return render(
    photoCard(a, {
      photo,
      kicker: `GALLERY${g.date ? `  ·  ${g.date}` : ''}`,
      title: g.title,
      badge: g.count ? `사진 ${g.count}장` : undefined,
      footer: '{{DOMAIN}}/gallery',
    }),
  );
}

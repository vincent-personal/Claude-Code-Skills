---
name: kai-seo-boost
description: SSR 홈페이지(교회·단체·소상공인·회사 랜딩 등)의 검색 노출·소셜 미리보기·AI 검색 노출을 "한 번에 끝까지" 극대화하는 전역 스킬. 페이지별 메타·진짜 404·JSON-LD @graph(@id 실체 묶기)·동적 sitemap/RSS·llms.txt/llms-full.txt(출처 머리말)·robots(AI 크롤러 개방)·서버 렌더 OG 이미지(satori+resvg-wasm, 로고 들어간 URL별 카드)·Google Search Console·네이버 서치어드바이저·Bing/IndexNow 등록(Side X 로 직접)·주간 정기 알림 작업·manifest/아이콘·한/영 이중언어·QC·교차 검증·배포 검증·사이트 밖 신호(GBP·네이버 플레이스·유튜브)까지. 프로젝트마다 필요한 값은 사용자에게 물어 가며 진행한다. 트리거 - /kai-seo-boost [프로젝트경로], "검색 노출 극대화", "SEO 풀 설정", "SEO 해줘", "AI 검색 노출", "AI 검색에 먼저 나오게", "홍보 극대화", "소셜 미리보기 이미지", "OG 이미지 만들어줘", "구글·네이버 등록해줘", "검색엔진 등록"
---

# kai-seo-boost — SSR 홈페이지 검색·AI·소셜 노출 극대화

> 원본 실전: KL열린연합교회 랜딩(Angular 21 SSR + Express, Hetzner 도커, 2026-11-17).
> 그 구현을 `references/example/` 에 고유값만 `{{자리표시자}}` 로 바꿔 두었다. **템플릿은 그대로 붙여 넣지 말고,
> 대상 프로젝트의 API·라우트·디자인에 맞춰 옮긴다.**
> 대화·보고는 한국어(호칭·말투는 전역 CLAUDE.md), 코드는 영어, 주석은 한국어.

## ★ 정직 원칙 (사용자에게 먼저 말한다)

- **"AI 에서 1등"은 보장할 수 없다.** 이 스킬이 하는 일은 확률을 최대로 올리는 것이다. 검색엔진·AI 가 이 기관을 하나의 실체로 이해하게 하고, 신뢰 근거를 많이 쌓고, 크롤러가 빨리 읽게 하는 일이다.
- 🔴 **숨김 텍스트 금지(클로킹).** 화면에 안 보이는 글을 HTML 에 심어 검색엔진에만 보여 주면 **페널티**를 받는다. 허용되는 "심기"는 세 가지뿐이다.
  - 화면 내용과 **일치하는** 구조화 데이터(JSON-LD)
  - 공개 URL 로 따로 제공하는 llms.txt 류 문서
  - 서버 렌더한 실제 본문
- **신뢰("누가·어디서·언제 쓴 글")를 만드는 수단**
  - 글별 JSON-LD 의 `author`·`publisher` 를 전역 `@id` 로 참조한다.
  - 기관의 `memberOf`(교단·협회), `sameAs`(공식 SNS)를 단다.
  - **사이트 밖 근거**를 쌓는다: Google Business Profile·네이버 플레이스·유튜브 채널 설명에 같은 주소·이름을 쓴다.
  - "인증 파일"이라는 표준은 없다. 위 수단의 조합이 사실상 인증 역할을 한다.
- llms.txt 는 **표준 확정 전**이고 효과도 입증되지 않았다. 비용이 거의 없어서 한다고 말한다.
- IndexNow 는 **구글이 받지 않는다**. 구글은 sitemap.xml 과 Search Console 로 새 글을 찾는다.

## 0. 사전 조사 → 질문 (코드가 답할 수 있는 것은 묻지 않는다)

### 0-1. 먼저 코드에서 캐낸다
- [ ] 프레임워크·SSR 여부: `angular.json`(outputMode server, `@angular/ssr`)·`next.config.*`·`nuxt.config.*`. **SSR 이 아니면 멈추고 보고**한다. CSR 은 크롤러가 빈 셸을 본다. SSR·프리렌더 전환은 별도 작업이다.
- [ ] 서버 진입점: Angular `src/server.ts`(Express) / Next `app/` route handlers·`middleware` / Nuxt `server/routes`.
- [ ] 라우트 목록과 상세 라우트(`:id`·`:slug`). 각 상세 화면이 데이터를 **어디서·언제** 받는지 추적한다(ngOnInit·resolver·effect).
- [ ] 콘텐츠 API: 목록·상세 엔드포인트, 실패 응답 형태를 확인한다. **HTTP 200 + 본문 status 404** 같은 것이 있는지 curl 로 실측한다.
- [ ] 이미 있는 것: `index.html` 메타·JSON-LD, SEO 서비스, robots.txt, sitemap, favicon·manifest, 환경 파일의 사이트 URL.
- [ ] 화면에 보이는 사실을 수집한다: 기관명·주소·전화·운영/예배 시간·대표자·SNS 링크. SSR 결과를 curl 로 받아 텍스트를 추출한다.
- [ ] 배포 방식(Dockerfile·compose·Vercel 등)과 배포 스킬 유무.
- [ ] 이미지 호스트(CDN·스토리지·유튜브): API 응답에서 `https?://([^/"]+)` 집합을 뽑는다. OG 이미지 허용 호스트 목록에 쓴다.

### 0-2. AskUserQuestion 으로 묻는다 (한 번에 최대 4개씩, 코드로 못 찾은 것만)

| 항목 | 왜 필요 | 기본값 제안 |
|---|---|---|
| 정식 도메인(apex/www 중 정본) | canonical·sitemap·OG 절대주소 | 환경 파일의 사이트 URL |
| 기관 유형 → schema.org 타입 | `Church`·`LocalBusiness`·`Restaurant`·`Organization`·`EducationalOrganization` 등 | 코드·문구로 추정해 1순위 제시 |
| 소속 단체(교단·협회·프랜차이즈) | `memberOf` — 신뢰 신호 | 없음 |
| 대표자·저자(담임목사·대표) | `Person` @id, 글 author | 화면의 인사말 주인 |
| 지원 언어(한/영/중…) | hreflang·이중언어 llms·영문 페이지 | ko + en |
| 핵심 검색어 3~5개 | pageTitle 앞머리, keywords | "{지역} {업종}" 류 |
| 로고(투명 PNG)·대표 사진 5장 | OG 카드 | `public/` 안에서 찾은 후보 제시 |
| 검색엔진 계정 로그인 상태 | Search Console·네이버·Bing 을 Side X 로 직접 등록 | "로그인되어 있음, 필요하면 내가 로그인" |
| 배포 허락 범위 | 소유확인은 **배포 후에만** 된다 | 로컬 QC 후 사용자 확인 뒤 배포 |
| 정기 작업 요일·시각(현지 시간대) | 주간 IndexNow·OG 예열 | 수요일 10:00 |

- 사용자가 모르면 기본값으로 진행하고 보고서에 `🔶 가정` 으로 적는다.

## 1. 페이지별 메타 (모든 URL 이 고유한 title·description·canonical·OG 를 가진다)

- [ ] `seo.service.ts`(예시 `references/example/seo.service.ts`): `PageSeo { title; pageTitle?; description; path; image?; type?; publishedAt?; section?; keywords?; noindex? }`
  - `title` = 경로 표시(breadcrumb)용 짧은 이름이고, `pageTitle` = `<title>` 용으로 **검색어를 앞에** 둔다. 예: `예배안내 — 주일예배 9시·11시`, 상세는 `{글 제목} (본문) — 주일 설교`.
  - 홈 title = `{기관명} | {지역} {업종}`, 나머지 = `{pageTitle} | {기관명}`.
  - `meta description`, `og:title/description/url/image/type/site_name/locale`, `twitter:card=summary_large_image`, `article:published_time`·`article:section`.
  - `image` 가 내부 경로면 절대 URL 로 바꾸고 `og:image:width/height/type`(1200×630 png) 을 단다. 외부 URL 이면 크기 메타를 뺀다.
  - canonical·og:url 은 `encodeURI(decodeURI(path))` 로 정규화한다. 한글 slug 를 sitemap·JSON-LD 와 같은 퍼센트 인코딩으로 맞추기 위해서다.
  - BreadcrumbList JSON-LD 를 넣는다. 홈·noindex 페이지에는 넣지 않는다.
  - → 검증: 각 URL 을 curl 로 받아 `<title>`·canonical·og:image 를 표로 뽑았을 때 중복이 0 이어야 한다.
- [ ] `seo-title.strategy.ts`(Angular): `TitleStrategy` 를 상속해 라우트 `data.seo` 를 적용하고, `app.config.ts` 에 `{ provide: TitleStrategy, useClass: SeoTitleStrategy }` 를 등록한다.
  - → 검증: SSR HTML 에 메타가 들어 있어야 한다. 브라우저 JS 를 실행한 뒤가 아니다.
- [ ] `app.routes.ts`: 모든 라우트에 `data.seo` 를 둔다. **상세 라우트 기본값에는 `noindex: true`**(§2).
- [ ] 상세 컴포넌트(예시 `references/example/detail-*.component.ts`): 데이터를 받은 **뒤** `seo.apply({...})` 로 글별 메타를 덮는다.
  - description 은 본문 평문 120자.
  - image 는 `/og/{type}/{id}.png`(§8).
  - `type: 'article'`, `publishedAt`, `section`.
  - → 검증: SSR curl 로 받은 상세 HTML 의 title 이 글 제목이어야 한다(목록 기본값이 아니어야 한다).
- Next.js: `generateMetadata()`(app router)·`alternates.canonical`·`openGraph.images`. Nuxt: `useSeoMeta()`·`useHead()`.

## 2. 진짜 404 · noindex (soft 404 방지)

- [ ] `not-found.service.ts`(예시): `inject(RESPONSE_INIT, { optional: true })` 로 `status = 404` 를 넣고 `seo.apply({..., noindex: true})` 를 호출한다. await 뒤에 설정해도 SSR 응답에 반영된다(실측).
- [ ] 상세 컴포넌트: 데이터가 없거나 id 형식이 틀리면 `notFound.mark(...)` 를 부른다. API 가 **200 + 본문 status 404** 를 주면 클라이언트 서비스가 null 을 돌려주게 한다(`body.status >= 400 → null`).
- [ ] 🔴 **TitleStrategy 함정**: 컴포넌트가 동기로 `mark()` 를 부르면 라우트 SEO 가 나중에 적용되며 `index` 로 덮는다(`/news/abc` 실측). → **상세 라우트 기본 data.seo 에 `noindex: true`**, 성공 시 컴포넌트가 index 로 덮는다.
- [ ] `server.ts`: `KNOWN_PATHS` 와 상세 정규식 밖의 경로는 `new Response(body, { status: 404 })` 로 내보낸다.
- [ ] noindex 일 때 canonical·hreflang 링크를 제거한다(`removeLink`).
- [ ] 비공개·임시 페이지(이전 안내 등)에도 `noindex` 를 단다.
- → 검증: `/news/99999`·`/news/abc`·`/sermons/nope`·`/없는주소` 는 모두 `404 + robots noindex + canonical 없음` 이어야 하고, 정상 상세는 `200 + index + 글별 canonical` 이어야 한다.

## 3. JSON-LD @graph · @id (실체를 하나로 묶는다)

- [ ] `src/index.html`(예시): `<script type="application/ld+json">` **하나**에 `@graph` 를 담는다.
  - `WebSite` — `@id {SITE}/#website`, `publisher` → 기관.
  - 기관(`Church`/`LocalBusiness`…) — `@id {SITE}/#org`. 필드:
    - name, alternateName[], description, url, logo, image
    - address(PostalAddress), geo, hasMap, areaServed, knowsLanguage
    - `memberOf`(소속 단체), `employee`/`founder` → Person @id, `foundingDate`
    - `sameAs`[SNS], `contactPoint`(전화·이메일·언어)
    - `openingHoursSpecification`(예배·운영 시간 전부)
  - `Person` — `@id {SITE}/#leader`, jobTitle, worksFor → 기관.
- [ ] `site-graph.ts`(예시): `ORG_ID`·`WEBSITE_ID`·`LEADER_ID` 상수와 `orgRef`, `authorNode(name)`(대표자면 @id, 아니면 Person+worksFor).
- [ ] 라우트별 페이지 노드: 홈 `WebPage`(about/publisher → 기관), 소개 `AboutPage`(mentions 대표자), 연락 `ContactPage`.
- [ ] 글별 노드
  - 소식 `NewsArticle`: headline, description, articleBody(5000자), datePublished, image[], author·publisher = orgRef, isPartOf → website.
  - 설교·칼럼 `Article`: genre, alternativeHeadline(성경 본문), articleBody(2만 자), wordCount, author = authorNode, about, keywords, 그리고 `VideoObject`(name·description·thumbnailUrl·uploadDate·embedUrl·contentUrl).
  - 앨범 `ImageGallery`: ImageObject 최대 30개(contentUrl·caption·creditText·copyrightHolder).
- 🔴 JSON-LD 의 사실(시간·주소)은 **화면과 같아야** 한다. 다르면 사용자에게 어느 쪽이 정본인지 묻는다.
- → 검증: SSR HTML 에서 JSON-LD 를 추출해 `JSON.parse` 가 통과해야 하고, Google 리치 결과 테스트(https://search.google.com/test/rich-results)를 Side X 로 홈·상세 1개씩 확인해 오류 0 이어야 한다.

## 4. 동적 sitemap.xml

- [ ] `server.ts` `/sitemap.xml`(예시) 구성
  - 정적 페이지와 모든 글을 넣고, 글마다 `image:image`(loc·title)를 붙인다.
  - 🔴 lastmod 는 **실제 날짜만** 쓴다. 정적 페이지는 비우고, 목록 페이지에는 최신 글 날짜를 쓴다. 매번 오늘 날짜를 쓰면 신뢰를 잃는다.
  - 한글 slug 는 `encodeURIComponent`, 값은 `xml()` 로 이스케이프한다(제어문자 제거 포함).
  - `loadFeed()` 는 10분 메모리 캐시다. **전부 비었으면 캐시하지 않는다**(API 장애 때 빈 목록이 10분 박히지 않게).
  - `Cache-Control: public, max-age=600`.
  - → 검증: `curl /sitemap.xml | python3 -c 'import xml.dom.minidom,sys;xml.dom.minidom.parseString(sys.stdin.read())'` 가 통과하고, 표본 URL 3개가 200 이어야 한다.
- [ ] robots.txt 끝에 `Sitemap: https://{DOMAIN}/sitemap.xml` 을 넣는다.

## 5. RSS

- [ ] `/rss.xml`(+ `/feed`·`/feed.xml` 별칭): 최근 50개, `dc:creator`·category·guid·pubDate·`atom:link rel=self`, `<language>`.
- [ ] `index.html` 에 `<link rel="alternate" type="application/rss+xml" href="/rss.xml">` 를 넣는다.
- 네이버 서치어드바이저는 RSS 제출을 따로 받는다. 새 글 수집이 빨라진다.

## 6. llms.txt · llms-full.txt (AI 가 읽기 좋은 공식 안내서)

- [ ] `/llms.txt`(예시의 `churchFacts()`)
  - `# 이름` 과 `> 한 문단 요약`(무엇·어디·언제부터·누가·누구를 위해).
  - 공식 문서 선언과 갱신일.
  - **기본 정보**(정식/별칭, 소속, 설립, 대표, 주소, 좌표, 지도 링크, 전화, 이메일, 홈, SNS).
  - **사명·비전**: DB 콘텐츠를 실시간으로 넣는다. 관리 화면에서 고치면 자동 반영된다.
  - **시간표** 표, 부서·프로그램, 섬기는 사람(API), 오시는 길·주차.
  - **FAQ**: "{지역}에 {업종} 있나요?" 형태의 실제 질문을 쓴다. AI 질의와 같은 모양이어야 한다.
  - 주요 페이지 링크, 최근 글 목록.
- [ ] `/llms-full.txt`: 글 전문(최대 30개씩). 글마다 **출처 머리말**을 붙인다(출처·소속, 저자, 날짜, 성경 본문 등 주제, 원문 URL, 영상 URL).
- [ ] 같은 내용을 비슷하게 두 번 넣지 않는다(예: intro 와 비전 카드 1의 문장이 같으면 하나만).
- [ ] 이중언어면 §12 의 영문 블록을 넣는다.
- → 검증: 200·`text/plain; charset=utf-8`, 사실이 화면·JSON-LD 와 일치하는지 눈으로 대조한다.

## 7. robots.txt — 전면 개방

- [ ] `User-agent: *  Allow: /`, 그리고 명시 허용 목록(예시 `references/example/robots.txt`):
  - 검색: Googlebot(-Image/-News)·Google-Extended·Bingbot·Slurp·DuckDuckBot·Baiduspider·YandexBot
  - 한국: Yeti·NaverBot·Daum·Daumoa·ZumBot
  - AI: GPTBot·ChatGPT-User·OAI-SearchBot·ClaudeBot·Claude-Web·Claude-SearchBot·anthropic-ai·PerplexityBot·Perplexity-User·Applebot(-Extended)·Meta-ExternalAgent·Amazonbot·CCBot·cohere-ai·MistralAI-User 등
  - 소셜: kakaotalk-scrap·facebookexternalhit·Twitterbot·LinkedInBot·WhatsApp·TelegramBot·Discordbot·line-poker
- 관리자·API 경로가 같은 도메인에 있으면 그 경로만 `Disallow` 한다.

## 8. 소셜 미리보기 이미지 — 서버 렌더 (로고 들어간 URL별 카드)

- [ ] 의존성: `npm i satori @resvg/resvg-wasm`. 🔴 lock 함정(§13-4)이 있으니 docker 빌드로 검증한다.
- [ ] `og-assets/`(프로젝트 루트, 도커에 복사)
  - `fonts/`: 한글 TTF. 제목용 명조나 고딕 굵게, 본문용 Noto Sans KR 400/600/700. **woff2 불가 → TTF/OTF**.
  - `logo.png`(투명).
  - `resvg.wasm`: `node_modules/@resvg/resvg-wasm/index_bg.wasm` 을 복사한다.
  - `photos/*.jpg`: 대표 사진 5장, 1400px 정도로 줄인다.
- [ ] `src/og-image.ts`(예시)
  - `assetsDir()`: `import.meta.dirname/../../../og-assets` 와 `cwd/og-assets` 중 있는 쪽을 쓴다.
  - `initWasm` 은 1회만 부르고, 자산은 Promise 로 캐시한다.
  - 카드 2종
    - `photoCard`: 전면 사진, 진한 브랜드색 그라데이션, 좌측 강조 막대, 로고와 기관명, kicker(영문 대문자 · 날짜), 큰 제목, 부제, footer URL.
    - `paperCard`: 종이 배경, 원형 장식, 우측 사진과 재생 버튼 선택.
  - `PAGES` 레지스트리: 정적 페이지마다 **다른 사진·kicker·제목·부제**를 둔다. 같은 사진이 두 장에 겹치지 않게 한다.
  - `renderPage(key)`, `renderArticle/News/Album(...)`(상세용).
  - `fetchImage(url)`:
    - **허용 호스트 정규식만** 받는다(CDN·스토리지·i.ytimg.com).
    - `https:` 만, `redirect: 'error'`, 6초 타임아웃.
    - content-length 를 먼저 보고 8MB 상한을 둔다. jpeg/png 만 받는다(SSRF 방지).
- [ ] `server.ts` 라우트(예시):
  - `/og/page/:key.png`, `/og/{type}/:id.png`
  - `sendOg()`: 6시간 메모리 캐시(최대 150장), **같은 키 inflight dedupe**, **동시 렌더 2개 세마포어**.
  - 실패하면 홈 카드로 폴백하고, `Cache-Control: public, max-age=21600` 을 단다(서버 TTL 과 같게).
- [ ] 라우트 `data.seo.image` 를 `/og/page/{key}.png` 로, 상세는 `/og/{type}/{id}.png` 로 바꾼다. 한글 slug 는 `encodeURIComponent`. `index.html` 기본 og:image 와 SeoService `defaultImage` 도 바꾼다. JSON-LD `image` 는 실제 사진 그대로 둔다.
- [ ] `Dockerfile` 최종 스테이지에 `COPY --from=build /src/og-assets ./og-assets` 를 넣는다.
- 함정
  - satori 는 이미지로 **jpeg/png data URI 만** 받는다. webp·svg·원격 URL 은 직접 넣지 않는다.
  - 한국어 제목은 `wordBreak: 'keep-all'` 이 없으면 음절 단위로 끊긴다("은/혜").
  - 유튜브 썸네일은 대개 **제목 슬라이드**다. 세로로 잘라 쓰면 글자가 잘린다. 따로 지정한 썸네일이 없으면 기관 사진을 쓴다.
  - TS `noPropertyAccessFromIndexSignature` 환경이면 `photos['key']` 처럼 대괄호로 접근한다(TS4111).
  - 1MB 가까운 PNG 는 메신저가 무시할 수 있다. 사진 카드는 1400px 원본·그라데이션으로 900KB 이하를 유지한다.
- → 검증: 모든 카드 키와 상세 1개씩을 받아 `.qc/og/` 에 저장한다. 크기·시간을 표로 만들고, **눈으로 본다**(합본 시트 1장: PIL 로 2열). 소셜 디버거(Facebook Sharing Debugger·카카오 공유 디버거)로 배포 후 1개씩 확인한다.

## 9. 검색엔진 등록 — Side X 브라우저로 직접 (로그인은 사용자)

`references/search-consoles.md` 의 클릭 순서대로 한다. 순서:
- [ ] **Google Search Console**
  - 도메인 속성(`sc-domain:`)이 있으면 DNS 확인이 끝난 것이다. 없으면 URL 접두어 속성 + HTML 태그로 등록하거나, DNS TXT 를 사용자에게 안내한다(DNS 변경은 확인 후).
  - Sitemaps 에 `sitemap.xml`·`rss.xml` 을 제출한다(입력칸은 전체 URL).
  - 제출 직후 표의 Discovered pages 가 갱신되면 성공이다(실측: 7 → 70). RSS 는 첫 상태가 「Couldn't fetch」로 뜰 수 있다 — `curl -I` 로 `application/rss+xml`·200·XML 파싱이 정상이면 다음 날 다시 본다.
  - URL 검사로 홈·최신 글 1개의 색인을 요청한다.
- [ ] **네이버 서치어드바이저**
  - 사이트 등록 → 소유확인(HTML 태그 `naver-site-verification` 메타 + HTML 파일 `public/naver{코드}.html` 둘 다 심는다).
  - 🔴 **배포 후** 「소유확인」을 누른다.
  - 요청 → 사이트맵 제출(`sitemap.xml`), RSS 제출(`rss.xml`). 웹페이지 수집 요청으로 홈을 넣는다.
  - 🔴 「소유확인」·RSS 제출 등에서 **보안문자(캡차)** 가 뜬다 — 대신 풀지 않는다. 사용자에게 Side X 탭에서 입력해 달라고 요청하고 기다린다(실측 2026-11-17: 소유확인·RSS 제출에서 각각 1번).
  - 사이트맵·RSS 입력칸은 **전체 URL**(`https://도메인/sitemap.xml`)이어야 한다. `sitemap.xml` 만 넣으면 "올바른 URL 형식으로 입력해주세요".
  - 페이지 이동 시 `auth/callback` 을 한 번 거친다 — `wait_for` 로 목적 문구를 기다린 뒤 observe 한다.
- [ ] **Bing Webmaster Tools**: "Google Search Console 에서 가져오기"가 가장 빠르다. IndexNow 키 파일 `public/{key}.txt`(내용 = 키)를 둔다.
- [ ] (선택) 다음 웹마스터도구: 다음 검색 등록.
- [ ] 키 생성: `python3 -c "import secrets;print(secrets.token_hex(16))"`.
- [ ] 배포 직후 **최초 1회 전체 통보**: sitemap 의 모든 `<loc>` 를 `urlList` 로 `POST https://api.indexnow.org/indexnow` → 202 면 접수(이후는 §10 주간 작업이 새 글만 보낸다).
- 로그인이 필요하면 멈추고 사용자에게 요청한다. 계정·비밀번호를 입력하지 않는다.

## 10. 주간 정기 작업 (새 글을 검색엔진에 알리고 미리보기를 예열)

- [ ] `server.ts`(예시 `weeklySearchPing`·`scheduleWeeklySearchPing`)
  - `setInterval` 10분마다 현지 시간대를 계산한다. 지정 요일·시각대에 하루 1회 실행한다.
  - `feedCache = null` 로 최신 글을 다시 읽고, **최근 8일** 글 URL(+ 그 목록 페이지와 홈)을 `https://api.indexnow.org/indexnow` 에 POST 한다(host·key·keyLocation·urlList). Bing·Naver·Yandex·Seznam 이 공유한다.
  - 새 글이 없으면 건너뛴다. 바뀌지 않은 URL 을 반복해 보내지 않는다.
  - 새 글의 `/og/...png` 를 자기 자신에게 요청해 캐시를 예열한다.
  - 상태를 저장하지 않는다(8일 창이 1주 주기를 겹쳐 덮는다). 재시작에도 안전하다.
  - **운영 호스트에서만** 돈다(`NG_ALLOWED_HOSTS` 에 정식 도메인이 있을 때). 로컬·QC 서버는 알리지 않는다.
- 구글은 sitemap lastmod 와 Search Console 로 충분하다. "신선도"는 실제로 글이 올라올 때만 생긴다. 사용자에게 **꾸준한 게시**가 핵심이라고 말한다.
- 백엔드에 스케줄러(@nestjs/schedule 등)가 있고 글 게시 이벤트를 잡을 수 있으면, 게시 즉시 IndexNow 를 보내는 쪽이 더 낫다. 🟢 차후 제안으로 둔다.

## 11. manifest · 아이콘

- [ ] `public/site.webmanifest`(name·short_name·icons 192/512·theme_color·background_color·lang), `public/icons/{icon-192,icon-512,apple-touch-icon}.png`(로고에서 PIL 로 생성), `favicon.ico`.
- [ ] `index.html`: `<link rel="manifest">`·`apple-touch-icon`·`icon`, `theme-color`.

## 12. 한/영 이중언어 (두 언어 검색을 다 받는다)

- [ ] JSON-LD: `alternateName` 에 영문명, `knowsLanguage`, 영문 `disambiguatingDescription`.
- [ ] llms.txt: 한국어 블록 뒤에 **English section** 을 넣는다(Basic facts·Services/Hours·Location·FAQ in English: "Is there a Korean church in Kuala Lumpur?" 류).
- [ ] 영문 전용 공개 페이지(`/en`): 실제로 **화면에 보이는** 영어 소개·시간·주소·연락처를 SSR 로 낸다.
  - 예시: `references/example/view-english.component.{ts,html}`, 라우트는 `example/app.routes.ts` 의 `path: 'en'`(PageSeo `lang: 'en'` + WebPage·FAQPage `@graph`).
  - `seo.service.ts`: `lang === 'en'` 이면 title 접미사·`og:locale en_US`·`og:site_name` 영문·`document.documentElement.lang='en'`·영문 키워드만, breadcrumb 생략. `setAlternates(url, path)` 가 `/`·`/en` 쌍에만 `ko-KR`·`en`·`x-default` 세 줄을, 나머지 페이지엔 `alternate-en` 을 지운다.
  - 서버: `KNOWN_PATHS` 와 sitemap 정적 목록에 `/en` 을 추가한다(빠뜨리면 404).
  - 한국어 화면에서 `/en` 으로 가는 **보이는 링크**(푸터 등, `example/footer-english-link.html`)를 둔다 — 링크가 없으면 크롤러가 찾기 어렵다.
  - 4곳 사실 일치: 화면 · index.html `@graph` · llms.txt(한/영) · `/en`. 하나를 바꾸면 넷 다 바꾼다.
  - `<html lang>` 은 그 페이지만 `en`.
  - `hreflang` 을 상호 연결한다(`ko`↔`en`, `x-default`).
  - sitemap 에 넣는다.
  - 영문 title 예: `Korean Church in Kuala Lumpur | {ORG_NAME_EN}`.
- [ ] 글(설교·소식) 전문 번역은 비용과 품질 문제가 있어 🟢 차후 제안으로 둔다(AI 번역 + 검수 → `/en/sermons/:slug`). 원문 페이지에 영문 요약 1문단 필드를 두는 방법이 비용 대비 효과가 크다.
- 화면에 없는 영어를 JSON-LD·meta 에만 대량으로 넣지 않는다(§정직 원칙).

## 13. QC · 교차 검증 · 배포 검증

1. **로컬 QC 는 전용 포트로만** 한다(사용자 dev 포트 금지). 운영 빌드 → `PORT=44xx NG_ALLOWED_HOSTS=localhost node dist/.../server.mjs` → curl → **그 포트만 kill** 한다.
   - QC 서버를 `run_in_background` 작업 안의 `nohup … &` 로 띄우면, 그 작업을 멈출 때 서버도 함께 죽는다. 서버는 단독 백그라운드 명령으로 띄운다.
2. 검증 표(전부 실측):

   | URL | 기대 |
   |---|---|
   | 정적 페이지 전부 | 200·고유 title·canonical·og:image `/og/page/*` |
   | 상세 표본 | 200·글 제목·글별 canonical(퍼센트 인코딩)·index·JSON-LD 파싱 |
   | 없는 상세·형식 오류·없는 경로 | 404·noindex·canonical 없음 |
   | /sitemap.xml·/rss.xml | 파싱 통과·건수 |
   | /llms.txt·/llms-full.txt | 200·크기 |
   | /og/* 전 키 + 상세 | 200·시간·크기·눈 검사 |
   | 동시 3요청 같은 OG | 셋 다 200(inflight) |
   | 서버 번들 | `localhost:` 0건(운영 API 를 보는지) |

3. **교차 검증**(고위험·대규모): diff 와 신규 파일을 scratchpad 에 모아 `kai_consult` 로 반박 우선 검토를 받는다. 확인할 점은 404/noindex 순서, SSRF·동시성·캐시, XML/URL 인코딩, JSON-LD, canonical 일치, 도커 자산 경로다. 실결함은 반영하고 합의·이견·최종판단을 보고한다.
4. 🔴 **npm ci lock 함정**: 라이브러리를 추가하면 lock 이 macOS 기준으로 다시 써져 리눅스 `npm ci` 가 깨질 수 있다(Tailwind oxide·@emnapi). `docker buildx build --platform linux/amd64` 로그를 `grep -E "ERROR|npm error"` 로 보고, 이미지가 만들어졌는지 `docker images` 로 확인한다. 컨테이너 안에서 `/og/page/home.png` 가 200 인지 본다.
5. 버전 bump 와 커밋(프로젝트 규칙)은 **사용자 분부가 있을 때만** 한다. 배포 후 운영에서 같은 검증 표를 HTTPS 로 다시 돈다. SSR 이 실제로 렌더되는지(빈 `<app-root>` 0) 확인한다.
6. 배포 후: §9 의 소유확인·제출, 리치 결과 테스트, 소셜 디버거를 진행한다.
7. 프로젝트 CLAUDE.md 에 SEO 규약 절(메타 규칙·OG 시스템·og-assets·키·검증 방법·정기 작업)을 저장한다.

## 14. 사이트 밖 신호 — 보고서에 "사용자가 할 일"로 반드시 넣는다

- **Google Business Profile**(구글 지도): 같은 이름·주소·전화·웹사이트·시간을 쓰고, 사진·게시물을 정기적으로 올린다. 리뷰를 받는다. 지역 검색과 AI 답변의 1차 근거다.
- **네이버 플레이스**(스마트플레이스): 한국어 검색과 지도 노출에 쓴다.
- **유튜브** 채널 설명·영상 설명에 홈페이지 링크와 정식 이름·주소를 넣는다. 설교·영상 설명에 원문 글 URL 을 넣는다.
- 소속 단체(교단·협회) 사이트의 회원 목록에 링크를 둔다. 외부 디렉터리(한인회·교민 사이트)에도 등재한다.
- **NAP 일관성**(Name·Address·Phone)을 모든 곳에서 글자 하나까지 같게 한다.
- 꾸준한 게시(주 1회 이상)를 한다. 이미지만 있는 글에는 본문 텍스트를 함께 쓴다(사진 속 글을 텍스트로 옮긴다. 화면에도 보이게).

## 보고 형식

1. 무엇을 설정했는가: 위 0~12 체크리스트를 ✅ 또는 🔶(가정)으로 표시한다.
2. 실측 검증 표(§13-2)와 OG 시트 경로(절대 경로).
3. 교차 검증 합의·이견·최종판단.
4. 검색엔진 등록 상태(Google·네이버·Bing — 완료/배포 후 대기).
5. 사용자가 할 일(§14)과 차후 제안(🟢: 글 번역·게시 즉시 IndexNow·이미지 글 텍스트화).
6. 정직 고지: 순위 보장 불가, llms.txt 효과는 미입증, 숨김 텍스트 금지.

## Red Lines
1. 화면에 없는 텍스트를 숨겨 심지 않는다(클로킹).
2. 사용자 dev 서버 포트를 띄우거나 죽이지 않는다. QC 는 전용 포트로만 한다.
3. 배포·DNS 변경·검색엔진 제출은 사용자 확인 범위 안에서만 한다. 계정 비밀번호를 입력하지 않는다.
4. lastmod·갱신일을 허위로 쓰지 않는다(매번 오늘 날짜 금지).
5. 바뀌지 않은 URL 을 IndexNow 로 반복해 보내지 않는다.
6. 외부 이미지 fetch 는 허용 호스트만 받는다.

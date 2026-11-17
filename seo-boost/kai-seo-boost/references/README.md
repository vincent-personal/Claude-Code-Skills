# references/

| 파일 | 내용 |
|---|---|
| `search-consoles.md` | Google Search Console·네이버 서치어드바이저·Bing·IndexNow·소셜 디버거 클릭 순서 |
| `example/server.ts` | Express SSR 서버 — sitemap·rss·llms·llms-full·OG 라우트(캐시·inflight·세마포어)·404 판정·주간 IndexNow |
| `example/og-image.ts` | satori + resvg-wasm 카드 렌더러(photoCard·paperCard·PAGES·fetchImage 허용 호스트) |
| `example/index.html` | 메타·@graph JSON-LD(WebSite·기관·Person)·네이버 확인 메타·RSS·manifest 링크 |
| `example/seo.service.ts` · `seo-title.strategy.ts` | PageSeo 적용·canonical 인코딩·noindex·breadcrumb |
| `example/site-graph.ts` · `not-found.service.ts` | 전역 @id 상수·authorNode, RESPONSE_INIT 404 |
| `example/detail-*.component.ts` | 상세 화면에서 데이터 받은 뒤 SEO·JSON-LD 적용하는 실제 배선 |
| `example/app.routes.ts` | 라우트별 data.seo (pageTitle·/og/page 이미지·상세 기본 noindex) |
| `example/view-english.component.{ts,html}` | 영문 안내 페이지 `/en`(화면에 보이는 영어 소개·예배·주소·FAQ, `lang="en"`) |
| `example/footer-english-link.html` | 한국어 화면에서 `/en` 으로 가는 실제 링크(크롤러가 따라갈 길) |
| `example/robots.txt` · `site.webmanifest` · `Dockerfile` | 크롤러 전면 개방 · 아이콘 · og-assets 복사 |

고유값은 `{{ORG_NAME}}` `{{ORG_NAME_EN}}` `{{DOMAIN}}` `{{LEADER_NAME}}` `{{PHONE}}` `{{EMAIL}}` `{{LAT}}` `{{LNG}}`
`{{LEADER_NAME_EN}}` `{{LEADER_NAME_SHORT}}` `{{PHONE_E164}}` `{{PHONE_DIGITS}}` `{{PHONE_INTL}}` `{{INSTAGRAM_HANDLE}}`
`{{INDEXNOW_KEY}}` `{{NAVER_VERIFICATION_META}}` `{{NAVER_VERIFICATION_FILE}}` `{{CDN_HOST_REGEX}}` `{{YOUTUBE_URL}}` `{{INSTAGRAM_URL}}` 로 바꿨다.
교회 문구(예배 시간·FAQ·비전 등)는 **모양을 보이기 위한 예시**로 남겨 두었다. 대상 프로젝트의 화면 사실로 다시 쓴다.
API 경로(`/api/landing/...`)·필드명도 원본 프로젝트의 것이다. 대상 API 에 맞춰 바꾼다.

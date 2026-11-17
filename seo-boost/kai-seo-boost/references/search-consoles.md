# 검색엔진 등록 — Side X 클릭 순서 (2026-11-17 실측 기준)

> Side X 도구 사용법
> - `click` 은 `observe` 의 `snapshotId` 와 `ref` 를 함께 준다.
> - 글 입력은 `fill` 로 한다(`press_key` 에는 text 인자가 없다).
>
> 로그인 화면이 나오면 멈추고 사용자에게 로그인을 요청한다.

## Google Search Console — https://search.google.com/search-console
- [ ] 속성 목록에서 `sc-domain:{DOMAIN}` 이 있는지 본다.
  - **있으면** DNS 확인이 이미 끝난 것이다. HTML 태그는 필요 없다(index.html 주석에 "구글은 도메인 DNS 확인"이라고 적는다).
  - **없으면** 「속성 추가」로 등록한다.
    - 도메인 속성: TXT 레코드를 안내하고, DNS 변경은 사용자 확인 뒤에 한다.
    - URL 접두어 속성: HTML 태그 `google-site-verification` 을 index.html 에 넣고 배포한 뒤 확인한다.
- [ ] 좌측 「Sitemaps」에서 `sitemap.xml` 을 제출하고, 이어서 `rss.xml` 을 제출한다(구글은 RSS/Atom 도 사이트맵으로 받는다). 상태가 "성공"이고 발견 URL 수가 sitemap 건수와 비슷한지 본다.
- [ ] 상단 「URL 검사」에 홈과 최신 글 1개를 넣고 「색인 생성 요청」을 누른다(하루 한도가 있으니 1~3개만).
- [ ] 「페이지」 보고서에서 "찾을 수 없음(404)"과 "noindex 태그로 제외"가 의도한 것인지 며칠 뒤 확인하라고 사용자에게 알린다.

## 네이버 서치어드바이저 — https://searchadvisor.naver.com/console/board
- [ ] 「사이트 등록」에 `https://{DOMAIN}` 을 입력한다. 소유확인 화면이 열린다(`/console/verify?site=...`).
- [ ] HTML 파일 방식: 다운로드한 `naver{코드}.html` 을 `public/` 에 둔다. 내용은 `naver-site-verification: naver{코드}.html`.
- [ ] HTML 태그 방식: `<meta name="naver-site-verification" content="{코드}">` 를 index.html 에 넣는다. 둘 다 넣어도 된다.
- [ ] 🔴 **배포 후** 소유확인 화면에서 「소유확인」을 누른다. 배포 전에 누르면 실패한다.
- [ ] 사이트를 선택하고 다음을 한다.
  - 「요청 → 사이트맵 제출」: `https://{DOMAIN}/sitemap.xml`
  - 「요청 → RSS 제출」: `https://{DOMAIN}/rss.xml`
  - 「요청 → 웹 페이지 수집」: 홈 URL
- [ ] 「검증 → robots.txt」에서 수집 허용인지 확인한다(Yeti).
- [ ] 「설정 → 사이트 간단 체크」로 title·description·og 진단을 받는다.

## Bing Webmaster Tools — https://www.bing.com/webmasters
- [ ] 「Import from Google Search Console」을 쓰면 확인과 사이트맵이 한 번에 넘어온다(구글 계정 동의는 사용자가 한다).
- [ ] 또는 사이트를 추가하고 XML 파일·메타 태그·DNS 로 확인한다.
- [ ] 「IndexNow」 메뉴에서 키 파일 `https://{DOMAIN}/{key}.txt` 가 보이는지 확인한다.

## IndexNow 수동 1회 (배포 직후)
```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://api.indexnow.org/indexnow \
  -H 'Content-Type: application/json; charset=utf-8' \
  -d '{"host":"{DOMAIN}","key":"{KEY}","keyLocation":"https://{DOMAIN}/{KEY}.txt","urlList":["https://{DOMAIN}/","https://{DOMAIN}/sermons"]}'
# 200 또는 202 = 접수. 422 = 키 파일 불일치·호스트 불일치
```

## 소셜 미리보기 캐시 갱신 (배포 후)
- Facebook Sharing Debugger: https://developers.facebook.com/tools/debug/ → 「Scrape Again」
- 카카오 공유 디버거: https://developers.kakao.com/tool/debugger/sharing → 캐시 초기화
- WhatsApp·텔레그램은 디버거가 없다. URL 끝에 `?v=2` 를 붙여 새로 긁게 한다.

## 구조화 데이터 확인
- 리치 결과 테스트: https://search.google.com/test/rich-results (홈·상세 1개씩)
- Schema Markup Validator: https://validator.schema.org/ (Church·ImageGallery 처럼 리치 결과 대상이 아닌 타입)

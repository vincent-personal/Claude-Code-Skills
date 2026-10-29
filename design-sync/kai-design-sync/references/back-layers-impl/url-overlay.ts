import { Location } from '@angular/common';
import { Signal, assertInInjectionContext, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
} from '@angular/router';
import { map } from 'rxjs';
import { BackLayerService } from './back-layers';

/**
 * URL(쿼리 파라미터) 기반 오버레이 공용 파서·팩토리.
 * 규칙 원본은 콘솔 CLAUDE.md "★ URL(쿼리 파라미터) 기반 오버레이 규칙",
 * 검증된 실물은 pg://overlays/url-driven (view-playground-overlays.ts).
 *
 * 이 파일이 흡수하는 것은 화면마다 재구현하면 반드시 틀리는 네 가지다:
 *   ① 닫기 재진입 게이트(없으면 뒤로가기 1회에 back()이 2회 실행되어 앱을 이탈)
 *   ② 소유권 분기(우리가 push한 것만 되감고, 딥링크는 replaceUrl) — 판정은 history.state 마커
 *   ③ 중복 push 가드(연타로 히스토리가 2칸 쌓이면 뒤로가기 한 번에 안 닫힌다)
 *   ④ popstate 시작 ~ signal 반영 사이의 공백(그 구간의 close() 중복 실행)
 */

/** 단일 파라미터 — 오버레이별 개별 파라미터 금지 (CLAUDE.md) */
export const OVERLAY_QUERY_PARAM = 'overlay';

/**
 * 히스토리 항목 소유권 마커 — "이 항목은 우리가 오버레이를 열려고 쌓은 것"을 항목 자체에 새긴다.
 * 값은 boolean 한 개뿐이라 CLAUDE.md의 "`state`에 객체(수정 대상 데이터) 싣기 금지"와 무관하다.
 * 클로저 변수로 두면 **여는 곳과 닫는 곳이 다른 인스턴스일 때**(셸: nav-top이 열고 nav-left가 닫음)
 * 항상 딥링크로 오판해 replaceUrl로 닫히고, 우리가 쌓은 항목이 그대로 남아 뒤로가기가 한 번 먹힌다.
 */
export const OVERLAY_PUSHED_STATE = '__churchonOverlayPushed';

/**
 * 등록된 overlay 키 (문서 — 파서는 **문법만** 검사하므로 미등록 키도 `parsed()`가 값을 돌려준다).
 * 판정·소유는 전적으로 소비처 몫이다: **자기 key와 shape가 맞을 때만 열고, 남의 key는 건드리지 않는다.**
 *
 *   profile                     셸 전역 예약 — nav-left 프로필 드로워 (arg 없음. 페이지 호스트는 이 이름 사용 금지)
 *   user-invite                 설정>사용자 초대 드로워
 *   user-detail:{accessId}      설정>사용자 상세 (딥링크 대상)
 *   user-role:{accessId}        설정>사용자 역할 다이얼로그
 *   worship-add / worship-edit:{id}   설정>예배 시간
 *   member-new   성도 목록 (등록 드로워 — 등록대기는 2026-10-20 폐지)
 *   member-edit                 성도 상세(/members/list/:id) 편집 드로워
 *   member-stats                성도 목록 교적 현황 다이얼로그 (읽기 전용, arg 없음 — 행 클릭 = 목록 필터로 replace 이동)
 *   bulletin-new                주보 목록(/bulletin/issues) 새 주보 다이얼로그 (생성 성공 시 편집 화면으로 replaceUrl)
 *   library-file:{fileId}       자료실(/library) 상세 드로워 (딥링크 대상, id = f + 양의 정수)
 *   library-categories          자료실 분류 관리 다이얼로그
 *   bulletin-add-block          주보 틀(/bulletin/settings/template — library 모드: 블록 라이브러리 카드)·주보 편집 블록 카탈로그 드로워
 *   bulletin-add-block:new      주보 틀 — 같은 드로워를 "새 블록 만들기"(카탈로그) 단계부터 (팔레트 [+ 새 블록 만들기])
 *   bulletin-preset:{presetId}  주보 틀(·WP-C5 호 편집) 프리셋 드로워 — 초안 3종 세트(shared/preset-drawer-host)
 *   library-doc:{fileId}        AI 채팅(/ai) 참고한 문서 서랍(자료실 문서 드로워 그대로 — 자료실과 같은 키, 딥링크 호환)
 *   member:{memberId}           AI 채팅(/ai) 성도 서랍(성도 상세 그대로 — 탭·편집은 URL 밖 signal)
 *   ai-memory                   AI 채팅(/ai) 기억 서랍 (arg 없음)
 *   bulletin-issue:{issueId}    AI 채팅(/ai) 주보 서랍(읽기 전용 — 렌더러만, AI가 읽은 판)
 *   finance-income-new / finance-income-edit:{id} / finance-income-view:{id}   재정 헌금 기록(/finance/record/income) 등록·수정·자세히 보기 드로워 (보기 [수정] = 같은 칸 replaceUrl)
 *     └ 같은 화면의 기간 쿼리 `?from&to`·`?range=all`이 overlay와 공존한다(replaceUrl + 마커 보존 — `replaceQueryPreservingOwnership`)
 *
 * 미등록·규격 위반 값(`?overlay=`·`?overlay=zzz`·`?overlay=a,b`)에서는 **어떤 호스트도 열리지 않고**
 * 파라미터는 그대로 남는다 — 우리 소관이 아닌 값을 지우면 다른 화면의 오버레이를 닫아버린다.
 */

/** `?overlay=<key>` 또는 `?overlay=<key>:<arg>` 를 분해한 결과 */
export interface ParsedOverlay {
  readonly key: string;
  readonly arg: string | null;
}

/**
 * 순수 함수 — `<key>[:<arg>]` 를 첫 콜론 기준으로만 분리한다.
 * `split(':')` 전체 분해는 arg 안에 콜론이 들어오면 조용히 잘려나가므로 쓰지 않는다.
 * 거부: 빈 key · 콜론은 있는데 빈 arg · arg에 콜론이 또 있음 · 콤마(스택 `?overlay=a,b` 미구현).
 */
export function parseOverlayParam(raw: string | null | undefined): ParsedOverlay | null {
  if (!raw) return null;
  if (raw.includes(',')) return null;
  const sep = raw.indexOf(':');
  if (sep < 0) return { key: raw, arg: null };
  const key = raw.slice(0, sep);
  const arg = raw.slice(sep + 1);
  if (!key || !arg || arg.includes(':')) return null;
  return { key, arg };
}

export interface UrlOverlay {
  /** 현재 `?overlay=` 원문 (열림 상태의 유일 원천) */
  readonly param: Signal<string | null>;
  /** 위를 분해한 값 — 규격 위반이면 null */
  readonly parsed: Signal<ParsedOverlay | null>;
  /** 열기 — 히스토리에 한 칸 쌓는다 (그 한 칸이 뒤로가기로 닫히는 근거) */
  open(key: string): void;
  /** 닫기 단일 통로 — 자체 닫힘(X·백드롭·ESC)도 전부 여기로 모은다 */
  close(): void;
}

/**
 * 오버레이 URL 상태기계 1벌을 만든다. **주입 컨텍스트에서만** 호출한다(필드 초기화·constructor).
 *
 * ★ 경로 무관 — `relativeTo` 를 쓰지 않고 현재 URL 트리의 queryParams만 갈아끼운다.
 *   전역 셸 호스트(ActivatedRoute가 셸 라우트)가 소비해도 활성 자식 경로·matrix 파라미터·
 *   fragment·다른 쿼리 파라미터가 전부 보존된다.
 */
export function createUrlOverlay(): UrlOverlay {
  assertInInjectionContext(createUrlOverlay);

  const router = inject(Router);
  const route = inject(ActivatedRoute);
  const location = inject(Location);
  const layers = inject(BackLayerService);

  const param = toSignal(route.queryParamMap.pipe(map((p) => p.get(OVERLAY_QUERY_PARAM))), {
    initialValue: route.snapshot.queryParamMap.get(OVERLAY_QUERY_PARAM),
  });
  const parsed = computed(() => parseOverlayParam(param()));

  /** 닫기 in-flight — popstate 시작 시점부터 param() 반영까지의 공백을 메운다 */
  let closing = false;
  /** 열기 in-flight 키 — param()이 아직 못 따라온 프레임의 연타를 막는다 (없으면 히스토리 2칸) */
  let pendingKey: string | null = null;
  /** 최신 호출만 소유권을 확정한다 (연타로 겹친 내비게이션의 늦은 Promise가 뒤엎지 못하게) */
  let seq = 0;

  /** 우리가 push한 항목 위에 서 있는가 — 딥링크는 되감을 항목이 없어 back()이 앱을 이탈시킨다 */
  const onPushedEntry = (): boolean =>
    (location.getState() as Record<string, unknown> | null)?.[OVERLAY_PUSHED_STATE] === true;

  /**
   * 현재(또는 진행 중) URL을 그대로 두고 overlay 파라미터만 교체한 트리.
   * ★ fragment 정책 — 트리를 통째로 재사용하므로 fragment는 **구조적으로 보존**된다.
   *   `preserveFragment`는 `router.navigate`의 상대 조립용 옵션이라 여기서는 불필요하다.
   */
  const treeWith = (value: string | null) => {
    // router.url 은 "마지막 성공 URL" — 진행 중 내비게이션이 있으면 그 목적지를 기준으로 삼는다
    const pending = router.getCurrentNavigation()?.finalUrl;
    const tree = router.parseUrl(pending ? router.serializeUrl(pending) : router.url);
    const next = { ...tree.queryParams };
    if (value === null) delete next[OVERLAY_QUERY_PARAM];
    else next[OVERLAY_QUERY_PARAM] = value;
    tree.queryParams = next;
    return tree;
  };

  // ★ 소유권을 지우는 effect는 없다 — 마커가 히스토리 항목에 귀속되므로 뒤로가기·다른 화면 이동·
  //   새로고침·앞으로가기에서 저절로 맞는다. (URL→상태는 단방향 — effect는 내비게이션하지 않는다)

  router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
    if (e instanceof NavigationStart) {
      // 하드웨어 뒤로가기로 overlay가 사라지는 중 — param() signal 반영 전에 도착한 close()가
      // back()을 한 번 더 실행해 앱을 이탈시키는 경쟁을 여기서 막는다.
      if (e.navigationTrigger !== 'popstate') return;
      if (!router.parseUrl(e.url).queryParams[OVERLAY_QUERY_PARAM]) closing = true;
      return;
    }
    // 내비게이션이 어떻게 끝나든 in-flight 표식을 반드시 푼다.
    // location.back()은 Promise가 없어 취소·실패 시 롤백 경로가 여기뿐이며,
    // 놓치면 closing이 고착되어 이후 닫기가 영구 무력화된다 (교차 검증 지적).
    if (
      e instanceof NavigationEnd ||
      e instanceof NavigationCancel ||
      e instanceof NavigationError ||
      e instanceof NavigationSkipped
    ) {
      closing = false;
      pendingKey = null; // param()이 이미 목적지를 반영했다 — in-flight 표식을 넘길 필요가 없다
    }
  });

  return {
    param,
    parsed,

    open(key: string): void {
      if (closing) return; // 닫히는 중 — 같은 프레임의 열기는 무시
      if ((pendingKey ?? param()) === key) return; // 중복 push 가드 (연타 → 히스토리 2칸 차단)
      pendingKey = key;
      // 가드 취소·실패로 URL이 안 바뀌면 마커도 안 남는다 — 롤백할 로컬 상태가 없다
      void router.navigateByUrl(treeWith(key), { state: { [OVERLAY_PUSHED_STATE]: true } });
    },

    close(): void {
      if (!param()) return; // 이미 URL에서 내려감(뒤로가기 경로) — 재귀 차단
      if (closing) return;
      const token = ++seq;
      closing = true;
      pendingKey = null;
      // ★ 뒤로가기 층(2026-10-22): 이 오버레이 위에 쌓인 마커 칸(확인창·시트 등)을 먼저 되감는다 —
      //   안 그러면 back()이 마커 한 칸만 되감아 오버레이가 남는다. 소유권 판정은 되감은 **뒤에**(마커 칸은 아래 칸의
      //   OVERLAY_PUSHED_STATE를 물려받아 되감기 전엔 늘 true로 보인다)
      const unwind = layers.unwindAbove();
      if (unwind) void unwind.then(() => finish(token));
      else finish(token);
    },
  };

  function finish(token: number): void {
    if (token !== seq) return;
    if (onPushedEntry()) {
      location.back(); // 되감기 — 중복 히스토리 항목을 남기지 않는다
      return;
    }
    // 딥링크 진입 — 되감을 항목이 없으므로 현재 항목을 교체 (앱 이탈 방지)
    router
      .navigateByUrl(treeWith(null), { replaceUrl: true })
      .then((ok) => {
        if (token === seq && !ok) closing = false;
      })
      .catch(() => {
        if (token === seq) closing = false;
      });
  }
}

/**
 * 같은 히스토리 칸에서 쿼리 일부만 바꾼다(replaceUrl) — **열린 URL 오버레이의 소유권 마커(`OVERLAY_PUSHED_STATE`)를 보존**한다(Y10 2026-10-28).
 * 마커를 싣지 않고 replace하면 그 칸이 "딥링크"로 바뀌어, 드로워를 닫을 때 back() 대신 replace로 빠져 우리가 쌓은 칸이 유령으로 남는다.
 * 쓰는 곳: 헌금 기록 보기 [수정](overlay 키 교체) · 헌금 목록 기간 `?from&to`·`?range=all` 미러.
 * patch 값 null = 그 키 삭제. 경로·fragment·다른 쿼리는 현재(진행 중이면 그 목적지) URL 트리 그대로.
 */
export function replaceQueryPreservingOwnership(
  router: Router,
  location: Location,
  patch: Readonly<Record<string, string | null>>,
): Promise<boolean> {
  const pending = router.getCurrentNavigation()?.finalUrl;
  const tree = router.parseUrl(pending ? router.serializeUrl(pending) : router.url);
  const next: Record<string, unknown> = { ...tree.queryParams };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  tree.queryParams = next;
  const pushed = (location.getState() as Record<string, unknown> | null)?.[OVERLAY_PUSHED_STATE] === true;
  return router.navigateByUrl(tree, { replaceUrl: true, state: pushed ? { [OVERLAY_PUSHED_STATE]: true } : {} });
}

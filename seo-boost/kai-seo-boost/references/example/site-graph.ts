import { environment } from '../../../environments/environment';

// 사이트 전역 구조화 데이터의 @id — index.html 의 @graph 와 같은 값을 쓴다.
// 글(소식·설교·앨범)의 JSON-LD 는 교회·담임목사를 다시 적지 않고 이 @id 로 가리킨다.
// → 검색엔진·AI 가 "이 글은 이 교회(교단 소속)의 이 목사가 언제 쓴 것"으로 하나의 실체에 묶는다.
const ORIGIN = 'https://{{DOMAIN}}';

export const SITE_ORIGIN = environment.landingUrl;
export const CHURCH_ID = `${ORIGIN}/#church`;
export const WEBSITE_ID = `${ORIGIN}/#website`;
export const PASTOR_ID = `${ORIGIN}/#pastor`;
export const PASTOR_NAME = '{{LEADER_NAME}}';

export const churchRef = { '@id': CHURCH_ID };

/** 설교자 — 담임목사면 @id 로 묶고, 다른 설교자는 이름만 */
export function preacherNode(name: string | null | undefined): Record<string, unknown> {
  const value = name?.trim();
  if (!value || value.replace(/\s+/g, '') === PASTOR_NAME.replace(/\s+/g, '')) return { '@id': PASTOR_ID };
  return { '@type': 'Person', name: value, worksFor: churchRef };
}

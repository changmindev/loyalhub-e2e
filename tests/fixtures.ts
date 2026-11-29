import { test as base, expect, type Page } from "@playwright/test";

/**
 * 대상 앱과 맺은 계약.
 *
 * 앱 코드에 테스트 전용 전역 훅(`window.__test` 류)은 넣지 않았다.
 * 제품에 테스트용 표면을 만들면 그게 곧 운영 코드가 된다.
 * localStorage 키와 `data-testid` 만으로 충분하다.
 *
 * 계약 원문: loyalhub/docs/E2E.md
 */
export const STORAGE = {
  loggedIn: "loyalhub:isLoggedIn",
  user: "loyalhub:user",
  demo: "loyalhub:demo",
  avgTicket: "loyalhub:avgTicket",
  conversionRate: "loyalhub:conversionRate",
} as const;

/**
 * 시드가 기대하는 값. 대상 앱의 docs/E2E.md §3 과 같은 표다.
 *
 * 🔴 **날짜가 아니라 버킷 인원수를 검증한다.** 시드 날짜가 실행 시점 기준
 * 상대값이라 날짜를 박아두면 내일 깨진다. 예전에 고정 날짜를 쓰다가
 * 시간이 지나며 전원이 '이탈 위험' 한 칸으로 몰린 적이 있다.
 */
export const BUCKETS = {
  todayVisitors: 1,
  totalCustomers: 10,
  vip: 3,
  stale7: 2, // 7~30일 미방문
  churn: 3, // 이탈 위험 (>30일)
  thisWeek: 4, // ≤7일
  neverVisited: 1, // 방문 이력 없음 (서지호)
  couponHistory: 5,
} as const;

/**
 * 모든 테스트를 같은 상태에서 시작시킨다.
 *
 * ⚠️ **반드시 페이지 로드 전에 심어야 한다.** `demoStore` 는 모듈 로드 시점에
 * localStorage 를 한 번만 읽는다. 로드 후에 바꾸면 반영되지 않는다.
 * 그래서 `addInitScript` 다.
 *
 * 🔴 **테스트당 한 번만 심는다.** `addInitScript` 는 같은 탭에서 `reload`·`goto` 할
 * 때마다 다시 돈다. 예전에는 매번 시드로 되돌리고 로그인 키를 다시 넣어서,
 * "새로고침해도 로그인이 유지된다"·"발송하면 대시보드가 바뀐다" 같은 테스트가
 * 앱이 상태를 잃어도 통과했다(초기화가 그 자리를 대신 채웠다).
 * 같은 탭 안에서만 살아남는 sessionStorage 에 표시를 남겨 첫 문서에서만 초기화한다.
 * 이 표시는 테스트 쪽 이름(`loyalhub-e2e:`)이라 앱 계약과 섞이지 않는다.
 */
const SEEDED_FLAG = "loyalhub-e2e:seeded";

async function seedCleanSession(page: Page, { loggedIn = true } = {}) {
  await page.addInitScript(
    ({ keys, shouldLogIn, flag }) => {
      try {
        if (window.sessionStorage.getItem(flag)) return;
        window.sessionStorage.setItem(flag, "1");
      } catch {
        return; // about:blank 처럼 저장소가 없는 문서
      }
      // 앞선 테스트가 남긴 데모 데이터를 지운다 → 시드로 복구된다
      window.localStorage.removeItem(keys.demo);
      if (shouldLogIn) {
        window.localStorage.setItem(keys.loggedIn, "true");
      } else {
        window.localStorage.removeItem(keys.loggedIn);
      }
    },
    { keys: STORAGE, shouldLogIn: loggedIn, flag: SEEDED_FLAG },
  );
}

type Fixtures = {
  /** 로그인된 상태에서 시작하는 페이지 */
  app: Page;
  /** 로그인하지 않은 상태에서 시작하는 페이지 */
  anonymous: Page;
};

export const test = base.extend<Fixtures>({
  app: async ({ page }, use) => {
    await seedCleanSession(page, { loggedIn: true });
    await use(page);
  },
  anonymous: async ({ page }, use) => {
    await seedCleanSession(page, { loggedIn: false });
    await use(page);
  },
});

export { expect };

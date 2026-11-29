import { test, expect, STORAGE, BUCKETS } from "../fixtures";
import { DashboardPage } from "../pages/dashboard.page";
import { CouponPage } from "../pages/coupon.page";

test.describe("고장 났을 때", () => {
  test("데모 데이터를 지우면 시드로 복구된다", async ({ app }) => {
    // 시드와 다른 상태를 먼저 만든다. 시드 그대로인 상태에서 지우고 다시 보면
    // 복구가 됐는지 안 됐는지 구분할 수 없다.
    const coupon = await new CouponPage(app).open();
    await coupon.target("전체").click();
    await coupon.compose("복구 검증");
    await coupon.send.click();
    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory + 1);

    // 새로고침만으로는 사라지지 않아야 한다(저장이 실제로 됐다)
    await app.reload();
    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory + 1);

    // 키를 지우면 시드로 돌아온다
    await app.evaluate((k) => window.localStorage.removeItem(k), STORAGE.demo);
    await app.reload();
    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory);
  });

  test("저장된 데모 데이터가 깨져 있어도 화면이 뜬다", async ({ app }) => {
    // 반쯤 비어 있는 화면보다 시드로 되돌리는 쪽이 낫다는 결정을 고정한다.
    await app.addInitScript((k) => {
      window.localStorage.setItem(k, "{ 이건 JSON 이 아니다");
    }, STORAGE.demo);

    const dashboard = await new DashboardPage(app).open();
    await expect(dashboard.totalCustomers).toHaveText("10");
  });

  test("화면이 렌더 중 죽어도 흰 화면 대신 오류 화면과 하단 메뉴가 남는다", async ({ app }) => {
    // 렌더 중 예외가 나면 React 는 트리 전체를 언마운트한다.
    // 그 결과가 흰 화면 하나뿐이면 사용자는 앱이 죽은 건지 느린 건지 모른다.
    // ErrorBoundary 가 그 범위를 화면 하나로 묶어야 한다.
    //
    // 예전 이 자리의 테스트는 정상 대시보드를 열고 글자가 있는지만 봤다 — 아무것도
    // 고장 내지 않았으니 경계가 없어도 통과했다. 이제 실제로 렌더 예외를 일으킨다.
    //
    // 방법: 형태가 틀린 고객 한 명을 저장소에 넣는다. demoStore 는 customers 가
    // 배열인지까지만 확인하므로 통과시키고, 목록 화면이 이름(null)으로 검색 필터를
    // 돌리다 렌더 중에 TypeError 를 던진다. 앱 버전이 바뀌며 저장 형태가 달라지는
    // 상황과 같은 종류의 고장이고, 제품에 테스트 전용 훅을 넣지 않아도 된다.
    await app.addInitScript((k) => {
      window.localStorage.setItem(
        k,
        JSON.stringify({
          customers: [{ id: "broken", name: null, phone: null, grade: "VIP", visitCount: 1, lastVisit: "2026-01-01", memo: "" }],
          coupons: [],
        }),
      );
    }, STORAGE.demo);
    const boundaryLogs: string[] = [];
    app.on("console", (m) => {
      if (m.type() === "error" && m.text().includes("[ErrorBoundary]")) boundaryLogs.push(m.text());
    });

    await app.goto("/customers");

    await expect(app.getByTestId("error-boundary")).toBeVisible();
    // 경계는 Routes 안쪽에 있다 — 하단 메뉴는 살아 있어야 다른 화면으로 빠져나갈 수 있다.
    await expect(app.getByRole("navigation")).toBeVisible();
    // 원인 추적용으로 콘솔에 남긴다는 앱의 약속(ErrorBoundary.componentDidCatch)
    await expect.poll(() => boundaryLogs.length).toBeGreaterThan(0);
  });
});

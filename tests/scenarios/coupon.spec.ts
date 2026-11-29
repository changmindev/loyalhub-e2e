import { test, expect, BUCKETS } from "../fixtures";
import { CouponPage } from "../pages/coupon.page";
import { DashboardPage } from "../pages/dashboard.page";

test.describe("쿠폰 발송", () => {
  test("범위 밖이라는 사실을 화면에 밝힌다", async ({ app }) => {
    const coupon = await new CouponPage(app).open();
    await expect(coupon.smsNotice).toBeVisible();
  });

  test("대상 등급을 바꾸면 대상 수가 따라간다", async ({ app }) => {
    const coupon = await new CouponPage(app).open();

    // 숫자 앞뒤에 경계를 둔다. toContainText("3") 은 '13명' 에도 통과한다.
    await coupon.target("전체").click();
    await expect(coupon.targetCount).toHaveText(new RegExp(`^${BUCKETS.totalCustomers}\\D`));

    await coupon.target("VIP").click();
    await expect(coupon.targetCount).toHaveText(new RegExp(`^${BUCKETS.vip}\\D`));
  });

  test("발송하면 이력에 남고 대시보드가 따라 바뀐다", async ({ app }) => {
    const coupon = await new CouponPage(app).open();
    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory);

    // '전체'(10명)로 보낸다. 시드의 가장 최근 쿠폰이 VIP 3명이라, VIP 로 보내면
    // 발송이 대시보드에 반영되지 않아도 '최근 쿠폰 3' 이 그대로 보여 통과해 버린다.
    await coupon.target("전체").click();
    await coupon.compose("E2E 발송 검증");
    await coupon.send.click();

    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory + 1);
    await expect(coupon.historyItems.first()).toContainText("E2E 발송 검증");

    // 날짜는 YYYY.MM.DD 로 보여야 한다. 저장 형식(YYYY-MM-DD, ISO 타임스탬프)이
    // 그대로 새면 D-18 재발이다. 예전엔 대문자 'T' 가 없는지만 봤는데, 그러면
    // 메시지에 T 가 들어가는 순간 깨지고 '2026-09-12' 같은 날것 날짜는 못 잡는다.
    await expect(coupon.historyItems.first()).toContainText(/\d{4}\.\d{2}\.\d{2}/);
    await expect(coupon.historyItems.first()).not.toContainText(/\d{4}-\d{2}-\d{2}/);

    const dashboard = await new DashboardPage(app).open();
    await expect(dashboard.recentCoupon).toHaveText(String(BUCKETS.totalCustomers));
  });

  test("🔴 발송을 눌러도 문자 요청이 나가지 않는다", async ({ app, baseURL }) => {
    // 이 저장소에서 가장 중요한 테스트다.
    //
    // 실제 발송은 건당 비용이 들고 발신번호 사전등록이 필요하다.
    // 무엇보다 남의 번호로 잘못 나가면 되돌릴 수 없다.
    // "안 나간다"는 주장이 아니라 **측정된 사실**이어야 한다.
    //
    // 특정 경로(/api/send-sms)만 감시하지 않는다. 주소 이름으로 거르는 것도 하지 않는다.
    // 구현이 바뀌어 다른 이름의 주소로 나가기 시작하면 그런 감시는 조용히 무력해진다.
    // 발송하는 동안 생긴 요청 중 '같은 출처의 GET 정적 자산'이 아닌 것은 전부 센다.
    // 데모 모드는 발송 중 요청이 0건이다(실측) — 하나라도 생기면 어디로 갔는지 보여주며 실패한다.
    const origin = new URL(baseURL!).origin;
    const coupon = await new CouponPage(app).open();
    await expect(coupon.historyItems).toHaveCount(BUCKETS.couponHistory);

    const outbound: string[] = [];
    app.on("request", (req) => {
      const url = new URL(req.url());
      const isStaticAsset =
        req.method() === "GET" && url.origin === origin && !url.pathname.startsWith("/api/");
      if (!isStaticAsset) outbound.push(`${req.method()} ${req.url()}`);
    });

    await coupon.target("전체").click();
    await coupon.compose("문자 미발송 검증");
    await coupon.send.click();

    // 이력이 남았다 = 발송 흐름이 실제로 끝까지 돌았다.
    // 이걸 보지 않으면 '아무 일도 안 일어나서' 요청이 0건인 경우와 구분되지 않는다.
    await expect(coupon.historyItems.first()).toContainText("문자 미발송 검증");

    expect(outbound, `발송 중 바깥으로 나간 요청:\n${outbound.join("\n")}`).toEqual([]);
  });

  test("발송 결과를 '보냈다'고 말하지 않는다", async ({ app }) => {
    const coupon = await new CouponPage(app).open();
    await coupon.target("전체").click();
    await coupon.compose("문구 검증");
    await coupon.send.click();

    // 데모인데 '발송 완료'라고 하면 그 자체가 거짓말이다.
    // 예전에는 화면 어딘가의 '데모' 글자만 찾았다. 그러면 발송 전부터 떠 있는
    // 상단 안내문('데모 버전 — 실제 문자는 발송되지 않습니다')에 걸려,
    // 결과 알림이 무엇이라고 말하든 통과했다. 이 테스트는 문구 자체가 대상이라 문구로 본다.
    await expect(
      app.getByText(`데모 — 실제 문자 없이 ${BUCKETS.totalCustomers}명 발송 건으로 기록했습니다`),
    ).toBeVisible();
    await expect(app.getByText(`${BUCKETS.totalCustomers}명에게 발송 완료!`)).toHaveCount(0);
  });
});

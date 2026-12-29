import { expect, test } from "@playwright/test";

test.use({ locale: "ko-KR", launchOptions: { args: ["--disable-webgl"] } });

test("keeps point data and selection available through native controls", async ({
  page
}) => {
  await page.goto("/apps/catalog/#spatial");
  await expect(page.getByText(/3D 그래프를 사용할 수 없습니다/u)).toBeVisible();
  await page
    .getByRole("table", { name: "점 좌표" })
    .getByRole("button", { name: "둑" })
    .press("Space");
  await expect(
    page.getByRole("status", { name: "최근 Stage 이벤트" })
  ).toContainText('"point": "bank"');
});

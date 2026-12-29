import { expect, test } from "@playwright/test";

test("opens a component from the gallery and exposes its current document and event", async ({
  page
}) => {
  await page.goto("/apps/catalog/");
  await expect(
    page.getByRole("heading", { name: "Component catalog" })
  ).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: /Table/u })
    .press("Enter");
  await expect(page.getByRole("heading", { name: "Table" })).toBeFocused();
  const table = page.getByRole("table", { name: "Observations" });
  await expect(table).toBeVisible();

  await page.getByText("Stage document", { exact: true }).click();
  await expect(page.locator("#source")).toContainText('"type": "table"');
  await table.getByRole("button", { name: "Inspect" }).first().press("Enter");
  const status = page.getByRole("status", { name: "Last stage event" });
  await expect(status).toContainText('"type": "row"');

  await page.getByLabel("Variant").selectOption({ label: "Empty" });
  await expect(
    page.getByText("No records match these filters.", { exact: true })
  ).toBeVisible();
  await expect(page.locator("#source")).toContainText('"rows": []');
  await expect(status).toBeEmpty();

  await page.goBack();
  await expect(table).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Component catalog" })
  ).toBeVisible();
});

test.describe("Korean compact catalog", () => {
  test.use({ locale: "ko-KR", viewport: { width: 390, height: 844 } });

  test("opens a bookmarked specimen without horizontal overflow", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#slot");
    await expect(
      page.getByRole("heading", { name: "호스트 슬롯" })
    ).toBeVisible();
    await expect(
      page.getByText("이 슬롯에 제공된 호스트 콘텐츠가 없습니다.", {
        exact: true
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "호스트 슬롯" })
    ).toHaveAttribute("aria-current", "page");
    await page.getByText("Stage 문서", { exact: true }).click();
    await expect(page.locator("#source")).toContainText('"type": "slot"');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});

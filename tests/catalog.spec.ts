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

test("finds components by their capabilities and explains their supported states", async ({
  page
}) => {
  await page.goto("/apps/catalog/");
  const query = page.getByRole("searchbox", { name: "Search components" });
  await query.fill("virtual scrolling");
  await expect(page.locator("#component-results")).toHaveText("1 component");
  const card = page
    .locator("#gallery")
    .getByRole("link", { name: /Data grid/u });
  await expect(card).toBeVisible();
  await expect(page.locator("#gallery").getByRole("link")).toHaveCount(1);
  await query.fill("not-a-component");
  await expect(page.locator("#component-results")).toHaveText("0 components");
  await expect(page.locator("#gallery").getByRole("link")).toHaveCount(0);
  await query.fill("virtual scrolling");
  await card.press("Enter");
  const reference = page.getByRole("region", { name: "Component reference" });
  await expect(reference).toContainText("table.dataGrid");
  await expect(reference).toContainText("Virtual scrolling");
  await expect(reference).toContainText("Host responsibility");
  await expect(reference).toContainText("permission-scoped clipboard");
  await page.goBack();
  await expect(query).toHaveValue("virtual scrolling");
});

test.describe("Localized component reference", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("searches Korean capabilities and reads the localized responsibilities", async ({
    page
  }) => {
    await page.goto("/apps/catalog/");
    await page
      .getByRole("searchbox", { name: "컴포넌트 검색" })
      .fill("가상 스크롤");
    await expect(page.locator("#component-results")).toHaveText("1개 컴포넌트");
    await page
      .locator("#gallery")
      .getByRole("link", { name: /데이터 그리드/u })
      .click();
    const reference = page.getByRole("region", { name: "컴포넌트 참조" });
    await expect(reference).toContainText("지원 상태");
    await expect(reference).toContainText("호스트 책임");
    await expect(reference).toContainText("가상 스크롤");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});

for (const width of [320, 768, 1440]) {
  test(`shows component reference without overflow at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/apps/catalog/#data-grid");
    await expect(
      page.getByRole("region", { name: "Component reference" })
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}

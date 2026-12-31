import { expect, test } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

test("pages the filtered source with stable absolute row indexes and resets on search and sort", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  const previous = page.getByRole("button", { name: "Previous page" });
  const next = page.getByRole("button", { name: "Next page" });
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await expect(grid).toHaveAttribute("aria-rowcount", "641");
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveAttribute(
    "aria-rowindex",
    "2"
  );
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect(
    page.getByText("Page 2 of 32 · Rows 21–40 of 640")
  ).toBeVisible();
  await expect(grid.locator('tr[data-row="SH-51021"]')).toHaveAttribute(
    "aria-rowindex",
    "22"
  );
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveCount(0);
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await expect(page.getByText("Page 1 of 32 · Rows 1–20 of 640")).toBeVisible();
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await expect(grid.locator('tr[data-row="SH-51640"]')).toHaveAttribute(
    "aria-rowindex",
    "2"
  );
  await next.click();
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51001");
  await expect(page.getByText("Page 1 of 1 · Rows 1–1 of 1")).toBeVisible();
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveAttribute(
    "aria-rowindex",
    "2"
  );
  await expect(next).toHaveAttribute("aria-disabled", "true");
});

test("keeps range selection and clipboard scoped to the visible page", async ({
  page,
  context
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await grid.getByRole("gridcell", { name: "SH-51001" }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Copy selection" })
  ).toHaveAttribute("aria-disabled", "true");
  await grid.getByRole("gridcell", { name: "SH-51021" }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await page.getByRole("button", { name: "Copy selection" }).click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toMatch(/^SH-51021\t/u);
});

test("rejects a paste rectangle extending beyond the current page", async ({
  page,
  context
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await page.locator("schema-stage").evaluate((node) => {
    const stage = node.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing source-grid host");
    }
    stage.options = {
      ...stage.options,
      gridPaste: {
        documentId: "shipments-page",
        tables: new Map([["outbound", new Set(["cartons"])]]),
        onApply: () => {
          throw new Error("Unexpected page-crossing paste");
        }
      }
    };
  });
  await grid.getByRole("gridcell", { name: "SH-51001" }).click();
  await page.keyboard.press("Control+End");
  await expect(
    grid.locator('tr[data-row="SH-51020"] td[data-range-column="cartons"]')
  ).toBeFocused();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("91\n92");
  });
  await page.keyboard.press("ControlOrMeta+V");
  await expect(
    page.getByText("Paste rejected. No changes applied.")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply paste" })).toHaveCount(
    0
  );
});

test.describe("Korean compact paging", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("shows localized page positions without overflowing the viewport", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "페이지별 배송" });
    await page.getByRole("button", { name: "다음 페이지" }).click();
    await expect(
      page.getByText("2/32 페이지 · 전체 640개 중 21–40행")
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});

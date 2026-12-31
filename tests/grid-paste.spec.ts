import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { parseStageDocument } from "@schema-stage/core";

const paste = async (page: Page, text: string) => {
  await page.evaluate(async (value) => {
    await navigator.clipboard.writeText(value);
  }, text);
  await page.keyboard.press("ControlOrMeta+V");
};

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
});

const gallery = async (page: Page) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Cell range" });
  return page.getByRole("grid", { name: "Outbound shipments" });
};

test("previews sorted and filtered carton updates and applies them atomically", async ({
  page
}) => {
  const grid = await gallery(page);
  await page
    .getByRole("searchbox", { name: "Filter rows" })
    .fill("Gimpo fulfilment");
  await grid.getByRole("button", { name: "Cartons" }).click();
  const rows = grid.locator("tr[data-row]");
  const first = await rows.nth(0).getAttribute("data-row");
  const second = await rows.nth(1).getAttribute("data-row");
  await rows.nth(0).locator("td[data-range-column=cartons]").click();
  await paste(page, "91\n92");
  const preview = page.getByRole("region", { name: "Paste preview" });
  await expect(preview.getByRole("row").nth(1)).toContainText(first ?? "");
  await expect(preview.getByRole("row").nth(2)).toContainText(second ?? "");
  await page.getByRole("button", { name: "Apply paste" }).click();
  await expect(page.getByText("Paste applied.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Filter rows" }).fill(first ?? "");
  await expect(grid.locator("td[data-range-column=cartons]")).toHaveText("91");
  await page.getByRole("searchbox", { name: "Filter rows" }).fill(second ?? "");
  await expect(grid.locator("td[data-range-column=cartons]")).toHaveText("92");
  await page.getByText("Stage document", { exact: true }).click();
  const source = parseStageDocument(
    JSON.parse((await page.locator("#source").textContent()) ?? "null")
  );
  const table = source.layout.find((node) => node.type === "table");
  const column = table?.columns.findIndex(({ id }) => id === "cartons") ?? -1;
  expect(
    table?.rows.find(({ id }) => id === first)?.cells[column]
  ).toMatchObject({ value: 91 });
  expect(
    table?.rows.find(({ id }) => id === second)?.cells[column]
  ).toMatchObject({ value: 92 });
});

test("rejects unauthorized columns, invalid batches, stale projections, and cancellation", async ({
  page
}) => {
  const grid = await gallery(page);
  const first = grid.locator('tr[data-row="SH-51001"]');
  await first.locator("td[data-range-column=status]").click();
  await paste(page, "overwrite");
  await expect(
    page.getByText("Paste rejected. No changes applied.")
  ).toBeVisible();
  const cartons = first.locator("td[data-range-column=cartons]");
  await cartons.click();
  await paste(page, "91\t92");
  await expect(
    page.getByText("Paste rejected. No changes applied.")
  ).toBeVisible();
  await cartons.click();
  await paste(page, "91\nnot a number");
  await page.getByRole("button", { name: "Apply paste" }).click();
  await expect(
    page.getByText("Paste rejected. No changes applied.")
  ).toBeVisible();
  await expect(cartons).toHaveText("5");
  await cartons.click();
  await paste(page, "91");
  await page.getByRole("button", { name: "Cancel paste" }).click();
  await expect(page.getByRole("button", { name: "Apply paste" })).toHaveCount(
    0
  );
  await expect(cartons).toHaveText("5");
  await cartons.click();
  await paste(page, "91");
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51002");
  await expect(page.getByText("The grid changed. Paste again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply paste" })).toHaveCount(
    0
  );
});

test("keeps an applied carton value when a row action updates the document", async ({
  page
}) => {
  const grid = await gallery(page);
  const row = grid.locator('tr[data-row="SH-51001"]');
  const cartons = row.locator("td[data-range-column=cartons]");
  await cartons.click();
  await paste(page, "91");
  await page.getByRole("button", { name: "Apply paste" }).click();
  await expect(cartons).toHaveText("91");
  await row.getByRole("button", { name: "Inspect" }).click();
  await expect(cartons).toHaveText("91");
});

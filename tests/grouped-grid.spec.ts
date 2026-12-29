import { expect, test } from "@playwright/test";

import { initialShipments, shipmentDocument } from "../examples/shipments.ts";

test("groups matching rows and sorts groups and their members by the active column", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByLabel("Variant").selectOption({ label: "Grouped by status" });
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const status = grid.getByRole("button", { name: "Status", exact: true });
  const group = grid.getByRole("button", { name: "Status: Awaiting pickup" });
  const waiting = initialShipments.filter(
    ({ status: value }) => value === "waiting"
  );
  const sum = waiting.reduce((total, row) => total + row.cartons, 0);
  await expect(grid.getByRole("button", { name: /^Status: /u })).toHaveCount(3);
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await expect(group).toHaveAccessibleDescription(
    `${waiting.length} rows · Cartons total: ${sum}`
  );
  await expect(grid).toHaveAttribute("aria-rowcount", "4");

  await status.press("Enter");
  await expect(
    grid.getByRole("button", { name: /^Status: /u }).first()
  ).toHaveAccessibleName("Status: Awaiting pickup");
  await group.press("Space");
  await expect(group).toBeFocused();
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await expect(grid).toHaveAttribute(
    "aria-rowcount",
    String(waiting.length + 4)
  );
  expect(await grid.getByRole("row").count()).toBeLessThan(25);
  const cartons = grid.getByRole("button", { name: "Cartons" });
  await cartons.press("Enter");
  waiting.sort((left, right) => left.cartons - right.cartons);
  const [first] = waiting;
  await expect(grid.getByRole("row").nth(3)).toContainText(first.id);

  const filter = page.getByRole("searchbox", { name: "Filter rows" });
  await filter.fill("Awaiting pickup");
  await expect(group).toHaveAccessibleDescription(
    `${waiting.length} rows · Cartons total: ${sum}`
  );
  await filter.fill("SH-51003");
  await expect(group).toHaveAccessibleDescription("1 row · Cartons total: 39");
  await expect(group).toHaveAttribute("aria-expanded", "true");
  const inspect = grid.getByRole("button", { name: "Inspect" });
  await inspect.press("Enter");
  await expect(inspect).toHaveAttribute("aria-pressed", "true");
  await expect(inspect).toBeFocused();
  await group.press("Space");
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await expect(group).toBeFocused();
  await expect(inspect).toHaveCount(0);
  await group.press("Space");
  await expect(inspect).toHaveAttribute("aria-pressed", "true");

  await filter.fill("No matching group");
  await expect(group).toHaveCount(0);
  await expect(
    page.getByText("No shipments match your filters.", { exact: true })
  ).toBeVisible();
});

test("recalculates grouped totals after the React host updates a shipment", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Shipments" }).click();
  await page.getByRole("checkbox", { name: "Group by status" }).check();
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51003");
  const group = page.getByRole("button", { name: "Status: Awaiting pickup" });
  await expect(group).toHaveAccessibleDescription("1 row · Cartons total: 39");
  await group.click();
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await edit.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("spinbutton", { name: "Cartons" }).fill("84");
  await dialog.getByRole("button", { name: "Save cartons" }).click();
  await expect(dialog).toBeHidden();
  await expect(group).toHaveAccessibleDescription("1 row · Cartons total: 84");
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await expect(edit).toBeFocused();
});

test("opens a grouped shipment document in the standalone viewer", async ({
  page
}) => {
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "grouped-shipments.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify(shipmentDocument("en", { grouped: true }))
    )
  });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51003");
  await page
    .getByRole("button", { name: "Status: Awaiting pickup" })
    .press("Enter");
  await page.getByRole("button", { name: "Inspect" }).press("Enter");
  await expect(page.locator("pre")).toContainText("SH-51003");
});

test("distinguishes exact typed keys with visually identical labels", async ({
  page
}) => {
  const document = shipmentDocument("en", { rows: [] });
  document.layout = [
    {
      type: "table",
      id: "typed",
      title: "Typed records",
      columns: [
        { id: "key", label: "Key" },
        { id: "label", label: "Record" }
      ],
      dataGrid: { groupBy: { column: "key", summaries: [{ type: "count" }] } },
      rows: [
        { id: "a", cells: [{ value: 1 }, { value: "Numeric record" }] },
        { id: "b", cells: [{ value: "1" }, { value: "Text record" }] },
        { id: "c", cells: [{ value: "" }, { value: "Empty record" }] },
        { id: "d", cells: [{ value: " " }, { value: "Space record" }] }
      ]
    }
  ];
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "typed-records.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document))
  });
  const table = page.getByRole("table", { name: "Typed records" });
  await table.getByRole("button", { name: "Key: Number 1" }).press("Space");
  await expect(
    table.getByRole("cell", { name: "Numeric record" })
  ).toBeVisible();
  await expect(table.getByRole("cell", { name: "Text record" })).toHaveCount(0);
  await table.getByRole("button", { name: 'Key: Text "1"' }).press("Space");
  await expect(table.getByRole("cell", { name: "Text record" })).toBeVisible();
  await expect(
    table.getByRole("button", { name: 'Key: Text ""' })
  ).toBeVisible();
  await expect(
    table.getByRole("button", { name: 'Key: Text "\\u{20}"' })
  ).toBeVisible();
});

test.describe("Grouped Korean mobile catalog", () => {
  test.use({
    colorScheme: "dark",
    hasTouch: true,
    locale: "ko-KR",
    viewport: { width: 390, height: 844 }
  });

  test("shows summaries and expands members without document overflow", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page.getByLabel("변형").selectOption({ label: "상태별 그룹" });
    const group = page.getByRole("button", { name: "상태: 수거 대기" });
    await expect(group).toHaveAccessibleDescription(/개 행 · 상자 수 합계/u);
    await page.getByRole("searchbox", { name: "행 필터" }).fill("SH-51003");
    await group.tap();
    await expect(page.getByRole("cell", { name: "SH-51003" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

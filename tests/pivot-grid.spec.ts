import { expect, test } from "@playwright/test";

import { shipmentPivotDocument } from "../examples/shipments.ts";

test("pivots the catalog source and filters totals without exposing record actions", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByLabel("Variant")
    .selectOption({ label: "Carton totals by status and centre" });
  const table = page.getByRole("table", { name: "Shipment carton totals" });
  await expect(table).toHaveAccessibleDescription(
    "Cartons sum by Status and Distribution centre"
  );
  await expect(
    table.getByRole("columnheader", { name: "Gimpo fulfilment" })
  ).toBeVisible();
  await expect(
    table.getByRole("row").last().getByRole("cell").last()
  ).toHaveText("26191");
  await expect(table.getByRole("button", { name: "Inspect" })).toHaveCount(0);
  const filter = page.getByRole("searchbox", { name: "Filter rows" });
  await filter.fill("SH-51003");
  await expect(filter).toBeFocused();
  await expect(
    table.getByRole("rowheader", { name: "Awaiting pickup" })
  ).toBeVisible();
  await expect(
    table.getByRole("rowheader", { name: "Dispatched" })
  ).toHaveCount(0);
  await expect(
    table.getByRole("row").last().getByRole("cell").last()
  ).toHaveText("39");

  await filter.fill("No matching shipment");
  await expect(
    page.getByText("No shipments match your filters.", { exact: true })
  ).toBeVisible();
  await expect(
    table.getByRole("row").last().getByRole("cell").last()
  ).toContainText("No value");
});

test("refreshes the React pivot after the host edits the original record", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Shipments", exact: true }).click();
  await page
    .getByText("Carton totals by status and centre", { exact: true })
    .click();
  const pivot = page.getByRole("region", { name: "Shipment carton totals" });
  const source = page.getByRole("region", { name: "Outbound shipments" });
  const filters = page.getByRole("searchbox", { name: "Filter rows" });
  await filters.nth(0).fill("SH-51003");
  await filters.nth(1).fill("SH-51003");
  const edit = source.getByRole("button", { name: "Edit", exact: true });
  await edit.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("spinbutton", { name: "Cartons" }).fill("84");
  await dialog.getByRole("button", { name: "Save cartons" }).click();
  await expect(
    pivot.getByRole("row").last().getByRole("cell").last()
  ).toHaveText("84");
  await expect(edit).toBeFocused();
  await expect(pivot.getByRole("button", { name: "Edit" })).toHaveCount(0);
});

test("pages wide pivots with stable focus and typed headers in the standalone viewer", async ({
  page
}) => {
  const document = shipmentPivotDocument("en", []);
  const rows = Array.from({ length: 14 }, (_, index) => ({
    id: `r-${index}`,
    cells: [
      { value: index < 2 ? 1 : "1" },
      { value: index === 1 ? "0" : index },
      { value: index === 1 ? "8" : index }
    ]
  }));
  document.layout = [
    {
      type: "table",
      id: "pivot-test",
      title: "Wide pivot",
      columns: [
        { id: "bucket", label: "Bucket" },
        { id: "category", label: "Category" },
        { id: "value", label: "Value" }
      ],
      rows,
      dataGrid: {
        pivot: {
          row: "bucket",
          column: "category",
          summary: { type: "sum", column: "value" }
        }
      }
    }
  ];
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "wide-pivot.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document))
  });
  const table = page.getByRole("table", { name: "Wide pivot" });
  await expect(table).toHaveAttribute("aria-colcount", "16");
  await expect(table.getByRole("columnheader")).toHaveCount(14);
  const numeric = table.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: "Number 1", exact: true })
  });
  await expect(numeric.getByRole("cell").nth(0)).toHaveText("0");
  await expect(numeric.getByRole("cell").nth(1)).toContainText("No value");
  await expect(numeric.getByRole("cell").nth(2)).toContainText(
    "No matching rows"
  );
  const next = page.getByRole("button", { name: "Next columns" });
  await next.press("Enter");
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await expect(
    table.getByRole("columnheader", { name: "Number 12" })
  ).toHaveAttribute("aria-colindex", "14");
  await expect(
    table.getByRole("rowheader", { name: 'Text "1"', exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Previous columns" }).press("Enter");
  await expect(
    table.getByRole("columnheader", { name: "Number 0" })
  ).toHaveAttribute("aria-colindex", "2");
  await next.focus();
  const viewport = page.getByRole("region", { name: "Wide pivot" });
  await viewport.evaluate(
    (element, replacement) => {
      const stage = element.closest("schema-stage");
      if (!stage) {
        throw new Error("Missing native stage.");
      }
      stage.document = replacement;
    },
    {
      ...document,
      layout: document.layout.map((entry) =>
        entry.type === "table" ? { ...entry, rows: rows.slice(0, 10) } : entry
      )
    }
  );
  await expect(next).toHaveCount(0);
  await expect(viewport).toBeFocused();
});

test.describe("Korean mobile pivot", () => {
  test.use({
    colorScheme: "dark",
    locale: "ko-KR",
    viewport: { width: 390, height: 844 }
  });

  test("keeps large numeric totals at the fixed row height", async ({
    page
  }) => {
    const document = shipmentPivotDocument("ko", []);
    document.layout = [
      {
        type: "table",
        id: "large",
        title: "큰 합계",
        columns: [
          { id: "bucket", label: "행" },
          { id: "category", label: "열" },
          { id: "value", label: "합계" }
        ],
        rows: Array.from({ length: 70 }, (_, index) => ({
          id: `row-${index}`,
          cells: [
            { value: `R${index}` },
            { value: index % 15 },
            { value: index % 2 === 0 ? 1e100 : 100 }
          ]
        })),
        dataGrid: {
          pivot: {
            row: "bucket",
            column: "category",
            summary: { type: "sum", column: "value" }
          }
        }
      }
    ];
    await page.goto("http://127.0.0.1:4174/");
    await page.locator('input[type="file"]').setInputFiles({
      name: "large-pivot.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(document))
    });
    const viewport = page.getByRole("region", { name: "큰 합계" });
    await viewport.press("End");
    await expect(
      viewport.getByRole("rowheader", { name: "R69" })
    ).toBeVisible();
    const heights = await viewport.evaluate((element) =>
      Array.from(
        element.querySelectorAll("tr[aria-rowindex]"),
        (row) => row.getBoundingClientRect().height
      )
    );
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBeGreaterThan(0);
    expect(heights.length).toBeLessThan(24);
  });

  test("keeps page overflow bounded and supports keyboard horizontal scroll", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByLabel("변형")
      .selectOption({ label: "상태 및 물류 센터별 상자 합계" });
    const region = page.getByRole("region", { name: "출고 상자 합계" });
    await region.press("ArrowRight");
    await expect(region).toBeFocused();
    await expect
      .poll(
        async () => await region.evaluate((viewport) => viewport.scrollLeft)
      )
      .toBeGreaterThan(0);
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth
    );
    expect(width).toBe(390);
    await expect(
      region.getByRole("rowheader", { name: "출고 완료" })
    ).toBeVisible();
  });
});

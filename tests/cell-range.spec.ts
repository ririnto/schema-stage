import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import type { StageDocument } from "@schema-stage/core";

import { shipmentDocument } from "../examples/shipments.ts";

const galleryRange = async (page: Page) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({
    label: "Cell range"
  });
  return page.getByRole("grid", { name: "Outbound shipments" });
};

const cell = (grid: Locator, row: string, column: string) =>
  grid.locator(`[data-row="${row}"] [data-range-column="${column}"]`);

const selected = (grid: Locator) =>
  grid.getByRole("gridcell", { selected: true });

const requireGeometry = <T>(rect: T | null) => {
  if (rect === null) {
    throw new Error("Missing cell geometry.");
  }
  return rect;
};

test("selects a shipment rectangle by dragging and preserves its IDs on sort", async ({
  page
}) => {
  const grid = await galleryRange(page);
  const first = cell(grid, "SH-51001", "shipment");
  const last = cell(grid, "SH-51003", "destination");
  await expect(first).toHaveAttribute("tabindex", "0");
  await expect(grid.locator('td[tabindex="0"]')).toHaveCount(1);
  await expect(first).toBeInViewport();
  await expect(last).toBeInViewport();
  const start = requireGeometry(await first.boundingBox());
  const end = requireGeometry(await last.boundingBox());
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
    steps: 8
  });
  await page.mouse.up();
  await expect(selected(grid)).toHaveCount(9);
  await expect(last).toBeFocused();
  await expect(
    page.getByText("Selection: 3 × 3 (rows × columns)")
  ).toBeVisible();
  await expect(first.locator("div")).toHaveCSS("outline-style", "dashed");
  await expect(
    grid.getByRole("button", { name: "Inspect" }).first()
  ).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-5100");
  const sort = grid.getByRole("button", { name: "Cartons", exact: true });
  await sort.click();
  await expect(sort).toBeFocused();
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText("Selection: 5 × 3 (rows × columns)")
  ).toBeVisible();

  await page.getByText("Columns", { exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Destination", exact: true })
    .uncheck();
  await expect(
    page.getByText("Selection: 1 × 1 (rows × columns)")
  ).toBeVisible();
  await expect(first).toHaveAttribute("aria-selected", "true");
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51003");
  await expect(selected(grid)).toHaveCount(0);
  await expect(page.getByText("No cells selected")).toBeVisible();
});

test("extends across the virtual window and returns to the anchor", async ({
  page
}) => {
  const grid = await galleryRange(page);
  const first = cell(grid, "SH-51001", "shipment");
  await first.focus();
  await page.keyboard.press("Control+Shift+End");
  const end = cell(grid, "SH-51640", "cartons");
  await expect(end).toBeFocused();
  await expect(end).toBeInViewport();
  await expect(first).toHaveCount(0);
  await expect(
    page.getByText("Selection: 640 × 5 (rows × columns)")
  ).toBeVisible();
  await page.keyboard.press("Control+Shift+Home");
  await expect(first).toBeFocused();
  await expect(selected(grid)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(first).toBeFocused();
  await expect(selected(grid)).toHaveCount(0);

  const viewport = page.getByRole("region", { name: "Outbound shipments" });
  await viewport.evaluate((region) => {
    region.scrollTop = region.scrollHeight;
  });
  await expect(viewport).toBeFocused();
  await page.keyboard.press("Shift+ArrowDown");
  await expect(cell(grid, "SH-51002", "shipment")).toBeFocused();
  await expect(
    page.getByText("Selection: 2 × 1 (rows × columns)")
  ).toBeVisible();
});

test("reprojects source addresses after a host replaces the row and column order", async ({
  page
}) => {
  const grid = await galleryRange(page);
  const first = cell(grid, "SH-51001", "shipment");
  const last = cell(grid, "SH-51002", "destination");
  await first.click();
  await last.click({ modifiers: ["Shift"] });
  await expect(selected(grid)).toHaveCount(6);

  const input = shipmentDocument("en", { cellRange: true });
  const replacement = {
    ...input,
    layout: input.layout.map((node) => {
      if (node.type !== "table") {
        return node;
      }
      const [a, b, c, ...remaining] = node.rows;
      return {
        ...node,
        dataGrid: {
          cellRange: true as const,
          columns: [{ id: "destination" }]
        },
        rows: [b, c, a, ...remaining]
      };
    })
  };
  await grid.evaluate((table, document) => {
    const stage = table.closest("schema-stage");
    if (stage) {
      stage.document = document;
    }
  }, replacement);
  await expect(selected(grid)).toHaveCount(6);
  await expect(cell(grid, "SH-51003", "destination")).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(cell(grid, "SH-51003", "status")).toHaveAttribute(
    "aria-selected",
    "false"
  );
  await expect(last).toBeFocused();

  await grid.evaluate(
    (table, document) => {
      const stage = table.closest("schema-stage");
      if (stage) {
        stage.document = document;
      }
    },
    {
      ...replacement,
      events: [...replacement.events, "inspect-destination"],
      layout: replacement.layout.map((node) =>
        node.type === "table"
          ? {
              ...node,
              rows: node.rows.map((row) =>
                row.id === "SH-51002"
                  ? {
                      ...row,
                      cells: row.cells.map((value, index) =>
                        index === 2
                          ? {
                              value: "Inspect destination",
                              event: "inspect-destination"
                            }
                          : value
                      )
                    }
                  : row
              )
            }
          : node
      )
    }
  );
  await expect(
    grid.getByRole("button", { name: "Inspect destination" })
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Outbound shipments" })
  ).toBeFocused();
  await expect(selected(grid)).toHaveCount(1);
  await expect(first).toHaveAttribute("aria-selected", "true");
});

test("selects expanded leaves and skips actions in the standalone viewer", async ({
  page
}) => {
  const document: StageDocument = {
    ...shipmentDocument("en"),
    layout: [
      {
        type: "table",
        id: "outbound",
        title: "Grouped dispatch",
        columns: [
          { id: "status", label: "Status" },
          { id: "shipment", label: "Shipment" },
          { id: "cartons", label: "Cartons" }
        ],
        dataGrid: {
          cellRange: true,
          groupBy: { column: "status", summaries: [{ type: "count" }] }
        },
        rows: [
          {
            id: "a",
            cells: [
              { value: "Ready" },
              { value: "Inspect A", event: "inspect-shipment" },
              { value: 4 }
            ]
          },
          {
            id: "b",
            cells: [{ value: "Held" }, { value: "Shipment B" }, { value: 6 }]
          }
        ]
      }
    ]
  };
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "dispatch-range.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document))
  });
  const grid = page.getByRole("grid", { name: "Grouped dispatch" });
  const ready = grid.getByRole("button", { name: "Status: Ready" });
  const held = grid.getByRole("button", { name: "Status: Held" });
  await ready.click();
  await held.click();
  await cell(grid, "a", "status").click();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(cell(grid, "a", "cartons")).toBeFocused();
  await page.keyboard.press("Shift+ArrowDown");
  await expect(cell(grid, "b", "cartons")).toBeFocused();
  await expect(selected(grid)).toHaveCount(5);
  const inspect = grid.getByRole("button", { name: "Inspect A" });
  await expect(
    grid.getByRole("gridcell", { name: "Inspect A" })
  ).not.toHaveAttribute("aria-selected");
  await inspect.press("Enter");
  await expect(page.locator("pre")).toContainText(
    '"event": "inspect-shipment"'
  );
  await ready.click();
  await expect(selected(grid)).toHaveCount(1);
  await expect(cell(grid, "b", "cartons")).toHaveAttribute(
    "aria-selected",
    "true"
  );
});

test("retains the range across a permitted edit in the Astryx shipment host", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Shipments" }).click();
  await page.getByRole("checkbox", { name: "Select cell ranges" }).check();
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  const cartons = cell(grid, "SH-51003", "cartons");
  await cartons.click();
  await page.keyboard.press("Shift+ArrowDown");
  const edit = grid
    .locator('[data-row="SH-51003"]')
    .getByRole("button", { name: "Edit" });
  await expect(
    grid.locator('[data-row="SH-51001"]').getByRole("button", { name: "Edit" })
  ).toHaveCount(0);
  await edit.press("Enter");
  const dialog = page.getByRole("dialog", { name: /SH-51003/u });
  await dialog.getByRole("spinbutton", { name: "Cartons" }).fill("84");
  await dialog.getByRole("button", { name: "Save cartons" }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(cartons).toHaveText("84");
  await expect(cartons).toHaveAttribute("aria-selected", "true");
  await expect(selected(grid)).toHaveCount(2);
  await expect(edit).toBeFocused();
});

test.describe("Korean mobile dark gallery", () => {
  test.use({
    colorScheme: "dark",
    hasTouch: true,
    locale: "ko-KR",
    viewport: { width: 390, height: 844 }
  });

  test("taps and extends a range within its scrollable region", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "셀 범위" });
    const grid = page.getByRole("grid", { name: "출고 배송" });
    const first = cell(grid, "SH-51001", "shipment");
    await first.tap();
    await expect(first).toBeFocused();
    await expect(page.getByText("선택 범위: 1행 × 1열")).toBeVisible();
    await page.keyboard.press("Shift+End");
    const cartons = cell(grid, "SH-51001", "cartons");
    await expect(cartons).toBeFocused();
    await expect(cartons).toBeInViewport();
    await expect(page.getByText("선택 범위: 1행 × 5열")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

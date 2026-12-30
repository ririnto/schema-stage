import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { shipmentDocument } from "../examples/shipments.ts";
import type { SchemaStageElement } from "../packages/web/src/index.js";

const gallery = async (page: Page, label: string) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({ label });
};

const tracking = async (page: Page) => {
  const region = page.getByRole("region", { name: "Outbound shipments" });
  await region.evaluate((element) => {
    element.scrollLeft = 380;
    element.scrollTop = 500;
  });
  await expect
    .poll(
      async () =>
        await region.evaluate((element) => {
          const header = element.querySelector("th[data-grid-pinned]");
          const cell = element.querySelector("tbody td[data-grid-pinned]");
          const left =
            element.getBoundingClientRect().left + element.clientLeft;
          return [header, cell].map((target) =>
            Math.round((target?.getBoundingClientRect().left ?? 0) - left)
          );
        })
    )
    .toEqual([0, 0]);
};

test("pins leading columns with aligned sticky headers and virtual cells, then restores the authored order", async ({
  page
}) => {
  await gallery(page, "Priority columns");
  const table = page.getByRole("table", { name: "Outbound shipments" });
  const header = table.getByRole("columnheader");
  const name = "Resize Destination";
  await table.getByRole("separator", { name }).press("ArrowRight");
  await table.getByRole("button", { name: "Cartons" }).click();
  const filter = page.getByRole("searchbox", { name: "Filter rows" });
  await filter.fill("Gimpo fulfilment");
  const columns = page.getByText("Columns", { exact: true });
  await columns.click();
  const pin = page.getByRole("button", { name: "Pin Destination" });
  await pin.press("Space");
  await expect(pin).toBeFocused();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expect(header.first()).toContainText("Destination");
  await expect(header.first()).toHaveCSS("width", "244px");
  await expect(
    table.getByRole("columnheader", { name: /Cartons/u })
  ).toHaveAttribute("aria-sort", "ascending");
  await expect(filter).toHaveValue("Gimpo fulfilment");
  await columns.click();
  await tracking(page);
  await columns.click();
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await expect(header.first()).toContainText("Shipment");
});

test("retains range endpoints and copies in accepted pinned order", async ({
  page,
  context
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
  await gallery(page, "Cell range");
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  const row = grid.locator('[data-row="SH-51001"]');
  await row.getByRole("gridcell", { name: "SH-51001" }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Pin Status" }).click();
  await page.getByText("Columns", { exact: true }).click();
  await expect(grid.getByRole("columnheader").first()).toContainText("Status");
  await expect(row.getByRole("gridcell", { selected: true })).toHaveCount(2);
  await page.getByRole("button", { name: "Copy selection" }).click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe("Dispatched\tSH-51001");
});

const setDestinationLink = async (grid: Locator) => {
  const document = shipmentDocument("en", { cellRange: true });
  const linked = {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "table"
        ? {
            ...node,
            rows: node.rows.map((row) =>
              row.id === "SH-51001"
                ? {
                    ...row,
                    cells: row.cells.map((value, index) =>
                      index === 2
                        ? { value: "Details", destination: "details" }
                        : value
                    )
                  }
                : row
            )
          }
        : node
    )
  };
  await grid.evaluate((element, source) => {
    const host = element.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Expected a Stage host");
    }
    host.options = {
      ...host.options,
      links: new Map([["details", { href: "/details" }]]),
      document: source
    };
  }, linked);
};

const focusCases = [
  { content: "range cell", pick: (cell: Locator) => cell, setup: undefined },
  {
    content: "cell link",
    pick: (cell: Locator) => cell.getByRole("link", { name: "Details" }),
    setup: setDestinationLink
  }
];

for (const { content, pick, setup } of focusCases) {
  test(`keeps a focused ${content} visible when the host grows the pinned area`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 650, height: 844 });
    await gallery(page, "Cell range");
    await page.getByText("Columns", { exact: true }).click();
    await page.getByRole("button", { name: "Pin Shipment" }).click();
    await page.getByText("Columns", { exact: true }).click();
    const grid = page.getByRole("grid", { name: "Outbound shipments" });
    await setup?.(grid);
    const cell = grid.locator('tr[data-row="SH-51001"] td:nth-child(3)');
    const target = pick(cell);
    await target.focus();
    const viewport = page.getByRole("region", { name: "Outbound shipments" });
    await viewport.evaluate((element) => {
      element.scrollLeft = 120;
    });
    await grid.evaluate((element) => {
      const host = element.closest<SchemaStageElement>("schema-stage");
      const policy = host?.options.columnPinning;
      if (!host || !policy) {
        throw new Error("Expected a host pin policy");
      }
      host.options = {
        ...host.options,
        columnPinning: {
          ...policy,
          tables: new Map([["outbound", ["shipment", "status"]]])
        }
      };
    });
    await expect(grid.locator("th[data-grid-pinned]")).toHaveCount(2);
    await expect(target).toBeFocused();
    await expect
      .poll(
        async () =>
          await target.evaluate((element) => {
            const area = element.closest(".stage-data-viewport");
            const pin = area?.querySelector(
              'tr[data-row="SH-51001"] td[data-grid-pin-edge]'
            );
            if (!pin) {
              return false;
            }
            return (
              element.getBoundingClientRect().left >=
              pin.getBoundingClientRect().right - 1
            );
          })
      )
      .toBe(true);
  });
}

test("preserves the visible resize handle of a wide column when the host adds a pin", async ({
  page
}) => {
  await page.setViewportSize({ width: 650, height: 844 });
  await gallery(page, "Priority columns");
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Pin Shipment" }).click();
  await page.getByText("Columns", { exact: true }).click();
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  await grid.evaluate((element) => {
    const host = element.closest<SchemaStageElement>("schema-stage");
    const sizing = host?.options.columnSizing;
    if (!host || !sizing) {
      throw new Error("Expected a host sizing policy");
    }
    host.options = {
      ...host.options,
      columnSizing: {
        ...sizing,
        tables: new Map([["outbound", new Map([["destination", 600]])]])
      }
    };
  });
  const handle = grid.getByRole("separator", { name: "Resize Destination" });
  await expect(handle).toHaveAttribute("aria-valuenow", "600");
  await handle.focus();
  const viewport = page.getByRole("region", { name: "Outbound shipments" });
  await viewport.evaluate((element) => {
    element.scrollLeft = 356;
  });
  await grid.evaluate((element) => {
    const host = element.closest<SchemaStageElement>("schema-stage");
    const policy = host?.options.columnPinning;
    if (!host || !policy) {
      throw new Error("Expected a host pin policy");
    }
    host.options = {
      ...host.options,
      columnPinning: {
        ...policy,
        tables: new Map([["outbound", ["shipment", "status"]]])
      }
    };
  });
  await expect(grid.locator("th[data-grid-pinned]")).toHaveCount(2);
  await expect(handle).toBeFocused();
  await expect
    .poll(
      async () =>
        await handle.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return element.contains(
            element.ownerDocument.elementFromPoint(
              x + width / 2,
              y + height / 2
            )
          );
        })
    )
    .toBe(true);
});

test("restores pins from the hosted viewer and preserves its fixed hierarchy column", async ({
  page
}) => {
  const viewer = "http://127.0.0.1:4174";
  const document = shipmentDocument("en", { grouped: true });
  await page.route(`${viewer}/stage.json`, async (route) => {
    await route.fulfill({
      json: { version: 1, document, pinnableTables: ["outbound"] }
    });
  });
  await page.goto(viewer);
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const group = grid.getByRole("button", { name: "Status: Dispatched" });
  await group.click();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Pin Cartons" }).click();
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(grid.getByRole("columnheader").first()).toContainText("Cartons");

  await gallery(page, "Fulfilment routes");
  const tree = page.getByRole("treegrid", { name: "Fulfilment routes" });
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Pin Cartons" }).click();
  await expect(tree.getByRole("columnheader").first()).toContainText(
    "Centre, route or shipment"
  );
  await expect(tree.getByRole("columnheader").nth(1)).toContainText("Cartons");
});

test.describe("Korean dark mobile", () => {
  test.use({
    colorScheme: "dark",
    locale: "ko-KR",
    hasTouch: true,
    viewport: { width: 390, height: 844 }
  });

  test("keeps scrolling space when multiple pinned columns cannot fit", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "우선 표시 열" });
    const grid = page.getByRole("table", { name: "출고 배송" });
    await page.getByText("열 표시", { exact: true }).tap();
    await page.getByRole("button", { name: "배송 번호 고정" }).tap();
    await page.getByRole("button", { name: "배송지 고정" }).tap();
    await expect(
      page.getByText("다른 열을 볼 수 있도록 일부 고정 열은 함께 스크롤됩니다.")
    ).toBeVisible();
    await expect(grid.locator("th[data-grid-pinned]")).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

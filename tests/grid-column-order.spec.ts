import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import type { StageDocument } from "@schema-stage/core";

import { shipmentDocument } from "../examples/shipments.ts";

const gallery = async (page: Page, label: string) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({ label });
};

const centre = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Missing column control geometry.");
  }
  return {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + box.height / 2)
  };
};

const expectColumns = async (grid: Locator, labels: string[]) => {
  await expect
    .poll(
      async () =>
        await grid
          .getByRole("columnheader")
          .evaluateAll((headers) =>
            headers.map(
              (header) =>
                header.querySelector("button span")?.textContent ??
                header.textContent
            )
          )
    )
    .toEqual(labels);
};

const startOrder = [
  "Shipment",
  "Destination",
  "Cartons",
  "Status",
  "Distribution centre",
  "Actions"
];

test("previews and cancels by keyboard then applies a stable column order with active widths, sort and filter", async ({
  page
}) => {
  await gallery(page, "Priority columns");
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const head = grid.getByRole("columnheader");
  await expectColumns(grid, startOrder);
  const resize = grid.getByRole("separator", { name: "Resize Destination" });
  await resize.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "244");
  const search = page.getByRole("searchbox", { name: "Filter rows" });
  await search.fill("Gimpo fulfilment");
  await grid.getByRole("button", { name: "Cartons" }).click();
  const first = grid.getByRole("row").nth(1);
  const before = await first.getAttribute("data-row");
  await page.getByText("Columns", { exact: true }).click();
  const move = page.getByRole("button", { name: "Move Destination" });
  await move.press("Enter");
  await move.press("ArrowDown");
  await expect(page.getByText("Destination: position 3 of 5")).toBeVisible();
  await expectColumns(grid, startOrder);
  await move.press("Escape");
  await expect(move).toHaveAttribute("aria-pressed", "false");
  await expectColumns(grid, startOrder);
  await move.press("Space");
  await move.press("Home");
  await expect(page.getByText("Destination: position 1 of 5")).toBeVisible();
  await move.press("Enter");
  await expectColumns(grid, [
    "Destination",
    "Shipment",
    "Cartons",
    "Status",
    "Distribution centre",
    "Actions"
  ]);
  await expect(move).toBeFocused();
  await expect(head.first()).toHaveCSS("width", "244px");
  await expect(first.getByRole("cell").first()).toHaveCSS("width", "244px");
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "ascending");
  await expect(search).toHaveValue("Gimpo fulfilment");
  const after = first;
  await expect(after).toHaveAttribute("data-row", before ?? "");
});

test("commits a pointer drop and discards a drop outside the list", async ({
  page
}) => {
  await gallery(page, "Priority columns");
  await page.getByText("Columns", { exact: true }).click();
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const move = page.getByRole("button", { name: "Move Shipment" });
  const start = await centre(move);
  const target = await centre(
    page.getByRole("button", { name: "Move Cartons" })
  );
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 5 });
  await expect(page.getByText("Shipment: position 3 of 5")).toBeVisible();
  await expectColumns(grid, startOrder);
  await page.mouse.up();
  const after = [
    "Destination",
    "Cartons",
    "Shipment",
    "Status",
    "Distribution centre",
    "Actions"
  ];
  await expectColumns(grid, after);
  await expect(move).toBeFocused();

  const next = await centre(move);
  const earlier = await centre(
    page.getByRole("button", { name: "Move Destination" })
  );
  await page.mouse.move(next.x, next.y);
  await page.mouse.down();
  await page.mouse.move(earlier.x, earlier.y, { steps: 5 });
  await expect(page.getByText("Shipment: position 1 of 5")).toBeVisible();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expectColumns(grid, after);
  await expect(move).toHaveAttribute("aria-pressed", "false");
});

test("discards an old drag after a host policy change and sends one fresh order request", async ({
  page
}) => {
  await gallery(page, "Priority columns");
  await page.getByText("Columns", { exact: true }).click();
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const move = page.getByRole("button", { name: "Move Destination" });
  const start = await centre(move);
  const end = await centre(page.getByRole("button", { name: "Move Shipment" }));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await expect(page.getByText("Destination: position 1 of 5")).toBeVisible();
  await grid.evaluate((table) => {
    const stage = table.closest("schema-stage");
    const ordering = stage?.options.columnOrdering;
    if (stage && ordering) {
      const requests: unknown[] = [];
      stage.options = {
        ...stage.options,
        columnOrdering: {
          ...ordering,
          onChange: (change) => {
            requests.push(change);
            stage.dataset.orderRequests = JSON.stringify(requests);
          }
        }
      };
    }
  });
  await expect(move).toHaveAttribute("aria-pressed", "false");
  await page.mouse.up();
  await expect(page.locator("schema-stage")).not.toHaveAttribute(
    "data-order-requests"
  );
  await move.press("Enter");
  await move.press("ArrowUp");
  await move.press("Enter");
  await expect(page.locator("schema-stage")).toHaveAttribute(
    "data-order-requests",
    '[{"documentId":"shipments","tableId":"outbound","order":["destination","shipment","cartons","status","hub"]}]'
  );
  await expectColumns(grid, startOrder);
});

test("reprojects a tree cell range and clipboard text around the fixed hierarchy column", async ({
  page,
  context
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
  await gallery(page, "Fulfilment routes");
  const grid = page.getByRole("treegrid", { name: "Fulfilment routes" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51001");
  const leaf = grid.locator('[data-row="SH-51001"]');
  await leaf.getByRole("gridcell", { name: "SH-51001", exact: true }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(2);
  await page.getByText("Columns", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Move Centre, route or shipment" })
  ).toHaveCount(0);
  const move = page.getByRole("button", { name: "Move Cartons" });
  await move.press("Enter");
  await move.press("Home");
  await expect(page.getByText("Cartons: position 2 of 3")).toBeVisible();
  await move.press("Enter");
  await page.getByText("Columns", { exact: true }).click();
  await expectColumns(grid, [
    "Centre, route or shipment",
    "Cartons",
    "Status",
    "Actions"
  ]);
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Copy selection" }).click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(
    await page.evaluate(async () => await navigator.clipboard.readText())
  ).toBe("SH-51001\t5\tDispatched");
});

test("restores the accepted order after hosted viewer reload and preserves grouping", async ({
  page
}) => {
  const viewer = "http://127.0.0.1:4174";
  await page.route(`${viewer}/stage.json`, async (route) => {
    await route.fulfill({
      json: {
        version: 1,
        document: shipmentDocument("en", { grouped: true }),
        reorderableTables: ["outbound"]
      }
    });
  });
  await page.goto(viewer);
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const group = grid.getByRole("button", { name: "Status: Dispatched" });
  await group.click();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Destination" }).uncheck();
  const move = page.getByRole("button", { name: "Move Destination" });
  await move.click();
  await page.getByRole("button", { name: "Move earlier" }).click();
  await page.getByRole("button", { name: "Apply order" }).click();
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await expect(
    grid.getByRole("columnheader", { name: "Destination" })
  ).toHaveCount(0);
  await page.reload();
  await expectColumns(grid, [
    "Shipment",
    "Destination",
    "Status",
    "Distribution centre",
    "Cartons",
    "Actions"
  ]);
});

test("keeps the moved handle visible in a long list after host acknowledgement", async ({
  page
}) => {
  const viewer = "http://127.0.0.1:4174";
  const columns = Array.from({ length: 17 }, (_, index) => ({
    id: `col-${index + 1}`,
    label: `Column ${index + 1}`
  }));
  const document: StageDocument = {
    ...shipmentDocument("en"),
    id: "wide-layout",
    layout: [
      {
        type: "table",
        id: "data",
        title: "Wide layout",
        dataGrid: true,
        columns,
        rows: [
          { id: "row", cells: columns.map(({ label }) => ({ value: label })) }
        ]
      }
    ]
  };
  await page.route(`${viewer}/stage.json`, async (route) => {
    await route.fulfill({
      json: { version: 1, document, reorderableTables: ["data"] }
    });
  });
  await page.goto(viewer);
  const grid = page.getByRole("table", { name: "Wide layout" });
  await page.getByText("Columns", { exact: true }).click();
  const handle = page.getByRole("button", {
    name: "Move Column 1",
    exact: true
  });
  await handle.press("Enter");
  await handle.press("End");
  await expect(page.getByText("Column 1: position 17 of 17")).toBeVisible();
  const top = await page.evaluate(() => window.scrollY);
  await handle.press("Enter");
  await expect(grid.getByRole("columnheader").last()).toContainText("Column 1");
  await expect(handle).toBeFocused();
  await expect(handle).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(top);
});

test.describe("Korean dark mobile columns", () => {
  test.use({
    colorScheme: "dark",
    locale: "ko-KR",
    hasTouch: true,
    viewport: { width: 390, height: 844 }
  });

  test("uses a touch drag and touch controls without overflowing", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "우선 표시 열" });
    await page.getByText("열 표시", { exact: true }).tap();
    const grid = page.getByRole("table", { name: "출고 배송" });
    const start = await centre(
      page.getByRole("button", { name: "배송 번호 이동" })
    );
    const target = await centre(
      page.getByRole("button", { name: "배송지 이동" })
    );
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [start]
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [target]
    });
    await expect(page.getByText("배송 번호: 5개 중 2번째")).toBeVisible();
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: []
    });
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "배송지"
    );
    const handle = page.getByRole("button", { name: "배송 번호 이동" });
    const tap = await centre(handle);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [tap]
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: []
    });
    await expect(handle).toHaveAttribute("aria-pressed", "true");
    await session.detach();
    await page.getByRole("button", { name: "앞으로 이동" }).tap();
    await page.getByRole("button", { name: "순서 적용" }).tap();
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "배송 번호"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import type { StageDocument } from "@schema-stage/core";

import { shipmentHierarchyDocument } from "../examples/shipments.ts";

const browse = async (page: Page) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({
    label: "Fulfilment routes"
  });
  return page.getByRole("treegrid", { name: "Fulfilment routes" });
};

const row = (grid: Locator, id: string) => grid.locator(`[data-row="${id}"]`);

test("navigates three levels with keyboard, ranges and native actions", async ({
  page
}) => {
  const grid = await browse(page);
  const centre = row(grid, "centre-0");
  const route = row(grid, "route-0-0");
  const shipment = row(grid, "SH-51001");
  await expect(grid).toHaveAttribute("aria-rowcount", "4");
  await expect(centre).toHaveAttribute("tabindex", "0");

  await centre.focus();
  await page.keyboard.press("ArrowRight");
  await expect(centre).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowRight");
  await expect(route).toBeFocused();
  await expect(route).toHaveAttribute("aria-level", "2");
  await expect(route).toHaveAttribute("aria-posinset", "1");
  await expect(route).toHaveAttribute("aria-setsize", "6");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(shipment).toBeFocused();
  await expect(shipment).toHaveAttribute("aria-level", "3");
  await expect(shipment).not.toHaveAttribute("aria-expanded");

  const cell = shipment.getByRole("gridcell", { name: "SH-51001" });
  await cell.click();
  await page.keyboard.press("Shift+ArrowDown");
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(2);
  await expect(
    shipment.getByRole("button", { name: "Inspect" })
  ).toHaveAttribute("aria-pressed", "false");
  await route.getByRole("button", { name: "Collapse Route to Seoul" }).click();
  await expect(shipment).toHaveCount(0);
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);

  await route.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(centre).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(route).toHaveCount(0);
});

test("filters descendant paths, sorts siblings and restores the unfiltered expansion", async ({
  page
}) => {
  const grid = await browse(page);
  const centre = row(grid, "centre-0");
  await centre.getByRole("button", { name: "Expand Gimpo fulfilment" }).click();
  const sort = grid.getByRole("button", { name: "Cartons" });
  await sort.click();
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "ascending");
  const branches = centre.locator("~ tr[aria-level='2']");
  const cells = await branches.locator("td:nth-child(3)").allTextContents();
  const values = cells.map((value) => Number(value.replaceAll(",", "").trim()));
  expect(values).toHaveLength(6);
  expect(values.slice(1).every((value, index) => value >= values[index])).toBe(
    true
  );
  const filter = page.getByRole("searchbox", { name: "Filter rows" });
  await filter.fill("SH-51006");
  const shipment = row(grid, "SH-51006");
  await expect(grid).toHaveAttribute("aria-rowcount", "4");
  await expect(shipment).toBeVisible();
  await expect(shipment.getByRole("button", { name: "Inspect" })).toHaveCount(
    0
  );
  await row(grid, "route-0-5")
    .getByRole("button", { name: "Collapse Route to Ulsan" })
    .click();
  await expect(shipment).toHaveCount(0);
  await filter.fill("missing shipment");
  await expect(
    page.getByText("No shipments match your filters.", { exact: true })
  ).toBeVisible();
  await filter.clear();
  await expect(centre).toHaveAttribute("aria-expanded", "true");
  await expect(row(grid, "route-0-5")).toHaveAttribute(
    "aria-expanded",
    "false"
  );
});

test("virtualizes the open tree and recovers the nearest ancestor after a host replacement", async ({
  page
}) => {
  const grid = await browse(page);
  const centre = row(grid, "centre-0");
  const route = row(grid, "route-0-0");
  await centre.getByRole("button", { name: "Expand Gimpo fulfilment" }).click();
  await route.getByRole("button", { name: "Expand Route to Seoul" }).click();
  const openRows = Number(await grid.getAttribute("aria-rowcount"));
  expect(openRows).toBeGreaterThan(30);
  expect(await grid.locator("tr[data-tree-row]").count()).toBeLessThan(
    openRows
  );
  await route.focus();
  await page.keyboard.press("End");
  await expect(row(grid, "centre-2")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(centre).toBeFocused();

  const viewport = page.getByRole("region", { name: "Fulfilment routes" });
  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(viewport).toBeFocused();
  await page.keyboard.press("End");
  await expect(row(grid, "centre-2")).toBeFocused();
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
  await page.keyboard.press("Home");
  await expect(centre).toBeFocused();

  const document = shipmentHierarchyDocument("en");
  await row(grid, "SH-51001").getByRole("button", { name: "Inspect" }).focus();
  await grid.evaluate(
    (table, replacement) => {
      const stage = table.closest("schema-stage");
      if (stage) {
        stage.document = replacement;
      }
    },
    {
      ...document,
      layout: document.layout.map((node) =>
        node.type === "table"
          ? {
              ...node,
              rows: node.rows.filter(({ id }) => id !== "SH-51001")
            }
          : node
      )
    }
  );
  await expect(row(grid, "SH-51001")).toHaveCount(0);
  await expect(route).toBeFocused();
  await expect(route).toHaveAttribute("aria-expanded", "true");

  await grid.evaluate(
    (table, replacement) => {
      const stage = table.closest("schema-stage");
      if (stage) {
        stage.document = replacement;
      }
    },
    {
      ...document,
      layout: document.layout.map((node) =>
        node.type === "table"
          ? {
              ...node,
              dataGrid: true as const,
              rows: node.rows.map(({ parent: _parent, ...content }) => content)
            }
          : node
      )
    }
  );
  await expect(viewport.getByRole("table")).toBeVisible();
  await expect(viewport).toBeFocused();
});

test("opens an exported hierarchy in the standalone viewer and emits a row action", async ({
  page
}) => {
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "routes.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(shipmentHierarchyDocument("en")))
  });
  const grid = page.getByRole("treegrid", { name: "Fulfilment routes" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51003");
  const shipment = row(grid, "SH-51003");
  await expect(shipment).toHaveAttribute("aria-level", "3");
  await shipment.getByRole("button", { name: "Inspect" }).press("Enter");
  await expect(page.locator("pre")).toContainText('"row": "SH-51003"');
});

test("shows host-supplied loading, empty, and error documents in the viewer", async ({
  page
}) => {
  const empty = shipmentHierarchyDocument("en", []);
  await page.goto("http://127.0.0.1:4174/");
  const file = page.getByLabel("Local document");
  const load = async (document: StageDocument) => {
    await file.setInputFiles({
      name: "routes.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(document))
    });
  };

  await load({
    ...empty,
    layout: [
      {
        type: "status",
        id: "feed",
        live: { mode: "polite", name: "Route feed" },
        label: "Loading fulfilment routes"
      }
    ]
  });
  await expect(page.getByRole("status", { name: "Route feed" })).toContainText(
    "Loading fulfilment routes"
  );
  await load(empty);
  await expect(
    page.getByRole("treegrid", { name: "Fulfilment routes" })
  ).toHaveAttribute("aria-rowcount", "1");
  await expect(
    page.getByText("No fulfilment routes are available.", { exact: true })
  ).toBeVisible();
  await load({
    ...empty,
    layout: [
      {
        type: "status",
        id: "feed",
        tone: "negative",
        live: { mode: "assertive" },
        label: "Route feed unavailable"
      }
    ]
  });
  await expect(page.getByRole("alert")).toHaveText("Route feed unavailable");
});

test.describe("Korean dark mobile routes", () => {
  test.use({
    colorScheme: "dark",
    hasTouch: true,
    locale: "ko-KR",
    viewport: { width: 390, height: 844 }
  });

  test("expands a route with touch without activating row actions", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page.getByRole("combobox", { name: "변형" }).selectOption({
      label: "물류 센터별 배송 경로"
    });
    const grid = page.getByRole("treegrid", { name: "물류 센터별 배송 경로" });
    await grid.getByRole("button", { name: "김포 물류 센터 펼치기" }).tap();
    await grid.getByRole("button", { name: "서울행 경로 펼치기" }).tap();
    await expect(
      row(grid, "SH-51001").getByRole("gridcell", { name: "SH-51001" })
    ).toBeInViewport();
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

test("preserves a readable label in a deep, narrow hierarchy column", async ({
  page
}) => {
  const document = shipmentHierarchyDocument("en");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "deep-routes.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...document,
        layout: [
          {
            type: "table",
            id: "routes",
            title: "Deep routes",
            dataGrid: {
              tree: { column: "path" },
              columns: [{ id: "path", minWidth: 96 }]
            },
            columns: [
              { id: "path", label: "Route" },
              { id: "stage", label: "Stage" }
            ],
            rows: Array.from({ length: 8 }, (_, index) => ({
              id: `n${index}`,
              ...(index === 0 ? {} : { parent: `n${index - 1}` }),
              cells: [
                { value: index === 7 ? "C8" : `Centre ${index}` },
                { value: "Open" }
              ]
            }))
          }
        ]
      })
    )
  });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("C8");
  const leaf = page
    .getByRole("treegrid", { name: "Deep routes" })
    .getByRole("gridcell", { name: "C8" });
  await expect(leaf).toBeVisible();
  const unclipped = await leaf
    .getByText("C8", { exact: true })
    .evaluate(
      (label) => label.clientWidth > 0 && label.clientWidth >= label.scrollWidth
    );
  expect(unclipped).toBe(true);
});

import { expect, test } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import type { StageDocument } from "@schema-stage/core";

import { shipmentDocument } from "../examples/shipments.ts";

const catalog = "http://127.0.0.1:4173";
const viewer = "http://127.0.0.1:4174";
const enableClipboard = async (context: BrowserContext, origin: string) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin
  });
};
const readCopy = async (page: Page) =>
  await page.evaluate(async () => await navigator.clipboard.readText());

const cell = (grid: Locator, row: string, column: string) =>
  grid.locator(`[data-row="${row}"] [data-range-column="${column}"]`);

const catalogGrid = async (page: Page, label = "Cell range") => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({ label });
};

test("copies a virtualized shipment range only on a trusted gesture", async ({
  context,
  page
}) => {
  await enableClipboard(context, catalog);
  await catalogGrid(page);
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  const first = cell(grid, "SH-51001", "shipment");
  const button = page.getByRole("button", { name: "Copy selection" });
  await expect(button).toBeDisabled();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("unchanged");
  });
  await first.focus();
  await page.keyboard.press("Control+c");
  expect(await readCopy(page)).toBe("unchanged");
  await page.keyboard.press("Control+Shift+End");
  await expect(first).toHaveCount(0);
  await expect(button).toBeEnabled();
  await button.dispatchEvent("click");
  expect(await readCopy(page)).toBe("unchanged");

  await page.keyboard.press("Control+c");
  await expect(page.getByText("Selection copied.")).toBeVisible();
  const copied = await readCopy(page);
  const lines = copied.split("\n");
  expect(lines).toHaveLength(640);
  expect(lines[0]).toBe("SH-51001\tDispatched\tSeoul\tGimpo fulfilment\t5");
  expect(lines.at(-1)).toMatch(/^SH-51640\t/u);
  await expect(cell(grid, "SH-51640", "cartons")).toBeFocused();
});

test("copies visible tree paths with pointer and skips filtered siblings", async ({
  context,
  page
}) => {
  await enableClipboard(context, catalog);
  await catalogGrid(page, "Fulfilment routes");
  const grid = page.getByRole("treegrid", { name: "Fulfilment routes" });
  const filter = page.getByRole("searchbox", { name: "Filter rows" });
  await filter.fill("SH-51001");
  await expect(grid).toHaveAttribute("aria-rowcount", "4");
  await cell(grid, "centre-0", "shipment").click({
    position: { x: 100, y: 18 }
  });
  await cell(grid, "SH-51001", "shipment").click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Copy selection" }).click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(await readCopy(page)).toBe(
    "Gimpo fulfilment\nRoute to Seoul\nSH-51001"
  );
});

test("rechecks a trusted copy after a host replaces its document during authorization", async ({
  context,
  page
}) => {
  await enableClipboard(context, catalog);
  await catalogGrid(page);
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await cell(grid, "SH-51001", "shipment").click();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("previous clipboard");
  });
  await grid.evaluate(
    (table, next) => {
      const stage = table.closest("schema-stage");
      if (stage) {
        let pressed = false;
        stage.addEventListener(
          "click",
          () => {
            pressed = true;
          },
          { capture: true, once: true }
        );
        stage.options = {
          ...stage.options,
          canCopyGridRange: () => {
            if (pressed) {
              stage.options = {
                ...stage.options,
                document: next,
                canCopyGridRange: () => false
              };
            }
            return true;
          }
        };
      }
    },
    shipmentDocument("en", { cellRange: true, rows: [] })
  );
  const copy = page.getByRole("button", { name: "Copy selection" });
  await copy.click();
  await expect(copy).toHaveCount(0);
  expect(await readCopy(page)).toBe("previous clipboard");
});

test("copies the current bound display value after rejecting a stale draft", async ({
  context,
  page
}) => {
  await enableClipboard(context, catalog);
  await catalogGrid(page);
  const input = shipmentDocument("en");
  const bound: StageDocument = {
    ...input,
    schema: {
      ...input.schema,
      properties: { note: { type: "string", title: "Dispatch note" } },
      required: ["note"]
    },
    data: { note: "Previous dispatch" },
    layout: [
      {
        type: "form",
        id: "editor",
        title: "Dispatch notes",
        fields: [{ ref: "#/properties/note" }],
        submit: "Save",
        event: "inspect-shipment"
      },
      {
        type: "table",
        id: "notes",
        title: "Dispatch grid",
        columns: [{ id: "note", label: "Note" }],
        rows: [{ id: "a", cells: [{ value: { ref: "#/properties/note" } }] }],
        dataGrid: { cellRange: true }
      }
    ]
  };
  await page
    .getByRole("grid", { name: "Outbound shipments" })
    .evaluate((table, replacement) => {
      const stage = table.closest("schema-stage");
      if (stage) {
        let pressed = false;
        stage.addEventListener(
          "click",
          (event) => {
            if (
              event.target instanceof Element &&
              event.target.closest(".stage-data-copy button")
            ) {
              pressed = true;
            }
          },
          { capture: true }
        );
        stage.options = {
          ...stage.options,
          document: replacement,
          canCopyGridRange: () => {
            if (pressed) {
              pressed = false;
              const field = stage.querySelector<HTMLInputElement>(
                '.stage-form input[type="text"]'
              );
              if (field?.value === "Previous dispatch") {
                field.value = "Current dispatch";
                field.dispatchEvent(new InputEvent("input", { bubbles: true }));
              }
            }
            return true;
          }
        };
      }
    }, bound);

  const grid = page.getByRole("grid", { name: "Dispatch grid" });
  await grid.getByRole("gridcell", { name: "Previous dispatch" }).click();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("retained clipboard");
  });
  const copy = page.getByRole("button", { name: "Copy selection" });
  await copy.click();
  await expect(
    grid.getByRole("gridcell", { name: "Current dispatch" })
  ).toBeVisible();
  expect(await readCopy(page)).toBe("retained clipboard");
  await copy.click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(await readCopy(page)).toBe("Current dispatch");
});

test("does not copy a range when authorization changes the displayed projection", async ({
  context,
  page
}) => {
  await enableClipboard(context, catalog);
  await catalogGrid(page);
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await cell(grid, "SH-51001", "shipment").click();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("prior projection");
  });
  await grid.evaluate((table) => {
    const stage = table.closest("schema-stage");
    if (stage) {
      let pressed = false;
      stage.addEventListener(
        "click",
        () => {
          pressed = true;
        },
        { capture: true, once: true }
      );
      stage.options = {
        ...stage.options,
        canCopyGridRange: () => {
          if (pressed) {
            pressed = false;
            const filter = stage.querySelector<HTMLInputElement>(
              'input[type="search"]'
            );
            if (filter) {
              filter.value = "no matching shipment";
              filter.dispatchEvent(new InputEvent("input", { bubbles: true }));
            }
          }
          return true;
        }
      };
    }
  });
  const copy = page.getByRole("button", { name: "Copy selection" });
  await copy.click();
  await expect(grid).toHaveAttribute("aria-rowcount", "1");
  await expect(copy).toBeDisabled();
  expect(await readCopy(page)).toBe("prior projection");
});

test("returns focus to the grid viewport when the host revokes copy", async ({
  page
}) => {
  await catalogGrid(page);
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  const viewport = page.getByRole("region", { name: "Outbound shipments" });
  await cell(grid, "SH-51001", "shipment").click();
  const copy = page.getByRole("button", { name: "Copy selection" });
  await copy.focus();
  await grid.evaluate((table) => {
    const stage = table.closest("schema-stage");
    if (stage) {
      stage.options = { ...stage.options, canCopyGridRange: () => false };
    }
  });
  await expect(copy).toHaveCount(0);
  await expect(viewport).toBeFocused();
});

const groupedDocument: StageDocument = {
  ...shipmentDocument("en"),
  id: "dispatch",
  layout: [
    {
      type: "table",
      id: "routes",
      title: "Dispatch report",
      columns: [
        { id: "status", label: "Status" },
        { id: "route", label: "Route" },
        { id: "control", label: "Record" },
        { id: "cartons", label: "Cartons" }
      ],
      dataGrid: {
        columns: [{ id: "route" }, { id: "control" }, { id: "cartons" }],
        cellRange: true,
        groupBy: { column: "status", summaries: [{ type: "count" }] }
      },
      rows: [
        {
          id: "a",
          cells: [
            { value: "Ready" },
            { value: 'Dock\tB\r\n"L1"' },
            { value: "Inspect A", event: "inspect-shipment" },
            { value: 12.5 }
          ]
        },
        {
          id: "b",
          cells: [
            { value: "Ready" },
            { value: "East" },
            { value: "Details", destination: "record" },
            { value: 4 }
          ]
        },
        {
          id: "c",
          cells: [
            { value: "Held" },
            { value: "West" },
            { value: true },
            { value: 5 }
          ]
        }
      ]
    }
  ]
};

test("copies a sorted, filtered group with quoted fields and blank action gaps through the hosted viewer", async ({
  context,
  page
}) => {
  await enableClipboard(context, viewer);
  const envelope = {
    version: 1,
    document: groupedDocument,
    clipboardTables: ["routes"],
    links: { record: "/record" }
  };
  let authorized = true;
  await page.route(`${viewer}/stage.json`, async (route) => {
    await route.fulfill({
      json: { ...envelope, clipboardTables: authorized ? ["routes"] : [] }
    });
  });
  await page.goto(viewer);
  const grid = page.getByRole("grid", { name: "Dispatch report" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("Ready");
  await grid.getByRole("button", { name: "Status: Ready" }).click();
  await grid.getByRole("button", { name: "Cartons", exact: true }).click();
  await cell(grid, "b", "route").click();
  await cell(grid, "a", "cartons").click({ modifiers: ["Shift"] });
  const copy = page.getByRole("button", { name: "Copy selection" });
  await copy.click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  expect(await readCopy(page)).toBe('East\t\t4\n"Dock\tB\r\n""L1"""\t\t12.5');
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Record", exact: true }).uncheck();
  await copy.click();
  await expect(page.getByText("Selection copied.")).toBeVisible();
  const reordered = 'East\t4\n"Dock\tB\r\n""L1"""\t12.5';
  expect(await readCopy(page)).toBe(reordered);

  authorized = false;
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(copy).toHaveCount(0);
  const active = cell(grid, "a", "cartons");
  await active.click();
  await active.press("Control+c");
  expect(await readCopy(page)).toBe(reordered);
});

test("a local Stage JSON document cannot authorize copy in the viewer", async ({
  page
}) => {
  await page.goto(`${viewer}/#local`);
  await page.getByLabel("Local document").setInputFiles({
    name: "dispatch.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(groupedDocument))
  });
  const grid = page.getByRole("grid", { name: "Dispatch report" });
  await grid.getByRole("button", { name: "Status: Ready" }).click();
  await cell(grid, "a", "route").click();
  await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Copy selection" })
  ).toHaveCount(0);
});

test("reports a real browser permissions policy denial", async ({ page }) => {
  await page.route(`${catalog}/apps/catalog/`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Permissions-Policy": "clipboard-write=()"
      }
    });
  });
  await catalogGrid(page);
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await cell(grid, "SH-51001", "shipment").click();
  await page.getByRole("button", { name: "Copy selection" }).click();
  await expect(page.getByText("Could not copy the selection.")).toBeVisible();
});

test.describe("Korean dark mobile", () => {
  test.use({
    colorScheme: "dark",
    locale: "ko-KR",
    hasTouch: true,
    viewport: { width: 390, height: 844 }
  });

  test("reports an unavailable clipboard after a touch gesture", async ({
    page
  }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(Navigator.prototype, "clipboard");
    });
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "셀 범위" });
    const grid = page.getByRole("grid", { name: "출고 배송" });
    await cell(grid, "SH-51001", "shipment").tap();
    await page.getByRole("button", { name: "선택 범위 복사" }).tap();
    await expect(
      page.getByText("클립보드를 사용할 수 없습니다.")
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

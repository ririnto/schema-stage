import { expect, test } from "@playwright/test";

import type {
  GridViewPolicy,
  SchemaStageElement
} from "../packages/web/src/index.js";

test("restores a host-saved flat view after visiting another specimen", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const variant = page.getByRole("combobox", { name: "Variant" });
  await variant.selectOption({ label: "Saved shipment view" });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "descending");
  await expect(
    grid.getByRole("columnheader", { name: "Distribution centre" })
  ).toHaveCount(0);
  const search = page.getByRole("searchbox", { name: "Filter rows" });
  await search.fill("SH-51001");
  await expect(grid.locator('tr[data-row="SH-51001"]')).toBeVisible();
  await expect(page.getByText("Page 1 of 1 · Rows 1–1 of 1")).toBeVisible();
  await variant.selectOption({ label: "Outbound shipments" });
  await expect(search).toHaveValue("");
  await variant.selectOption({ label: "Saved shipment view" });
  await expect(search).toHaveValue("SH-51001");
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "descending");
  await expect(
    grid.getByRole("columnheader", { name: "Distribution centre" })
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Components" })
    .getByRole("link", { name: "Host slot", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "Host slot", exact: true })
  ).toBeFocused();
  await page.goBack();
  await variant.selectOption({ label: "Saved shipment view" });
  await expect(search).toHaveValue("SH-51001");
  await expect(grid.locator('tr[data-row="SH-51001"]')).toBeVisible();
});

test("declines native changes without leaving accepted view, focus or page", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    const policy: GridViewPolicy = {
      documentId: "shipments-page",
      tables: new Map([["outbound", { query: "", hidden: [] }]]),
      onChange: (change) => {
        element.dataset.request = JSON.stringify(change);
        if (element.dataset.accept === "true") {
          element.options = {
            ...element.options,
            gridView: {
              ...policy,
              tables: new Map([[change.tableId, change.view]])
            }
          };
        }
      }
    };
    element.options = { ...element.options, gridView: policy };
  });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await page.getByRole("button", { name: "Next page" }).click();
  const secondPage = page.getByText("Page 2 of 32 · Rows 21–40 of 640");
  await expect(secondPage).toBeVisible();
  const search = page.getByRole("searchbox", { name: "Filter rows" });
  await search.fill("SH-51001");
  await expect(stage).toHaveAttribute(
    "data-request",
    '{"documentId":"shipments-page","tableId":"outbound","view":{"query":"SH-51001","hidden":[]}}'
  );
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(secondPage).toBeVisible();
  const sort = grid.getByRole("button", { name: "Cartons" });
  await sort.press("Enter");
  await expect(sort).toBeFocused();
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).not.toHaveAttribute("aria-sort", "ascending");
  await expect(secondPage).toBeVisible();
  await page.getByText("Columns", { exact: true }).click();
  const destination = page.getByRole("checkbox", { name: "Destination" });
  await destination.press("Space");
  await expect(destination).toBeChecked();
  await expect(destination).toBeFocused();
  await expect(secondPage).toBeVisible();
  await stage.evaluate((node) => {
    if (node instanceof HTMLElement) {
      node.dataset.accept = "true";
    }
  });
  await sort.press("Enter");
  await expect(
    grid.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "ascending");
  await expect(page.getByText("Page 1 of 32 · Rows 1–20 of 640")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(secondPage).toBeVisible();
  await search.fill("SH-51001");
  await expect(search).toHaveValue("SH-51001");
  await expect(page.getByText("Page 1 of 1 · Rows 1–1 of 1")).toBeVisible();
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveAttribute(
    "aria-rowindex",
    "2"
  );
});

test("reconciles stale saved columns, never hides all columns, and clears revoked state", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    element.options = {
      ...element.options,
      gridView: {
        documentId: "shipments-page",
        tables: new Map([
          [
            "outbound",
            {
              query: "SH-51001",
              sort: { column: "cartons", direction: "descending" },
              hidden: [
                "shipment",
                "status",
                "destination",
                "hub",
                "cartons",
                "missing",
                "status"
              ]
            }
          ]
        ]),
        onChange: () => {
          throw new Error("Unexpected request during reconciliation");
        }
      }
    };
  });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await expect(grid.getByRole("columnheader")).toHaveCount(2);
  await expect(
    grid.getByRole("columnheader", { name: "Shipment" })
  ).toBeVisible();
  await expect(grid.locator("th[aria-sort]")).toHaveCount(0);
  const search = page.getByRole("searchbox", { name: "Filter rows" });
  await expect(search).toHaveValue("SH-51001");
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (
      !element ||
      typeof element.options.document !== "object" ||
      !element.options.document
    ) {
      throw new Error("Missing grid document");
    }
    element.options = {
      ...element.options,
      document: { ...element.options.document, id: "other-shipments" }
    };
  });
  await expect(search).toHaveValue("");
  await expect(grid.getByRole("columnheader")).toHaveCount(6);
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (
      !element ||
      typeof element.options.document !== "object" ||
      !element.options.document
    ) {
      throw new Error("Missing grid document");
    }
    element.options = {
      ...element.options,
      document: { ...element.options.document, id: "shipments-page" }
    };
  });
  await expect(search).toHaveValue("SH-51001");
  await expect(grid.getByRole("columnheader")).toHaveCount(2);
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    element.options = { ...element.options, gridView: undefined };
  });
  await expect(search).toHaveValue("");
  await expect(grid.getByRole("columnheader")).toHaveCount(6);
  await search.fill("SH-51002");
  await expect(grid.locator('tr[data-row="SH-51002"]')).toBeVisible();
});

test("changes accepted row density while retaining virtualized rows, selection and editing", async ({
  page,
  context
}, testInfo) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173"
  });
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Cell range" });
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    const policy: GridViewPolicy = {
      documentId: "shipments",
      tables: new Map([
        ["outbound", { query: "", hidden: [], density: "comfortable" }]
      ]),
      onChange: (change) => {
        if (element.dataset.accept === "true") {
          element.options = {
            ...element.options,
            gridView: {
              ...policy,
              tables: new Map([[change.tableId, change.view]])
            }
          };
        }
      }
    };
    element.options = { ...element.options, gridView: policy };
  });
  const density = page.getByRole("combobox", { name: "Density" });
  const viewport = page.locator(".stage-data-viewport");
  const rowHeight = async () =>
    await viewport
      .locator("tbody tr[data-row]")
      .first()
      .evaluate((row) => row.getBoundingClientRect().height);
  const firstVisible = async () =>
    await viewport.evaluate((element) => {
      const top =
        element.getBoundingClientRect().top +
        (element.querySelector("thead")?.getBoundingClientRect().height ?? 0);
      return [
        ...element.querySelectorAll<HTMLElement>("tbody tr[data-row]")
      ].find((row) => row.getBoundingClientRect().bottom > top + 1)?.dataset
        .row;
    });
  const comfortable = await rowHeight();
  const first = await firstVisible();
  expect(first).toBeDefined();
  await viewport.hover();
  await page.mouse.wheel(0, 1600);
  await expect.poll(firstVisible).not.toBe(first);
  const selected = viewport.locator(
    'tr[data-row="SH-51033"] td[data-range-column="cartons"]'
  );
  await selected.click();
  await expect(selected).toHaveAttribute("aria-selected", "true");
  const anchor = await firstVisible();
  expect(anchor).toBeDefined();
  await density.focus();
  await density.selectOption("compact");
  await expect(density).toHaveValue("comfortable");
  await expect.poll(rowHeight).toBe(comfortable);
  await stage.evaluate((element) => {
    if (element instanceof HTMLElement) {
      element.dataset.accept = "true";
    }
  });
  await density.selectOption("compact");
  await expect(density).toHaveValue("compact");
  await expect(density).toBeFocused();
  await expect.poll(rowHeight).toBeLessThan(comfortable);
  await expect.poll(firstVisible).toBe(anchor);
  await expect(selected).toHaveAttribute("aria-selected", "true");
  await page.screenshot({
    path: testInfo.outputPath("grid-density-desktop.png")
  });
  await density.selectOption("spacious");
  await expect.poll(rowHeight).toBeGreaterThan(comfortable);
  await expect.poll(firstVisible).toBe(anchor);
  await expect(selected).toHaveAttribute("aria-selected", "true");
  await selected.focus();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("91");
  });
  await page.keyboard.press("ControlOrMeta+V");
  await page.getByRole("button", { name: "Apply paste" }).click();
  await expect(selected).toHaveText("91");
  await page.setViewportSize({ width: 390, height: 844 });
  await density.selectOption("compact");
  await expect.poll(rowHeight).toBeLessThan(comfortable);
  await expect(selected).toHaveText("91");
  await page.screenshot({
    path: testInfo.outputPath("grid-density-mobile.png")
  });
});

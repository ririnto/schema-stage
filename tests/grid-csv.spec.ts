import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import { parse } from "csv-parse/sync";

import { shipmentDocument } from "../examples/shipments.ts";
import type { SchemaStageElement } from "../packages/web/src/index.js";

test("downloads the complete filtered ordered view through the shared CSV control", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Paginated shipments" });
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("Seoul");
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Distribution centre" }).uncheck();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export 107 rows (.csv)" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("outbound.csv");
  const rows = parse(await readFile(await download.path()));
  expect(rows).toHaveLength(108);
  expect(rows[0]).toEqual(["Shipment", "Status", "Destination", "Cartons"]);
  expect(rows[1]?.[0]).toBe("SH-51637");
  expect(rows.at(-1)?.[0]).toBe("SH-51001");
  expect(
    rows
      .slice(1)
      .every((row) => row[2] === "Seoul" && Number.isFinite(Number(row[3])))
  ).toBe(true);
});

test("quotes embedded delimiters and line breaks, neutralizes formula-like text and preserves typed numbers", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const stage = page.locator("schema-stage");
  const values = [
    "=1+1",
    "+42",
    "-12",
    "@SUM(1,2)",
    "＝1+1",
    " ＋42",
    "\tplain",
    "\rnext",
    "\nnext",
    'Seoul, "Busan"\r\n한글😀',
    -12.5,
    false,
    0
  ];
  const source = shipmentDocument("en", { rows: [] });
  const fixture = {
    ...source,
    layout: source.layout.map((node) =>
      node.type === "table"
        ? {
            ...node,
            columns: [{ id: "content", label: "Content" }],
            rows: values.map((value, index) => ({
              id: `row-${index}`,
              cells: [{ value }]
            }))
          }
        : node
    )
  };
  await stage.evaluate((node, input) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing grid");
    }
    host.options = {
      ...host.options,
      document: input,
      canExportGrid: () => false,
      canExportGridCsv: (documentId, tableId) =>
        documentId === input.id && tableId === "outbound"
    };
  }, fixture);
  await expect(page.getByRole("button", { name: /\.xlsx/u })).toHaveCount(0);
  const button = page.getByRole("button", { name: "Export 13 rows (.csv)" });
  await expect(button).toBeVisible();
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  const rows = parse(await readFile(await download.path()));
  expect(rows).toEqual([
    ["Content"],
    ...values.map((value, index) => [index < 9 ? `'${value}` : String(value)])
  ]);
  await expect(page.getByText("CSV download requested.")).toBeVisible();
});

test("requires a trusted current CSV authorization separately from XLSX", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing grid");
    }
    host.options = { ...host.options, canExportGridCsv: undefined };
  });
  await expect(page.getByRole("button", { name: /\.xlsx/u })).toBeVisible();
  await expect(page.getByRole("button", { name: /\.csv/u })).toHaveCount(0);
  await stage.evaluate((node) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing grid");
    }
    host.options = { ...host.options, canExportGridCsv: () => true };
  });
  const button = page.getByRole("button", { name: /\.csv/u });
  await expect(button).toBeVisible();
  await button.dispatchEvent("click");
  await expect(page.getByText("CSV download requested.")).toHaveCount(0);
  await stage.evaluate((node) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing grid");
    }
    let clicked = false;
    host.addEventListener(
      "click",
      () => {
        clicked = true;
      },
      { capture: true, once: true }
    );
    host.options = {
      ...host.options,
      canExportGridCsv: () => {
        if (clicked) {
          host.options = { ...host.options, canExportGridCsv: () => false };
        }
        return true;
      }
    };
  });
  const pending = page
    .waitForEvent("download", { timeout: 1000 })
    .catch(() => undefined);
  await button.click();
  await expect(button).toHaveCount(0);
  expect(await pending).toBeUndefined();
  await expect(page.getByRole("button", { name: /\.xlsx/u })).toBeVisible();
});

import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { Download, Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";

import type { SchemaStageElement } from "../packages/web/src/index.js";

const workbook = async (page: Page, download: Download) => {
  const files = unzipSync(await readFile(await download.path()));
  return await page.evaluate(
    ({ shared, sheet }) => {
      const parser = new DOMParser();
      const strings = Array.from(
        parser
          .parseFromString(shared, "application/xml")
          .querySelectorAll("si"),
        (element) => element.textContent
      );
      const rows = parser
        .parseFromString(sheet, "application/xml")
        .querySelectorAll("row");
      return Array.from(rows, (row) =>
        Array.from(row.querySelectorAll("c"), (cell) => {
          const value = cell.querySelector("v")?.textContent;
          if (value === undefined || value === null) {
            return null;
          }
          if (cell.getAttribute("t") === "s") {
            return strings[Number(value)];
          }
          if (cell.getAttribute("t") === "b") {
            return value === "1";
          }
          return Number(value);
        })
      );
    },
    {
      shared: strFromU8(files["xl/sharedStrings.xml"]),
      sheet: strFromU8(files["xl/worksheets/sheet1.xml"])
    }
  );
};

const catalog = async (page: Page, label: string) => {
  await page.goto("/apps/catalog/#data-grid");
  await page.getByRole("combobox", { name: "Variant" }).selectOption({ label });
};

test("downloads the complete filtered and sorted local view, not a page or hidden columns", async ({
  page
}) => {
  await catalog(page, "Paginated shipments");
  const grid = page.getByRole("grid", { name: "Outbound shipments" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("Seoul");
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await grid.getByRole("button", { name: "Shipment", exact: true }).click();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Distribution centre" }).uncheck();
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText(/Page 2 of/u)).toBeVisible();
  const button = page.getByRole("button", { name: "Export 107 rows (.xlsx)" });
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("outbound.xlsx");
  const rows = await workbook(page, download);
  expect(rows).toHaveLength(108);
  expect(rows[0]).toEqual(["Shipment", "Status", "Destination", "Cartons"]);
  expect(rows[1]?.[0]).toBe("SH-51637");
  expect(rows.at(-1)?.[0]).toBe("SH-51001");
  expect(
    rows
      .slice(1)
      .every((row) => row[2] === "Seoul" && typeof row[3] === "number")
  ).toBe(true);
  await expect(page.getByText("Workbook download requested.")).toBeVisible();
});

test("does not export a remote block even when the host would allow local export", async ({
  page
}) => {
  await catalog(page, "Host-loaded shipments");
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing data grid");
    }
    host.options = { ...host.options, canExportGrid: () => true };
  });
  await expect(
    page.getByRole("button", { name: /Export .*rows/u })
  ).toHaveCount(0);
});

test("refuses synthetic or revoked authorization gestures without a file", async ({
  page
}) => {
  await catalog(page, "Paginated shipments");
  const button = page.getByRole("button", { name: "Export 640 rows (.xlsx)" });
  await expect(button).toBeVisible();
  await button.dispatchEvent("click");
  await expect(page.getByText("Preparing workbook…")).toHaveCount(0);
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing data grid");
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
      canExportGrid: () => {
        if (clicked) {
          host.options = { ...host.options, canExportGrid: () => false };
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
});

const downloadGate = () => {
  let release: (() => void) | undefined;
  // oxlint-disable-next-line promise/avoid-new -- A controlled network response ensures permission changes during the export.
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    promise,
    release: () => {
      release?.();
    }
  };
};

test("cancels the workbook download when permission is revoked during lazy generation", async ({
  page
}) => {
  await catalog(page, "Paginated shipments");
  const button = page.getByRole("button", { name: "Export 640 rows (.xlsx)" });
  const writer = /write-excel-file.*universal-single-thread.*\.js/u;
  const gate = downloadGate();
  await page.route(writer, async (route) => {
    await gate.promise;
    await route.continue();
  });
  const started = page.waitForRequest(writer);
  try {
    await button.click();
    await started;
    await expect(page.getByText("Preparing workbook…")).toBeVisible();
    await page.locator("schema-stage").evaluate((node) => {
      const host = node.closest<SchemaStageElement>("schema-stage");
      if (!host) {
        throw new Error("Missing data grid");
      }
      host.options = { ...host.options, canExportGrid: () => false };
    });
    await expect(button).toHaveCount(0);
    const pending = page
      .waitForEvent("download", { timeout: 1000 })
      .catch(() => undefined);
    gate.release();
    expect(await pending).toBeUndefined();
  } finally {
    gate.release();
  }
});

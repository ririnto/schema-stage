import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import type { StageNode } from "@schema-stage/core";

import { shipmentDocument } from "../examples/shipments.ts";

test("sorts and filters shipment rows in the native catalog", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const table = page.getByRole("table", { name: "Outbound shipments" });
  await expect(table).toHaveAttribute("aria-rowcount", "641");
  const identifier = table.getByRole("button", {
    name: "Shipment",
    exact: true
  });
  await identifier.press("Enter");
  await expect(identifier).toBeFocused();
  await expect(
    table.getByRole("columnheader", { name: "Shipment" })
  ).toHaveAttribute("aria-sort", "ascending");
  await identifier.press("Enter");
  await expect(
    table.getByRole("cell", { name: "SH-51640", exact: true })
  ).toBeVisible();
  await identifier.press("Enter");
  await expect(
    table.getByRole("cell", { name: "SH-51001", exact: true })
  ).toBeVisible();
  const cartons = table.getByRole("button", { name: "Cartons" });
  await cartons.click();
  await expect(
    table.getByRole("row").nth(1).getByRole("cell").nth(4)
  ).toHaveText("2");

  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Destination" }).uncheck();
  await expect(
    table.getByRole("columnheader", { name: "Destination" })
  ).toHaveCount(0);
  await page.getByText("Columns", { exact: true }).click();
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("gwangju");
  await expect(table).toHaveAttribute("aria-rowcount", "108");

  await page.getByRole("searchbox").fill("sh-51006");
  await expect(
    table.getByRole("cell", { name: "SH-51006", exact: true })
  ).toBeVisible();
  await expect(table.getByRole("button", { name: "Inspect" })).toHaveCount(0);
  await page.getByRole("searchbox").fill("sh-51011");
  const inspect = table.getByRole("button", { name: "Inspect" });
  await inspect.press("Enter");
  await expect(inspect).toHaveAttribute("aria-pressed", "true");
  await expect(inspect).toBeFocused();
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"row": "SH-51011"');
  await page.getByRole("searchbox").fill("no-match");
  await expect(
    page.getByText("No shipments match your filters.", { exact: true })
  ).toBeVisible();
});

test("virtualizes shipment rows through the Astryx demo and keeps focus usable", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Shipments" }).click();
  const region = page.getByRole("region", { name: "Outbound shipments" });
  const table = region.getByRole("table");
  await expect(region).toBeVisible();
  await expect(
    table.getByRole("cell", { name: "SH-51001", exact: true })
  ).toBeVisible();
  const inspect = region.getByRole("button", { name: "Inspect" }).first();
  await inspect.click();
  await expect(inspect).toHaveAttribute("aria-pressed", "true");
  await region.evaluate((viewport) => {
    viewport.scrollTop = viewport.scrollHeight / 2;
  });
  await expect(region).toBeFocused();
  await expect(
    table.getByRole("cell", { name: "SH-51001", exact: true })
  ).toHaveCount(0);
  const rowIndexes = await table
    .getByRole("row")
    .evaluateAll((rows) =>
      rows.slice(1).map((row) => Number(row.getAttribute("aria-rowindex")))
    );
  expect(rowIndexes.length).toBeLessThan(24);
  expect(rowIndexes.length).toBeGreaterThan(6);
  expect(rowIndexes).toEqual(
    rowIndexes.map((_, index) => rowIndexes[0] + index)
  );
  await region.press("End");
  await expect(
    table.getByRole("cell", { name: "SH-51640", exact: true })
  ).toBeVisible();
  await region.press("Home");
  await expect(inspect).toHaveAttribute("aria-pressed", "true");
});

test.describe("Korean touch layout", () => {
  test.use({
    colorScheme: "dark",
    locale: "ko-KR",
    hasTouch: true,
    viewport: { width: 390, height: 844 }
  });

  test("preserves a readable scroll surface and localized controls", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    const region = page.getByRole("region", { name: "출고 배송" });
    await expect(region).toBeVisible();
    await expect(page.locator(".schema-stage")).toHaveAttribute(
      "data-theme",
      "dark"
    );
    await page.getByRole("searchbox", { name: "행 필터" }).fill("보류");
    await expect(
      region.getByRole("cell", { name: "보류" }).first()
    ).toBeVisible();
    await region.evaluate((viewport) => {
      viewport.scrollLeft = viewport.scrollWidth;
    });
    await expect(
      region.getByRole("button", { name: "상자 수" })
    ).toBeInViewport();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "데이터 없음" });
    await expect(
      page.getByText("필터와 일치하는 배송이 없습니다.", { exact: true })
    ).toBeVisible();
  });
});

test("opens a shipment document through the standalone viewer", async ({
  page
}) => {
  await page.goto("http://127.0.0.1:4174/");
  await page.getByLabel("Local document").setInputFiles({
    name: "shipments.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(shipmentDocument("en")))
  });
  const region = page.getByRole("region", { name: "Outbound shipments" });
  await expect(region.getByRole("table")).toHaveAttribute(
    "aria-rowcount",
    "641"
  );
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51640");
  const inspect = region.getByRole("button", { name: "Inspect" });
  await inspect.press("Enter");
  await expect(page.locator("pre")).toContainText("SH-51640");
});

type ShipmentTable = Extract<StageNode, { type: "table" }>;

const replaceShipmentRows = async (
  region: Locator,
  update: (rows: ShipmentTable["rows"]) => ShipmentTable["rows"]
) => {
  const document = shipmentDocument("en");
  await region.evaluate(
    (viewport, replacement) => {
      const stage = viewport.closest("schema-stage");
      if (!stage) {
        throw new Error("Missing native stage.");
      }
      stage.document = replacement;
    },
    {
      ...document,
      layout: document.layout.map((node) =>
        node.type === "table" ? { ...node, rows: update(node.rows) } : node
      )
    }
  );
};

for (const permission of ["removed", "disabled"]) {
  test(`restores grid focus when a focused host action is ${permission}`, async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    const region = page.getByRole("region", { name: "Outbound shipments" });
    const row = region.getByRole("row").filter({ hasText: "SH-51001" });
    await row.getByRole("button", { name: "Inspect" }).focus();

    await replaceShipmentRows(region, (rows) =>
      rows.map((shipment) =>
        shipment.id === "SH-51001"
          ? {
              ...shipment,
              actions:
                permission === "removed"
                  ? []
                  : shipment.actions?.map((action) => ({
                      ...action,
                      disabled: true
                    }))
            }
          : shipment
      )
    );
    await expect(region).toBeFocused();
    await expect(row).toBeVisible();
  });
}

test("preserves the focused action when the host reorders a mounted row", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const region = page.getByRole("region", { name: "Outbound shipments" });
  const inspect = region
    .getByRole("row")
    .filter({ hasText: "SH-51001" })
    .getByRole("button", { name: "Inspect" });
  await inspect.focus();
  await replaceShipmentRows(region, ([first, second, third, ...rows]) => [
    second,
    third,
    first,
    ...rows
  ]);
  await expect(inspect).toBeFocused();
});

test("respects host focus outside a shadow root when an action is revoked", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const region = page.getByRole("region", { name: "Outbound shipments" });
  await region.evaluate((viewport) => {
    const stage = viewport.closest("schema-stage");
    if (!stage) {
      throw new Error("Missing native stage.");
    }
    const host = document.createElement("div");
    const control = document.createElement("button");
    control.textContent = "Host action";
    stage.before(host, control);
    host.attachShadow({ mode: "open" }).append(stage);
  });
  const inspect = region.getByRole("button", { name: "Inspect" }).first();
  await inspect.focus();
  await inspect.evaluate((button) => {
    const ready = [...document.querySelectorAll("button")].find(
      (control) => control.textContent === "Host action"
    );
    button.addEventListener("blur", () => ready?.focus(), { once: true });
  });
  await replaceShipmentRows(region, ([first, ...rows]) => [
    { ...first, actions: [] },
    ...rows
  ]);
  await expect(page.getByRole("button", { name: "Host action" })).toBeFocused();
});

test("applies a host column layout without changing row identity or the active filter", async ({
  page
}) => {
  await page.goto("/apps/catalog/#data-grid");
  const region = page.getByRole("region", { name: "Outbound shipments" });
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("SH-51003");
  await region.getByRole("button", { name: "Cartons" }).press("Enter");
  await page.getByLabel("Variant").selectOption({ label: "Priority columns" });
  const headers = region.getByRole("columnheader");
  await expect(headers).toHaveText([
    /Shipment/u,
    /Destination/u,
    /Cartons/u,
    /Status/u,
    /Distribution centre/u,
    "Actions"
  ]);
  const destination = region.getByRole("columnheader", { name: "Destination" });
  await expect
    .poll(async () => {
      const bounds = await destination.boundingBox();
      return bounds?.width;
    })
    .toBeGreaterThanOrEqual(228);
  await expect(
    region.getByRole("columnheader", { name: "Cartons" })
  ).toHaveAttribute("aria-sort", "ascending");
  const row = region.getByRole("row").filter({ hasText: "SH-51003" });
  await expect(row.getByRole("cell").nth(1)).toHaveText("Daegu");
  await expect(row.getByRole("cell").nth(2)).toHaveText("39");
  await row.getByRole("button", { name: "Inspect" }).press("Enter");
  await expect(row.getByRole("button", { name: "Inspect" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(destination).toBeVisible();
});

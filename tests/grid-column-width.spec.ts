import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { shipmentDocument } from "../examples/shipments.ts";

const gallery = async (page: Page) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Priority columns" });
  return page.getByRole("table", { name: "Outbound shipments" });
};

const geometry = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("Missing column resize geometry.");
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test("resizes a dense shipment column by dragging and keyboard without sorting", async ({
  page
}) => {
  const grid = await gallery(page);
  const resize = grid.getByRole("separator", { name: "Resize Destination" });
  const header = grid.getByRole("columnheader", { name: /Destination/u });
  const first = grid.getByRole("row", { name: /SH-51001/u });
  const cell = first.getByRole("cell", { name: "Seoul", exact: true });
  await expect(header).toHaveCSS("width", "228px");
  await expect(cell).toHaveCSS("width", "228px");
  const start = await geometry(resize);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 48, start.y, { steps: 4 });
  await expect(header).toHaveCSS("width", "276px");
  await page.mouse.up();
  await expect(resize).toHaveAttribute("aria-valuenow", "276");
  await expect(cell).toHaveCSS("width", "276px");
  await expect(header).not.toHaveAttribute("aria-sort");
  await expect(resize).toBeFocused();

  await resize.press("End");
  await expect(header).toHaveCSS("width", "960px");
  await expect(resize).toBeInViewport();
  await resize.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "960");
  await resize.press("Home");
  await expect(header).toHaveCSS("width", "96px");
  await resize.press("ArrowLeft");
  await expect(resize).toHaveAttribute("aria-valuenow", "96");
  await resize.press("ArrowRight");
  await expect(cell).toHaveCSS("width", "112px");

  const viewport = page.getByRole("region", { name: "Outbound shipments" });
  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(grid.getByRole("cell", { name: "SH-51640" })).toBeVisible();
  await expect(grid.getByRole("cell", { name: "SH-51001" })).toHaveCount(0);
  await expect(header).toHaveCSS("width", "112px");
});

test("cancels a drag and withholds further requests after host configuration changes", async ({
  page
}) => {
  const grid = await gallery(page);
  const resize = grid.getByRole("separator", { name: "Resize Destination" });
  await resize.evaluate((handle) => {
    handle.addEventListener("pointerdown", (event) => {
      if (event instanceof PointerEvent && handle instanceof HTMLElement) {
        handle.dataset.pointer = String(event.pointerId);
      }
    });
  });
  const start = await geometry(resize);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 65, start.y, { steps: 3 });
  await expect(resize).toHaveAttribute("aria-valuenow", "293");
  const pointerId = Number(await resize.getAttribute("data-pointer"));
  await resize.dispatchEvent("pointercancel", { pointerId });
  await page.mouse.up();
  await expect(resize).toHaveAttribute("aria-valuenow", "228");

  const next = await geometry(resize);
  await page.mouse.move(next.x, next.y);
  await page.mouse.down();
  await page.mouse.move(next.x + 65, next.y);
  await expect(resize).toHaveAttribute("aria-valuenow", "293");
  await grid.evaluate((table) => {
    const stage = table.closest("schema-stage");
    if (stage) {
      stage.options = { ...stage.options, columnSizing: undefined };
    }
  });
  await page.mouse.up();
  await expect(resize).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Outbound shipments" })
  ).toBeFocused();
});

test("discards a drag after Escape or replacement of a same-ID host policy", async ({
  page
}) => {
  const grid = await gallery(page);
  const resize = grid.getByRole("separator", { name: "Resize Destination" });
  const start = await geometry(resize);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y);
  await expect(resize).toHaveAttribute("aria-valuenow", "268");
  await page.keyboard.press("Escape");
  await expect(resize).toHaveAttribute("aria-valuenow", "228");
  await page.mouse.up();
  await expect(resize).toHaveAttribute("aria-valuenow", "228");

  let fresh = await geometry(resize);
  await page.mouse.move(fresh.x, fresh.y);
  await page.mouse.down();
  await page.mouse.move(fresh.x + 42, fresh.y);
  await expect(resize).toHaveAttribute("aria-valuenow", "270");
  await grid.evaluate((table) => {
    const stage = table.closest("schema-stage");
    const policy = stage?.options.columnSizing;
    if (stage && policy) {
      stage.options = {
        ...stage.options,
        columnSizing: {
          ...policy,
          onChange: ({ width }) => {
            stage.dataset.requestedWidth = String(width);
          }
        }
      };
    }
  });
  await expect(resize).toHaveAttribute("aria-valuenow", "228");
  await page.mouse.up();
  await expect(page.locator("schema-stage")).not.toHaveAttribute(
    "data-requested-width"
  );
  await expect(resize).toHaveAttribute("aria-valuenow", "228");

  // The replacement host receives a fresh request and can decline it.
  fresh = await geometry(resize);
  await page.mouse.move(fresh.x, fresh.y);
  await page.mouse.down();
  await page.mouse.move(fresh.x + 32, fresh.y);
  await expect(resize).toHaveAttribute("aria-valuenow", "260");
  await page.mouse.up();
  await expect(page.locator("schema-stage")).toHaveAttribute(
    "data-requested-width",
    "260"
  );
  await expect(resize).toHaveAttribute("aria-valuenow", "228");
});

test("the hosted viewer restores source column widths after a reload", async ({
  page
}) => {
  const viewer = "http://127.0.0.1:4174";
  await page.route(`${viewer}/stage.json`, async (route) => {
    await route.fulfill({
      json: {
        version: 1,
        document: shipmentDocument("en"),
        resizableTables: ["outbound"]
      }
    });
  });
  await page.goto(viewer);
  const resize = page.getByRole("separator", { name: "Resize Shipment" });
  await expect(resize).toHaveAttribute("aria-valuenow", "144");
  await resize.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "160");
  await page.reload();
  await expect(resize).toHaveAttribute("aria-valuenow", "160");
  await expect(
    page.getByRole("columnheader", { name: /^Shipment/u })
  ).toHaveCSS("width", "160px");
});

test.describe("Korean dark mobile layout", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    locale: "ko-KR",
    colorScheme: "dark",
    hasTouch: true
  });

  test("resizes a priority column on a narrow viewport with touch and keyboard", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "우선 표시 열" });
    const grid = page.getByRole("table", { name: "출고 배송" });
    const handle = grid.getByRole("separator", { name: "배송 번호 너비 조정" });
    await handle.tap();
    await expect(handle).toBeFocused();
    await handle.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuetext", "160픽셀");
    await expect(grid.getByRole("cell", { name: "SH-51001" })).toHaveCSS(
      "width",
      "160px"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(390);
  });
});

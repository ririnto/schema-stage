import assert from "node:assert/strict";

import { expect, test } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

test("shows explicit data states and moves a single focus without selecting until host acceptance", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1536, height: 1024 });
  await page.goto("/apps/catalog/#heatmap");
  const grid = page.getByRole("grid", {
    name: "Sensor availability by interval"
  });
  const zero = grid.getByRole("button", {
    name: "North, 08:00, 0 %, Measured"
  });
  const measured = grid.getByRole("button", {
    name: "North, 09:00, 38 %, Measured"
  });
  const stale = grid.getByRole("button", { name: "North, 10:00, 72 %, Stale" });
  const missing = grid.getByRole("button", { name: "North, 11:00, Missing" });
  const maximum = grid.getByRole("button", {
    name: "North, 12:00, 100 %, Measured"
  });
  await expect(grid.getByRole("rowheader", { name: "North" })).toBeVisible();
  await expect(grid.getByRole("columnheader", { name: "08:00" })).toBeVisible();
  await expect(zero.locator("..")).toHaveAttribute("aria-selected", "true");
  await expect(zero).toHaveAttribute("tabindex", "0");
  await expect(missing).toBeDisabled();
  await expect(
    grid.getByRole("button", { name: "Central, 09:00, Paused" })
  ).toBeVisible();
  await expect(
    grid.getByRole("button", { name: "Central, 10:00, Error" })
  ).toBeVisible();
  const output = page.getByRole("status", { name: "Last stage event" });
  await zero.focus();
  await zero.press("ArrowRight");
  await expect(measured).toBeFocused();
  await expect(output).toBeEmpty();
  await expect(zero.locator("..")).toHaveAttribute("aria-selected", "true");
  await measured.press("ArrowRight");
  await expect(stale).toBeFocused();
  await stale.press("ArrowRight");
  await expect(maximum).toBeFocused();
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
  await maximum.press("Enter");
  await expect(output).toContainText('"cell": "north-4"');
  await expect(maximum.locator("..")).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText("Selected: North, 12:00, 100 %, Measured", { exact: true })
  ).toBeVisible();
  await expect(maximum).toBeFocused();
  await expect(zero.locator("..")).toHaveAttribute("aria-selected", "false");
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(1536);
  await page.screenshot({
    path: info.outputPath("heatmap-desktop.png"),
    fullPage: true,
    animations: "disabled"
  });

  const variants = page.getByRole("combobox", { name: "Variant" });
  await variants.selectOption({ label: "Read-only readings" });
  const table = page.getByRole("table", {
    name: "Sensor availability by interval"
  });
  await expect(
    table.getByRole("cell", { name: "0 % Measured", exact: true })
  ).toBeVisible();
  await expect(table.getByRole("button")).toHaveCount(0);
  await variants.selectOption({ label: "Empty" });
  await expect(
    page.getByText("No measurements.", { exact: true })
  ).toBeVisible();
  await expect(table).toHaveCount(0);
});

test("declined and stale requests do not fabricate a selected cell or reuse old identity", async ({
  page
}) => {
  await page.goto("/apps/catalog/#heatmap");
  await page.locator("schema-stage").evaluate((element) => {
    const stage = element.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing heatmap host");
    }
    stage.dataset.requests = "0";
    stage.addEventListener(
      "stage-event",
      (event) => {
        stage.dataset.requests = String(Number(stage.dataset.requests) + 1);
        event.stopImmediatePropagation();
      },
      { capture: true }
    );
  });
  const grid = page.getByRole("grid", {
    name: "Sensor availability by interval"
  });
  const selected = grid.getByRole("button", {
    name: "North, 08:00, 0 %, Measured"
  });
  const candidate = grid.getByRole("button", {
    name: "North, 09:00, 38 %, Measured"
  });
  await candidate.focus();
  await candidate.press("Enter");
  await expect(candidate.locator("..")).toHaveAttribute(
    "aria-selected",
    "false"
  );
  await expect(selected.locator("..")).toHaveAttribute("aria-selected", "true");
  await expect(candidate).toBeFocused();

  const witnessed = await page.locator("schema-stage").evaluate((element) => {
    const stage = element.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing heatmap host");
    }
    const before = Number(stage.dataset.requests);
    const old = stage.querySelector<HTMLButtonElement>(
      '[data-heatmap-cell="north-1"]'
    );
    if (!old) {
      throw new Error("Missing previous cell");
    }
    const { document } = stage.options;
    if (document === null || typeof document !== "object") {
      throw new Error("Missing document");
    }
    stage.options = {
      ...stage.options,
      document: { ...document, id: "new-heatmap" }
    };
    old.click();
    return { before, after: Number(stage.dataset.requests) };
  });
  expect(witnessed).toEqual({ before: 1, after: 1 });
  await expect(selected).toHaveAttribute("tabindex", "0");
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
});

test.describe("Compact Korean heatmap", () => {
  test.use({
    locale: "ko-KR",
    colorScheme: "dark",
    viewport: { width: 390, height: 844 }
  });

  test("scrolls matrix locally and keeps state text and keyboard focus visible", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#heatmap");
    const grid = page.getByRole("grid", { name: "구간별 센서 가용성" });
    const cell = grid.getByRole("button", { name: "북부, 08:00, 0 %, 측정됨" });
    await expect(cell).toBeVisible();
    await expect(
      grid.getByRole("button", { name: "북부, 11:00, 데이터 없음" })
    ).toBeDisabled();
    const scroll = page.locator(".stage-heatmap-scroll");
    expect(
      await scroll.evaluate((element) => element.scrollWidth)
    ).toBeGreaterThan(await scroll.evaluate((element) => element.clientWidth));
    await cell.focus();
    await cell.press("ArrowRight");
    await expect(
      grid.getByRole("button", { name: "북부, 09:00, 38 %, 측정됨" })
    ).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: info.outputPath("heatmap-mobile.png"),
      fullPage: true,
      animations: "disabled"
    });
  });
});

const luminance = (channels: number[]) => {
  const [red, green, blue] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
};

for (const { theme, direction } of [
  { theme: "light", direction: -1 },
  { theme: "dark", direction: 1 }
] as const) {
  test(`renders real magnitude-dependent backgrounds and readable labels in ${theme} mode`, async ({
    page
  }, info) => {
    await page.setViewportSize({ width: 1536, height: 1024 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/apps/catalog/#heatmap");
    await expect(
      page.getByRole("grid", { name: "Sensor availability by interval" })
    ).toBeVisible();
    const cells = await page
      .locator("button[data-heatmap-cell]")
      .evaluateAll((buttons) => {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Missing color conversion canvas");
        }
        const color = (value: string) => {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = value;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data];
        };
        return buttons.map((button) => {
          const cell = button.closest("td");
          if (!cell) {
            throw new Error("Missing heatmap cell");
          }
          const style = getComputedStyle(cell);
          const control = getComputedStyle(button);
          return {
            id: button.dataset.heatmapCell,
            background: color(style.backgroundColor),
            ink: color(control.color),
            overlay: color(control.backgroundColor),
            pattern: style.backgroundImage,
            border: style.borderTopStyle
          };
        });
      });
    const reading = (id: string) => {
      const cell = cells.find((item) => item.id === id);
      assert.ok(cell, `Missing actual cell ${id}`);
      return cell;
    };
    const [zero, mid, stale, high] = [
      "north-0",
      "north-1",
      "north-2",
      "north-4"
    ].map(reading);
    const values = [zero, mid, stale, high].map(({ background }) =>
      luminance(background)
    );
    for (let index = 1; index < values.length; index += 1) {
      expect((values[index] - values[index - 1]) * direction).toBeGreaterThan(
        0.018
      );
    }
    for (const { background, ink, overlay } of cells) {
      expect(overlay[3]).toBe(0);
      const bg = luminance(background);
      const fg = luminance(ink);
      expect(
        (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(stale.border).toBe("dashed");
    const missing = reading("north-3");
    const paused = reading("central-1");
    const error = reading("central-2");
    expect(missing.pattern).toContain("radial-gradient");
    expect(paused.pattern).toContain("repeating-linear-gradient");
    expect(error.background).not.toEqual(missing.background);
    expect(error.background).not.toEqual(paused.background);
    expect(error.background).not.toEqual(mid.background);
    await page.screenshot({
      path: info.outputPath(`heatmap-intensity-${theme}.png`),
      fullPage: true,
      animations: "disabled"
    });
  });
}

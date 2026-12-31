import { expect, test } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

test("plots signed values, counts overlapping observations without choosing a member, and uses host acceptance", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1536, height: 1024 });
  await page.goto("/apps/catalog/#scatter");
  const chart = page
    .getByRole("region", {
      name: "Temperature and pressure deviations",
      exact: true
    })
    .first();
  const table = page.getByRole("table", { name: "Exact coordinates" });
  const reference = table.getByRole("button", { name: /Select Reference,/u });
  const negative = table.getByRole("button", {
    name: /Select Negative drift,/u
  });
  const sampleA = table.getByRole("button", { name: /Select Sample A,/u });
  const sampleB = table.getByRole("button", { name: /Select Sample B,/u });
  const nearby = table.getByRole("button", { name: /Select Nearby sample,/u });
  const output = page.getByRole("status", { name: "Last stage event" });
  await expect(chart).toBeVisible();
  await expect(reference).toHaveAttribute("aria-pressed", "true");
  await expect(
    table.getByRole("button", { name: /Select Unavailable,/u })
  ).toBeDisabled();
  await expect(
    table.getByRole("row", { name: /Negative drift -7 -12/u })
  ).toBeVisible();
  const position = await page
    .locator('[data-observation="negative"]')
    .boundingBox();
  const origin = await page
    .locator('[data-observation="reference"]')
    .boundingBox();
  expect(position?.x).toBeLessThan(origin?.x ?? 0);
  expect(position?.y).toBeGreaterThan(origin?.y ?? Infinity);
  await page
    .locator('[data-scatter-marker="negative"] .stage-scatter-hit')
    .click();
  await expect(negative).toHaveAttribute("aria-pressed", "true");
  await expect(output).toContainText('"point": "negative"');
  const prior = await output.textContent();
  await page
    .locator('[data-scatter-marker="unavailable"] .stage-scatter-hit')
    .click();
  await expect(output).toHaveText(prior ?? "");
  const axes = await page.locator(".stage-scatter-plot").evaluate((plot) => {
    const axis = plot.querySelector(".stage-scatter-axis");
    const ticks = plot.querySelectorAll(".stage-scatter-x-ticks span");
    if (!axis || ticks.length !== 3) {
      throw new Error("Missing plot scale");
    }
    const bounds = axis.getBoundingClientRect();
    const centers = Array.from(ticks, (element) => {
      const tick = element.getBoundingClientRect();
      return tick.left + tick.width / 2;
    });
    return [
      Math.abs(centers[0] - bounds.left),
      Math.abs(centers[1] - (bounds.left + bounds.width / 2)),
      Math.abs(centers[2] - bounds.right)
    ];
  });
  expect(axes[0]).toBeLessThanOrEqual(2);
  expect(axes[1]).toBeLessThanOrEqual(2);
  expect(axes[2]).toBeLessThanOrEqual(2);
  const count = page.locator('[data-scatter-marker="sample-a"]');
  await expect(count.locator("text")).toHaveText("3");
  await count.locator(".stage-scatter-hit").click();
  await expect(sampleA).toBeFocused();
  await expect(output).toHaveText(prior ?? "");
  await expect(negative).toHaveAttribute("aria-pressed", "true");
  await sampleB.focus();
  await sampleB.press("Enter");
  await expect(sampleB).toHaveAttribute("aria-pressed", "true");
  await expect(sampleA).toHaveAttribute("aria-pressed", "false");
  await expect(output).toContainText('"point": "sample-b"');
  await nearby.press("Space");
  await expect(nearby).toHaveAttribute("aria-pressed", "true");
  await expect(output).toContainText('"point": "nearby"');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(1536);
  expect(
    await page
      .locator(".stage-scatter-coordinates")
      .evaluate((region) => region.scrollWidth - region.clientWidth)
  ).toBeLessThanOrEqual(1);
  await expect(
    table.getByRole("rowheader", { name: /Nearby sample/u })
  ).toBeInViewport();
  await expect(
    page.getByRole("combobox", { name: "Variant" }).locator("option:checked")
  ).toHaveText("Selectable observations");
  await page.screenshot({
    path: info.outputPath("scatter-desktop.png"),
    fullPage: true,
    animations: "disabled"
  });
  const variants = page.getByRole("combobox", { name: "Variant" });
  await variants.selectOption({ label: "Read-only observations" });
  await expect(table.getByRole("button")).toHaveCount(0);
  await expect(table.getByText("-7", { exact: true })).toBeVisible();
  await variants.selectOption({ label: "Empty" });
  await expect(
    page.getByText("No observations.", { exact: true })
  ).toBeVisible();
  await expect(table).toHaveCount(0);
});

const axisCenter = (element: Element, direction: "x" | "y") => {
  const bounds = element.getBoundingClientRect();
  return (
    bounds[direction] +
    bounds[({ x: "width", y: "height" } as const)[direction]] / 2
  );
};

test("aligns numeric labels with observations including narrow representable domains", async ({
  page
}) => {
  await page.setViewportSize({ width: 1536, height: 1024 });
  await page.goto("/apps/catalog/#scatter");
  const stage = page.locator("schema-stage");
  const axisLabels = async (axis: "x" | "y") =>
    await page.locator(`.stage-scatter-${axis}-ticks span`).allTextContents();
  const align = async (point: string, value: number, axis: "x" | "y") => {
    const mark = await page
      .locator(`[data-observation="${point}"]`)
      .evaluate(axisCenter, axis);
    const tick = await page
      .locator(`.stage-scatter-${axis}-ticks span`)
      .filter({
        hasText: new RegExp(`^${String(value).replaceAll(".", "\\.")}$`, "u")
      })
      .evaluate(axisCenter, axis);
    expect(Math.abs(mark - tick)).toBeLessThan(1);
  };
  await expect(page.locator(".stage-scatter-x-ticks span")).toHaveCount(3);
  await align("reference", 0, "x");
  await align("reference", 0, "y");

  const minimum = 1;
  const maximum = 1 + Number.EPSILON;
  await stage.evaluate(
    (element, range) => {
      const host = element.closest<SchemaStageElement>("schema-stage");
      if (!host) {
        throw new Error("Missing stage");
      }
      host.options = {
        ...host.options,
        document: {
          version: 1,
          id: "numeric-boundaries",
          events: [],
          schema: {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            type: "object",
            additionalProperties: false,
            properties: {}
          },
          data: {},
          layout: [
            {
              type: "scatter",
              id: "measurements",
              title: "Measurement coordinates",
              xAxis: { label: "Measurement", ...range },
              yAxis: { label: "Value", minimum: -1, maximum: 1 },
              points: [
                { id: "first", label: "First", x: range.minimum, y: 0 },
                { id: "last", label: "Last", x: range.maximum, y: 0 }
              ]
            }
          ]
        }
      };
    },
    { minimum, maximum }
  );
  await expect(page.locator(".stage-scatter-x-ticks span")).toHaveCount(2);
  const labels = await axisLabels("x");
  expect(labels.map(Number)).toEqual([minimum, maximum]);
  await align("first", minimum, "x");
  await align("last", maximum, "x");
});

test("host refusal and stale pointer and keyboard callbacks leave committed selection unchanged", async ({
  page
}) => {
  await page.goto("/apps/catalog/#scatter");
  const host = page.locator("schema-stage");
  await host.evaluate((element) => {
    element.dataset.requests = "0";
    element.addEventListener(
      "stage-event",
      (event) => {
        element.dataset.requests = String(Number(element.dataset.requests) + 1);
        event.stopImmediatePropagation();
      },
      { capture: true }
    );
  });
  const table = page.getByRole("table", { name: "Exact coordinates" });
  const negative = table.getByRole("button", {
    name: /Select Negative drift,/u
  });
  await negative.press("Enter");
  await expect(host).toHaveAttribute("data-requests", "1");
  await expect(negative).toHaveAttribute("aria-pressed", "false");
  await expect(
    table.getByRole("button", { name: /Select Reference,/u })
  ).toHaveAttribute("aria-pressed", "true");
  const witnessed = await host.evaluate((element) => {
    const stage = element.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing stage");
    }
    const button = stage.querySelector<HTMLButtonElement>(
      'button[id$=":point:negative"]'
    );
    const marker = stage.querySelector('[data-scatter-marker="negative"]');
    const { document } = stage.options;
    if (
      !button ||
      !marker ||
      document === null ||
      typeof document !== "object"
    ) {
      throw new Error("Missing scatter");
    }
    stage.options = {
      ...stage.options,
      document: { ...document, id: "other-scatter" }
    };
    button.click();
    marker.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return Number(stage.dataset.requests);
  });
  expect(witnessed).toBe(1);
});

test.describe("Korean compact scatter", () => {
  test.use({
    locale: "ko-KR",
    colorScheme: "dark",
    viewport: { width: 390, height: 844 }
  });

  test("keeps exact coordinates and focus available through local scroll", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#scatter");
    const plot = page.locator(".stage-scatter-scroll");
    expect(
      await plot.evaluate(
        (element) => element.scrollWidth - element.clientWidth
      )
    ).toBeGreaterThan(0);
    await plot.focus();
    await expect(plot).toBeFocused();
    const table = page.getByRole("table", { name: "정확한 좌표" });
    const sample = table.getByRole("button", { name: /표본 B,/u });
    await sample.focus();
    await sample.press("Enter");
    await expect(sample).toHaveAttribute("aria-pressed", "true");
    await expect(sample).toBeFocused();
    await expect(table.getByText("겹친 관측값 3개").first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    expect(
      await page
        .locator(".stage-scatter-coordinates")
        .evaluate((region) => region.scrollWidth - region.clientWidth)
    ).toBeLessThanOrEqual(1);
    await expect(
      table.getByRole("rowheader", { name: /표본 B/u })
    ).toBeInViewport();
    const actionBounds = await sample.boundingBox();
    expect(actionBounds?.width).toBeGreaterThanOrEqual(44);
    expect(actionBounds?.height).toBeGreaterThanOrEqual(44);
    const horizontalCaption = page.locator(".stage-scatter-axis-label");
    const captionBounds = await horizontalCaption.boundingBox();
    expect(captionBounds?.x).toBeGreaterThanOrEqual(0);
    expect(
      (captionBounds?.x ?? Infinity) + (captionBounds?.width ?? Infinity)
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: info.outputPath("scatter-mobile-ko.png"),
      fullPage: true,
      animations: "disabled"
    });
  });
});

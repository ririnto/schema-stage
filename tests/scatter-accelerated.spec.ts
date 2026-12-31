import { expect, test } from "@playwright/test";
import type { SchemaStageElement } from "@schema-stage/web";

test.use({
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("uses native rendering by default and accelerated points retain host identity, zoom and fallback", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/apps/catalog/#scatter");
  const variant = page.getByRole("combobox", { name: "Variant" });
  const canvas = page.locator(".stage-scatter-gpu canvas");
  const table = page.getByRole("table", { name: "Exact coordinates" });
  await expect(canvas).toHaveCount(0);
  await variant.selectOption({ label: "Accelerated observations" });
  await expect(canvas).toBeVisible();
  await variant.focus();
  await page.evaluate(() =>
    window.dispatchEvent(new HashChangeEvent("hashchange"))
  );
  await expect(canvas).toBeVisible();
  await expect(variant).toBeFocused();
  await expect(page.locator(".stage-scatter-plot svg")).toBeHidden();
  const negative = table.getByRole("button", {
    name: /Select Negative drift,/u
  });
  const sampleA = table.getByRole("button", { name: /Select Sample A,/u });
  const sampleB = table.getByRole("button", { name: /Select Sample B,/u });
  const unavailable = table.getByRole("button", {
    name: /Select Unavailable,/u
  });
  const output = page.getByRole("status", { name: "Last stage event" });
  const plotPoint = async (plotX: number, plotY: number) =>
    await canvas.evaluate(
      (element, { x, y }) => {
        const scale = Math.max(
          540 / element.clientWidth,
          340 / element.clientHeight
        );
        return {
          x: element.clientWidth / 2 + (x - 240) / scale,
          y: element.clientHeight / 2 + (y - 140) / scale
        };
      },
      { x: plotX, y: plotY }
    );
  await canvas.click({ position: await plotPoint(93, 206) });
  await expect(negative).toHaveAttribute("aria-pressed", "true");
  await expect(output).toContainText('"point": "negative"');
  const prior = await output.textContent();
  await canvas.click({ position: await plotPoint(408, 206) });
  await expect(unavailable).toBeDisabled();
  await expect(output).toHaveText(prior ?? "");
  await canvas.click({ position: await plotPoint(324, 90.5) });
  await expect(sampleA).toBeFocused();
  await expect(output).toHaveText(prior ?? "");
  await sampleB.press("Enter");
  await expect(sampleB).toHaveAttribute("aria-pressed", "true");
  await expect(output).toContainText('"point": "sample-b"');
  const initial = await canvas.screenshot({
    path: info.outputPath("scatter-three-overview.png")
  });
  await page
    .getByRole("button", { name: "Zoom in", exact: true })
    .press("Enter");
  await expect
    .poll(async () => {
      const frame = await canvas.screenshot();
      return frame.equals(initial);
    })
    .toBe(false);
  const zoomed = await canvas.screenshot();
  const bounds = await canvas.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  });
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width / 2 + 60,
    bounds.y + bounds.height / 2 + 30,
    { steps: 6 }
  );
  await page.mouse.up();
  await expect
    .poll(async () => {
      const frame = await canvas.screenshot();
      return frame.equals(zoomed);
    })
    .toBe(false);
  await page
    .getByRole("button", { name: "Reset view", exact: true })
    .press("Enter");
  await canvas.click({ position: await plotPoint(93, 206) });
  await expect(negative).toHaveAttribute("aria-pressed", "true");
  await expect(output).toContainText('"point": "negative"');
  await sampleB.press("Enter");
  await expect(sampleB).toHaveAttribute("aria-pressed", "true");
  await canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) {
      throw new TypeError("Missing GPU canvas.");
    }
    const extension = element
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    if (!extension) {
      throw new Error("Missing context-loss support.");
    }
    extension.loseContext();
  });
  await expect(canvas).toHaveCount(0);
  await expect(page.locator(".stage-scatter-plot svg")).toBeVisible();
  await expect(sampleB).toHaveAttribute("aria-pressed", "true");
  await expect(table.getByRole("button")).toHaveCount(6);
  await variant.selectOption({ label: "Dense accelerated observations" });
  await expect(canvas).toBeVisible();
  await expect(table.getByRole("button")).toHaveCount(160);
  await canvas.screenshot({
    path: info.outputPath("scatter-three-dense-desktop.png")
  });
});

test.describe("dense compact Korean scatter", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    hasTouch: true
  });

  test("renders the dense scene, keeps all coordinate actions and disposes on replacement", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#scatter");
    const variant = page.getByRole("combobox", { name: "변형" });
    await variant.selectOption({ label: "고밀도 가속 관측값" });
    const canvas = page.locator(".stage-scatter-gpu canvas");
    const table = page.getByRole("table", { name: "정확한 좌표" });
    await expect(canvas).toBeVisible();
    await expect(table.getByRole("button")).toHaveCount(160);
    await canvas.screenshot({
      path: info.outputPath("scatter-three-dense-mobile.png")
    });
    const reading = table.getByRole("button", { name: /^측정값 17,/u });
    await reading.tap();
    await expect(reading).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "확대", exact: true }).tap();
    await page.getByRole("button", { name: "확대", exact: true }).tap();
    await canvas.screenshot({
      path: info.outputPath("scatter-three-dense-mobile-zoom.png")
    });
    const context = await canvas.evaluateHandle((element) =>
      element instanceof HTMLCanvasElement ? element.getContext("webgl2") : null
    );
    await variant.selectOption({ label: "데이터 없음" });
    await expect(canvas).toHaveCount(0);
    await expect
      .poll(async () => await context.evaluate((gl) => gl?.isContextLost()))
      .toBe(true);
    await context.dispose();
  });
});

test("honors the host acceleration preference without changing the document or selection", async ({
  page
}) => {
  await page.goto("/apps/catalog/");
  await page
    .getByRole("navigation", { name: "Components" })
    .getByRole("link", { name: "Scatter plot", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Accelerated observations" });
  const canvas = page.locator(".stage-scatter-gpu canvas");
  const selected = page
    .getByRole("table", { name: "Exact coordinates" })
    .getByRole("button", { name: /Select Negative drift,/u });
  const setHardwareAcceleration = async (enabled: boolean) => {
    await page.evaluate((hardwareAcceleration) => {
      const stage = document.querySelector<SchemaStageElement>("schema-stage");
      if (stage === null) {
        throw new Error("Missing catalog stage");
      }
      stage.options = { ...stage.options, hardwareAcceleration };
    }, enabled);
  };
  await expect(canvas).toBeVisible();
  await selected.press("Enter");
  const previous = await canvas.elementHandle();
  expect(previous).not.toBeNull();
  await setHardwareAcceleration(false);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator(".stage-scatter-plot svg")).toBeVisible();
  await expect
    .poll(
      async () =>
        await previous?.evaluate(
          (element) =>
            element instanceof HTMLCanvasElement &&
            element.getContext("webgl2")?.isContextLost()
        )
    )
    .toBe(true);
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await setHardwareAcceleration(true);
  await expect(canvas).toBeVisible();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
});

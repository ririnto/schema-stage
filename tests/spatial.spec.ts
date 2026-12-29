import { expect, test } from "@playwright/test";

test.use({
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("the component catalog presents variants and observed events", async ({
  page
}) => {
  await page.goto("/apps/catalog/#table");
  await expect(page.getByRole("heading", { name: "Table" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Observations" })).toBeVisible();
  await page.getByRole("button", { name: "Inspect" }).first().press("Enter");
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"type":"row"');
  await page.getByLabel("Variant").selectOption("Empty");
  await expect(page.getByText("No records match these filters.")).toBeVisible();
});

test("selects the same point with the plot and the keyboard, and releases WebGL when leaving", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 864 });
  await page.goto("/apps/catalog/#spatial");
  const section = page.getByRole("region", { name: "Terrain observations" });
  const canvas = section.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(
    section.getByRole("table", { name: "Point coordinates" })
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);

  const center = await canvas.evaluate((element) => ({
    x: element.clientWidth / 2,
    y: element.clientHeight / 2
  }));
  await canvas.click({ position: center });
  const event = page.getByRole("status", { name: "Last stage event" });
  await expect(event).toHaveText(
    '{"type":"point","source":"terrain-plot","event":"inspect","point":"bench"}'
  );

  const crest = section.getByRole("button", { name: "Crest" });
  await crest.press("Enter");
  await expect(crest).toBeFocused();
  await expect(crest).toHaveAttribute("aria-pressed", "true");
  await expect(event).toContainText('"point":"crest"');

  const before = await canvas.screenshot();
  await section.getByRole("button", { name: "Zoom in" }).press("Enter");
  const enlarged = await canvas.screenshot();
  expect(enlarged.equals(before)).toBe(false);
  await section.getByRole("button", { name: "Reset view" }).press("Enter");
  const restored = await canvas.screenshot();
  expect(restored.equals(before)).toBe(true);

  const bounds = await canvas.evaluate((element) => {
    const { x, y } = element.getBoundingClientRect();
    return { x, y };
  });
  await page.mouse.move(bounds.x + center.x, bounds.y + center.y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + center.x + 36, bounds.y + center.y + 17, {
    steps: 4
  });
  await page.mouse.up();
  const rotated = await canvas.screenshot();
  expect(rotated.equals(restored)).toBe(false);
  await expect(event).toContainText('"point":"crest"');

  const context = await canvas.evaluateHandle((element) =>
    element instanceof HTMLCanvasElement ? element.getContext("webgl2") : null
  );
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Text", exact: true })
    .click();
  await expect(canvas).toHaveCount(0);
  await expect
    .poll(async () => await context.evaluate((gl) => gl?.isContextLost()))
    .toBe(true);
  await context.dispose();
});

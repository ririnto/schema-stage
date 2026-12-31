import { expect, test } from "@playwright/test";

test.use({
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

test("selects native topology evidence through an accelerated canvas and recovers after context loss", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/apps/catalog/#topology");
  const variant = page.getByRole("combobox", { name: "Variant" });
  await variant.selectOption({ label: "Accelerated topology" });
  const canvas = page.locator(".stage-topology-gpu canvas");
  const nodes = page.getByRole("table", { name: "Topology nodes" });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  await expect(canvas).toBeVisible();
  await expect(page.locator(".stage-topology-native svg")).toBeHidden();
  await expect(nodes).toBeVisible();
  const position = await canvas.evaluate((element) => ({
    x: element.clientWidth / 4,
    y: element.clientHeight / 2
  }));
  await canvas.click({ position });
  await expect(
    nodes.getByRole("button", { name: "North site" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sensor-a");
  const observed = page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", { name: "North site → South site · Observed" });
  const edgePosition = await canvas.evaluate((element) => ({
    x: element.clientWidth / 2,
    y: element.clientHeight * 0.79
  }));
  await canvas.click({ position: edgePosition });
  await expect(observed).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sample-a");
  await expect(evidence).not.toContainText("route-a");
  const edge = page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", {
      name: "North site → South site · Configured"
    });
  await edge.press("Enter");
  await expect(evidence).toContainText("route-a");
  await expect(evidence).not.toContainText("sample-a");
  const initial = await canvas.screenshot({
    path: info.outputPath("topology-three-overview.png")
  });
  await page.getByRole("button", { name: "Zoom in" }).press("Enter");
  await expect
    .poll(async () => {
      const after = await canvas.screenshot();
      return after.equals(initial);
    })
    .toBe(false);
  await page.getByRole("button", { name: "Reset view" }).press("Enter");
  await expect
    .poll(async () => {
      const after = await canvas.screenshot();
      return after.equals(initial);
    })
    .toBe(true);
  const before = await canvas.screenshot();
  const bounds = await canvas.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  });
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  );
  await page.mouse.wheel(0, -160);
  await expect
    .poll(async () => {
      const after = await canvas.screenshot();
      return after.equals(before);
    })
    .toBe(false);
  const zoomed = await canvas.screenshot();
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width / 2 + 35,
    bounds.y + bounds.height / 2 + 20,
    { steps: 4 }
  );
  await page.mouse.up();
  await expect
    .poll(async () => {
      const after = await canvas.screenshot();
      return after.equals(zoomed);
    })
    .toBe(false);
  await expect(edge).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "More detail" }).press("Enter");
  await expect(page.getByText("Detail level 1 of 2")).toBeVisible();
  await expect(canvas).toBeVisible();
  await canvas.screenshot({
    path: info.outputPath("topology-three-desktop.png")
  });
  await canvas.evaluate((element) => {
    const gl =
      element instanceof HTMLCanvasElement
        ? element.getContext("webgl2")
        : null;
    const lose = gl?.getExtension("WEBGL_lose_context");
    if (!lose) {
      throw new Error("Context loss is not supported.");
    }
    lose.loseContext();
  });
  await expect(canvas).toHaveCount(0);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Accelerated rendering is unavailable." })
  ).toBeVisible();
  await expect(page.locator(".stage-topology-native svg")).toBeVisible();
  await nodes.getByRole("button", { name: "Sensor group" }).press("Enter");
  await expect(evidence).toContainText("sensor-a");
});

test.describe("compact Korean accelerated topology", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("keeps accessible evidence and releases the rendering context on replacement", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#topology");
    const variant = page.getByRole("combobox", { name: "변형" });
    await variant.selectOption({ label: "가속 토폴로지" });
    const canvas = page.locator(".stage-topology-gpu canvas");
    await expect(canvas).toBeVisible();
    await page
      .getByRole("table", { name: "방향 연결" })
      .getByRole("button", { name: "북쪽 현장 → 남쪽 현장 · 관측됨" })
      .press("Enter");
    await expect(page.getByRole("region", { name: "선택 증거" })).toContainText(
      "sample-a"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await canvas.screenshot({
      path: info.outputPath("topology-three-mobile.png")
    });
    const context = await canvas.evaluateHandle((element) =>
      element instanceof HTMLCanvasElement ? element.getContext("webgl2") : null
    );
    await variant.selectOption({ label: "로딩 중" });
    await expect(canvas).toHaveCount(0);
    await expect
      .poll(async () => await context.evaluate((gl) => gl?.isContextLost()))
      .toBe(true);
    await context.dispose();
  });
});

test("does not mount an accelerated view after switching away during module loading", async ({
  page
}) => {
  const module = "**/packages/web/dist/topology-three.js";
  await page.route(module, async (route) => {
    await page.getByText("Loading topology…").waitFor({ state: "visible" });
    await route.continue();
  });
  await page.goto("/apps/catalog/#topology");
  const request = page.waitForRequest(module);
  const variant = page.getByRole("combobox", { name: "Variant" });
  await variant.selectOption({ label: "Accelerated topology" });
  await request;
  const loaded = page.waitForResponse(module);
  await variant.selectOption({ label: "Loading" });
  await expect(page.getByText("Loading topology…")).toBeVisible();
  await loaded;
  await expect(page.locator(".stage-topology-gpu canvas")).toHaveCount(0);
  await variant.selectOption({ label: "Accelerated topology" });
  await expect(page.locator(".stage-topology-gpu canvas")).toBeVisible();
});

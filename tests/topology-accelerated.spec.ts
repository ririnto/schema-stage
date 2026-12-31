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
    .getByRole("button", {
      name: "Inspect: North site → South site · Observed"
    });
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
      name: "Inspect: North site → South site · Configured"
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
      .getByRole("button", { name: "확인: 북쪽 현장 → 남쪽 현장 · 관측됨" })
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

test.describe("dense compact Korean topology", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    hasTouch: true
  });

  test("focuses a dense node and selects it by touch without page overflow", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#topology");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "고밀도 가속 토폴로지" });
    const canvas = page.locator(".stage-topology-gpu canvas");
    await expect(canvas).toBeVisible();
    await page.getByRole("button", { name: "상세 수준 높이기" }).tap();
    const nodes = page.getByRole("table", { name: "토폴로지 노드" });
    await expect(nodes.getByRole("button")).toHaveCount(28);
    const target = nodes.getByRole("button", {
      name: "센서 그룹 17",
      exact: true
    });
    await target.tap();
    await page.getByRole("button", { name: "선택 항목 확대" }).tap();
    await canvas.screenshot({
      path: info.outputPath("topology-three-dense-mobile.png")
    });
    await nodes
      .getByRole("button", { name: "센서 그룹 18", exact: true })
      .tap();
    const center = await canvas.evaluate((element) => ({
      x: element.clientWidth / 2,
      y: element.clientHeight / 2
    }));
    await canvas.tap({ position: center });
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: "선택 증거" })).toContainText(
      "sensor-17"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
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

test("renders the dense scope, focuses a selected node for pointer inspection, and keeps complete evidence on GPU loss", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/apps/catalog/#topology");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Dense accelerated topology" });
  const canvas = page.locator(".stage-topology-gpu canvas");
  await expect(canvas).toBeVisible();
  await page.getByRole("button", { name: "More detail" }).press("Enter");
  const nodes = page.getByRole("table", { name: "Topology nodes" });
  const edges = page.getByRole("table", { name: "Directed connections" });
  await expect(nodes.getByRole("button")).toHaveCount(28);
  await expect(edges.getByRole("button")).toHaveCount(48);
  await expect(canvas).toBeVisible();
  await expect(page.locator(".stage-topology-native svg")).toHaveCount(0);
  await canvas.screenshot({
    path: info.outputPath("topology-three-dense-overview.png")
  });
  const target = nodes.getByRole("button", {
    name: "Sensor group 17",
    exact: true
  });
  await target.press("Enter");
  await expect(target).toHaveAttribute("aria-pressed", "true");
  const selectedPreview = await canvas.screenshot();
  await page.getByRole("button", { name: "Focus selection" }).press("Enter");
  await expect
    .poll(async () => {
      const current = await canvas.screenshot();
      return current.equals(selectedPreview);
    })
    .toBe(false);
  await canvas.screenshot({
    path: info.outputPath("topology-three-dense-focus.png")
  });
  const center = await canvas.evaluate((element) => ({
    x: element.clientWidth / 2,
    y: element.clientHeight / 2
  }));
  await nodes
    .getByRole("button", { name: "Sensor group 18", exact: true })
    .press("Enter");
  await canvas.click({ position: center });
  await expect(target).toHaveAttribute("aria-pressed", "true");
  const observed = edges.getByRole("button", {
    name: "Inspect: North site 3 → Sensor group 17 · Observed",
    exact: true
  });
  const configured = edges.getByRole("button", {
    name: "Inspect: North site 3 → Sensor group 17 · Configured",
    exact: true
  });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  await observed.press("Enter");
  await expect(evidence).toContainText("sample-sensor-17");
  await expect(evidence).not.toContainText("route-sensor-17");
  await configured.press("Enter");
  await expect(evidence).toContainText("route-sensor-17");
  await expect(evidence).not.toContainText("sample-sensor-17");
  await canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement)) {
      throw new TypeError("Missing GPU canvas");
    }
    const extension = element
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    if (!extension) {
      throw new Error("Missing context loss extension");
    }
    extension.loseContext();
  });
  await expect(canvas).toHaveCount(0);
  await expect(page.getByText(/scope is too dense/u)).toBeVisible();
  await expect(nodes.getByRole("button")).toHaveCount(28);
  await expect(edges.getByRole("button")).toHaveCount(48);
  await expect(configured).toHaveAttribute("aria-pressed", "true");
});

test("refreshes scoped evidence without replacing the accelerated canvas", async ({
  page
}) => {
  await page.goto("/apps/catalog/#topology");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Refreshable topology" });
  const canvas = page.locator(".stage-topology-gpu canvas");
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  const connections = page.getByRole("table", { name: "Directed connections" });
  const observed = connections.getByRole("button", {
    name: "Inspect: North site → South site · Observed"
  });
  await expect(canvas).toBeVisible();
  const original = await canvas.elementHandle();
  await observed.press("Enter");
  await expect(evidence).toContainText("sample-b");
  await page.getByRole("button", { name: "Refresh observations" }).click();
  await expect(observed).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sample-a");
  await expect(evidence).not.toContainText("sample-b");
  expect(
    await canvas.evaluate((element, prior) => element === prior, original)
  ).toBe(true);
  await page.getByRole("button", { name: "More detail" }).click();
  await page
    .getByRole("table", { name: "Topology nodes" })
    .getByRole("button", { name: "Sensor group" })
    .click();
  await page.getByRole("button", { name: "Refresh observations" }).click();
  await expect(page.getByText("Detail level 1 of 2")).toBeVisible();
  await expect(evidence).toContainText("sensors");
  await page.getByRole("button", { name: "End scope" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(canvas).toHaveCount(0);
  await expect(evidence).toHaveCount(0);
  await expect(
    page.getByRole("status", { name: "Last host callback" })
  ).toContainText('"selection": null');
  await page.getByRole("button", { name: "Restore observations" }).click();
  await expect(page.getByText("Detail level 1 of 2")).toBeVisible();
  await expect(
    page
      .getByRole("table", { name: "Topology nodes" })
      .getByRole("button", { name: "Sensor group" })
  ).toHaveAttribute("aria-pressed", "false");
});

test("refreshes trusted host inspection alongside shared selection evidence", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/apps/catalog/#topology");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Refreshable topology" });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  const observed = page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", {
      name: "Inspect: North site → South site · Observed"
    });
  await expect(evidence.getByText("Observed samples per minute")).toHaveCount(
    0
  );
  await observed.press("Enter");
  await expect(evidence.getByText("60", { exact: true })).toBeVisible();
  await expect(evidence.getByText("sample-b", { exact: true })).toBeVisible();
  await page
    .locator(".stage-topology-visual")
    .screenshot({ path: info.outputPath("host-inspection-desktop.png") });
  await evidence
    .getByRole("button", { name: "Refresh selected evidence" })
    .press("Enter");
  await expect(evidence.getByText("42", { exact: true })).toBeVisible();
  await expect(evidence.getByText("sample-b", { exact: true })).toHaveCount(0);
  await expect(observed).toBeFocused();
  await page.getByRole("button", { name: "More detail" }).press("Enter");
  await expect(evidence.getByText("Observed samples per minute")).toHaveCount(
    0
  );
  const sensors = page
    .getByRole("table", { name: "Topology nodes" })
    .getByRole("button", { name: "Sensor group" });
  await sensors.press("Enter");
  await expect(
    evidence.getByText("Unavailable", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "End scope" }).press("Enter");
  await expect(evidence).toHaveCount(0);
  await page
    .getByRole("button", { name: "Restore observations" })
    .press("Enter");
  await expect(evidence.getByRole("button")).toHaveCount(0);
  await page.getByRole("button", { name: "Less detail" }).press("Enter");
  await observed.press("Enter");
  await page.setViewportSize({ width: 768, height: 1024 });
  const action = evidence.getByRole("button", {
    name: "Refresh selected evidence"
  });
  await action.scrollIntoViewIfNeeded();
  await action.focus();
  await expect(action).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(768);
  await page.screenshot({
    path: info.outputPath("host-inspection-tablet.png")
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(evidence.getByText("60", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(390);
  await page
    .locator(".stage-topology-visual")
    .screenshot({ path: info.outputPath("host-inspection-compact.png") });
  await page.getByRole("button", { name: "More detail" }).press("Enter");
  await page.getByRole("button", { name: "More detail" }).press("Enter");
  await page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", { name: "Inspect: Sensor B → Collector · Observed" })
    .press("Enter");
  await expect(evidence.getByText("18", { exact: true })).toBeVisible();
  await evidence
    .getByRole("button", { name: "Refresh selected evidence" })
    .press("Enter");
  await expect(evidence.getByRole("button")).toHaveCount(0);
  await expect(page.locator(".stage-topology")).toBeFocused();
});

test.describe("Korean host inspector", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("renders scoped host facts and an accessible action in compact Korean", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#topology");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "새로 고침 가능한 토폴로지" });
    const toggle = page.getByRole("checkbox", { name: "하드웨어 가속" });
    const canvas = page.locator(".stage-topology-gpu canvas");
    await expect(canvas).toBeVisible();
    await toggle.press("Space");
    await expect(toggle).not.toBeChecked();
    await expect(canvas).toHaveCount(0);
    await expect(page.locator(".stage-topology-graph svg")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: info.outputPath("topology-software-ko.png")
    });
    await toggle.press("Space");
    await expect(toggle).toBeChecked();
    await expect(canvas).toBeVisible();
    await page.screenshot({
      path: info.outputPath("topology-hardware-ko.png")
    });
    const observed = page
      .getByRole("table", { name: "방향 연결" })
      .getByRole("button", { name: "확인: 북쪽 현장 → 남쪽 현장 · 관측됨" });
    await observed.press("Enter");
    const evidence = page.getByRole("region", { name: "선택 증거" });
    await expect(evidence.getByText("분당 관측 샘플")).toBeVisible();
    await expect(evidence.getByText("60", { exact: true })).toBeVisible();
    const action = evidence.getByRole("button", {
      name: "선택한 증거 새로 고침"
    });
    await action.scrollIntoViewIfNeeded();
    await action.focus();
    await expect(action).toBeFocused();
    await page.screenshot({ path: info.outputPath("host-inspection-ko.png") });
    await action.press("Enter");
    await expect(evidence.getByText("42", { exact: true })).toBeVisible();
    await expect(observed).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});

test("switches hardware acceleration off and on without losing selected topology evidence", async ({
  page
}, info) => {
  await page.goto("/apps/catalog/");
  await page
    .getByRole("navigation", { name: "Components" })
    .getByRole("link", { name: "Topology relationships", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Refreshable topology" });
  const canvas = page.locator(".stage-topology-gpu canvas");
  const toggle = page.getByRole("checkbox", { name: "Hardware acceleration" });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  const selected = page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", {
      name: "Inspect: North site → South site · Observed"
    });
  await expect(canvas).toBeVisible();
  await selected.press("Enter");
  await expect(evidence).toContainText("sample-b");
  const previous = await canvas.elementHandle();
  expect(previous).not.toBeNull();
  await toggle.uncheck();
  await expect(canvas).toHaveCount(0);
  await expect(page.locator(".stage-topology-graph svg")).toBeVisible();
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
  await expect(evidence).toContainText("sample-b");
  await page.getByRole("button", { name: "Refresh observations" }).click();
  await expect(evidence).not.toContainText("sample-b");
  await page.screenshot({ path: info.outputPath("topology-software.png") });
  await toggle.check();
  await expect(canvas).toBeVisible();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sample-a");
  await page.screenshot({ path: info.outputPath("topology-hardware.png") });
  await page.setViewportSize({ width: 768, height: 1024 });
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(768);
  await page.screenshot({
    path: info.outputPath("topology-hardware-tablet.png")
  });
});

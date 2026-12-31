import { expect, test } from "@playwright/test";

test("explores three explicit topology depths and inspects distinct connection evidence", async ({
  page
}) => {
  await page.goto("/apps/catalog/#topology");
  const nodes = page.getByRole("table", { name: "Topology nodes" });
  const edges = page.getByRole("table", { name: "Directed connections" });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  const callback = page.getByRole("status", { name: "Last host callback" });
  await expect(page.getByText("Detail level 0 of 2")).toBeVisible();
  await expect(nodes.getByRole("row")).toHaveCount(3);
  await expect(edges.getByRole("row")).toHaveCount(5);
  const observed = edges.getByRole("button", {
    name: "Inspect: North site → South site · Observed"
  });
  await expect(observed).toHaveAccessibleName(/^Inspect: .+ · Observed$/u);
  await expect(observed).toHaveText("Inspect");
  await observed.press("Enter");
  await expect(observed).toBeFocused();
  await expect(observed).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sample-a");
  await expect(evidence).toContainText("sample-b");
  await expect(evidence).not.toContainText("route-a");
  await expect(callback).toContainText('"kind": "observed"');
  await edges
    .getByRole("button", {
      name: "Inspect: North site → South site · Configured"
    })
    .press("Space");
  await expect(evidence).toContainText("route-a");
  await expect(evidence).not.toContainText("sample-a");
  await edges
    .getByRole("button", {
      name: "Inspect: North site → North site · Observed"
    })
    .press("Enter");
  await expect(evidence).toContainText("local-sample");
  const more = page.getByRole("button", { name: "More detail" });
  await more.press("Enter");
  await expect(more).toBeFocused();
  await expect(page.getByText("Detail level 1 of 2")).toBeVisible();
  await expect(
    nodes.getByRole("button", { name: "Sensor group" })
  ).toBeVisible();
  await expect(callback).toContainText('"selection": null');
  await nodes.getByRole("button", { name: "North site" }).press("Enter");
  await expect(evidence).toContainText("north");
  await more.press("Enter");
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("aria-disabled", "true");
  await expect(nodes.getByRole("button", { name: "Sensor A" })).toBeVisible();
  await expect(
    nodes.getByRole("button", { name: "North site" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    edges.getByRole("button", {
      name: "Inspect: Sensor A → Collector · Observed"
    })
  ).toBeVisible();
  await page.getByRole("button", { name: "Less detail" }).press("Enter");
  await expect(page.getByText("Detail level 1 of 2")).toBeVisible();
});

test("distinguishes loading, failure and empty topology without fabricated connections", async ({
  page
}) => {
  await page.goto("/apps/catalog/#topology");
  const variant = page.getByRole("combobox", { name: "Variant" });
  await variant.selectOption({ label: "Loading" });
  await expect(page.getByText("Loading topology…")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Observation network" })
  ).toHaveAttribute("aria-busy", "true");
  await expect(
    page.getByRole("table", { name: "Directed connections" })
  ).toHaveCount(0);
  await variant.selectOption({ label: "Failed" });
  await expect(page.getByRole("alert")).toHaveText(
    "Topology could not be loaded."
  );
  await variant.selectOption({ label: "Empty" });
  await expect(page.getByText("No topology nodes.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Topology nodes" })).toHaveCount(
    0
  );
});

test.describe("localized narrow topology", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 320, height: 800 },
    colorScheme: "dark"
  });

  test("keeps directional evidence and keyboard controls available without page overflow", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#topology");
    await expect(
      page.getByRole("heading", { name: "토폴로지 관계" })
    ).toBeVisible();
    await page
      .getByRole("table", { name: "방향 연결" })
      .getByRole("button", { name: "확인: 북쪽 현장 → 남쪽 현장 · 관측됨" })
      .press("Enter");
    await expect(page.getByRole("region", { name: "선택 증거" })).toContainText(
      "sample-a"
    );
    await page.getByRole("button", { name: "상세 수준 높이기" }).press("Enter");
    await expect(page.getByText("상세 수준 1/2")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
  });
});

test("selects actual graph nodes and directed arrows with the same native evidence", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1536, height: 1024 });
  await page.goto("/apps/catalog/#topology");
  const graph = page.getByRole("region", { name: "Directed graph" });
  const nodes = page.getByRole("table", { name: "Topology nodes" });
  const edges = page.getByRole("table", { name: "Directed connections" });
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  await expect(graph.locator("[data-graph-node]")).toHaveCount(2);
  await expect(graph.locator("[data-graph-edge]")).toHaveCount(4);
  await graph.locator('[data-graph-node="north"] rect').click();
  await expect(
    nodes.getByRole("button", { name: "North site" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sensor-a");
  const edgeIdentity = JSON.stringify(["north", "south", "observed"]);
  const observed = graph.locator(
    `path[data-graph-edge=${JSON.stringify(edgeIdentity)}]`
  );
  const point = await observed.evaluate((path) => {
    if (!(path instanceof SVGPathElement)) {
      throw new TypeError("Missing actual directed path");
    }
    const matrix = path.getScreenCTM();
    if (!matrix) {
      throw new Error("Missing graph screen geometry");
    }
    const middle = path
      .getPointAtLength(path.getTotalLength() / 2)
      .matrixTransform(matrix);
    return { x: middle.x, y: middle.y };
  });
  await page.mouse.click(point.x, point.y);
  await expect(
    edges.getByRole("button", {
      name: "Inspect: North site → South site · Observed"
    })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(observed.locator("..")).toHaveAttribute("data-selected", "true");
  await expect(evidence).toContainText("sample-b");
  await expect(evidence).not.toContainText("route-a");
  const configured = edges.getByRole("button", {
    name: "Inspect: North site → South site · Configured"
  });
  await configured.press("Enter");
  await expect(configured).toBeFocused();
  await expect(evidence).toContainText("route-a");
  await expect(
    graph
      .locator(
        `path[data-graph-edge=${JSON.stringify(JSON.stringify(["north", "south", "configured"]))}]`
      )
      .locator("..")
  ).toHaveAttribute("data-selected", "true");
  const more = page.getByRole("button", { name: "More detail" });
  await more.press("Enter");
  await more.press("Enter");
  await expect(graph.locator("[data-graph-node]")).toHaveCount(7);
  await expect(graph.locator("[data-graph-edge]")).toHaveCount(5);
  await expect(evidence).toContainText("Select a node or connection");
  await nodes.getByRole("button", { name: "Sensor A" }).press("Enter");
  await expect(graph.locator('[data-graph-node="sensor-a"]')).toHaveAttribute(
    "data-selected",
    "true"
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(1536);
  await page.screenshot({
    path: info.outputPath("topology-graph-desktop.png"),
    fullPage: true,
    animations: "disabled"
  });
});

test("preserves all native table identities beyond the graph preview bounds", async ({
  page
}) => {
  await page.goto("/apps/catalog/#topology");
  const variant = page.getByRole("combobox", { name: "Variant" });
  await variant.selectOption({ label: "Dense scope" });
  await expect(page.getByText(/scope is too dense/u)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Directed graph" })
  ).toHaveCount(0);
  const nodes = page.getByRole("table", { name: "Topology nodes" });
  await expect(nodes.getByRole("row")).toHaveCount(26);
  await nodes
    .getByRole("button", { name: "Sensor group 25", exact: true })
    .press("Enter");
  await expect(
    page.getByRole("region", { name: "Selection evidence" })
  ).toContainText("sensor-25");
  await variant.selectOption({ label: "Table-only alternative" });
  await expect(nodes.getByRole("row")).toHaveCount(3);
  await expect(
    page.getByRole("region", { name: "Directed graph" })
  ).toHaveCount(0);
});

test.describe("Compact Korean graph", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("keeps a scrollable graph and selected evidence usable in compact mode", async ({
    page
  }, info) => {
    await page.goto("/apps/catalog/#topology");
    const graph = page.getByRole("region", { name: "방향 그래프" });
    await expect(graph.locator("[data-graph-node]")).toHaveCount(2);
    const dimensions = await graph.evaluate((element) => ({
      scroll: element.scrollWidth,
      visible: element.clientWidth
    }));
    expect(dimensions.scroll).toBeGreaterThan(dimensions.visible);
    await expect(page.getByText(/그래프를 스크롤하면/u)).toBeVisible();
    await expect(graph).toHaveAccessibleDescription(/그래프를 스크롤하면/u);
    await graph.press("ArrowRight");
    await expect(graph).toBeFocused();
    await expect
      .poll(async () => await graph.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await graph.press("ArrowLeft");
    await expect
      .poll(async () => await graph.evaluate((element) => element.scrollLeft))
      .toBe(0);
    const north = page
      .getByRole("table", { name: "토폴로지 노드" })
      .getByRole("button", { name: "북쪽 현장" });
    await north.press("Enter");
    await expect(north).toBeFocused();
    await expect(graph.locator('[data-graph-node="north"]')).toHaveAttribute(
      "data-selected",
      "true"
    );
    await expect(page.getByRole("region", { name: "선택 증거" })).toContainText(
      "sensor-a"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: info.outputPath("topology-graph-mobile.png"),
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

for (const { theme, locale, width, tableName, edgeName } of [
  {
    theme: "light",
    locale: "en-US",
    width: 1536,
    tableName: "Directed connections",
    edgeName: "Inspect: North site → South site · Observed"
  },
  {
    theme: "dark",
    locale: "ko-KR",
    width: 390,
    tableName: "방향 연결",
    edgeName: "확인: 북쪽 현장 → 남쪽 현장 · 관측됨"
  }
] as const) {
  test.describe(`Topology button contrast and fit in ${theme} mode`, () => {
    test.use({ locale, colorScheme: theme, viewport: { width, height: 1024 } });

    test("keeps actual selected and unselected actions readable on a single line", async ({
      page
    }) => {
      await page.goto("/apps/catalog/#topology");
      const selected = page
        .getByRole("table", { name: tableName })
        .getByRole("button", { name: edgeName });
      await selected.press("Enter");
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      const controls = await page
        .locator(".stage-topology-table table button")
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
            const style = getComputedStyle(button);
            const range = document.createRange();
            range.selectNodeContents(button);
            const bounds = button.getBoundingClientRect();
            return {
              pressed: button.getAttribute("aria-pressed"),
              background: color(style.backgroundColor),
              ink: color(style.color),
              lines: new Set([...range.getClientRects()].map(({ top }) => top))
                .size,
              height: bounds.height,
              width: bounds.width
            };
          });
        });
      expect(controls.some(({ pressed }) => pressed === "true")).toBe(true);
      expect(controls.some(({ pressed }) => pressed === "false")).toBe(true);
      expect(
        new Set(controls.map(({ background }) => background.join(","))).size
      ).toBeGreaterThan(1);
      for (const {
        background,
        ink,
        lines,
        height,
        width: targetWidth
      } of controls) {
        expect(background[3]).toBe(255);
        const bg = luminance(background);
        const fg = luminance(ink);
        expect(
          (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)
        ).toBeGreaterThanOrEqual(4.5);
        expect(lines).toBe(1);
        expect(height).toBeGreaterThanOrEqual(44);
        expect(targetWidth).toBeGreaterThanOrEqual(44);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
    });
  });
}

test("makes overlapping hierarchy spans separately pointer-selectable", async ({
  page
}, info) => {
  await page.setViewportSize({ width: 1536, height: 1024 });
  await page.goto("/apps/catalog/#topology");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Nested hierarchy connections" });
  const more = page.getByRole("button", { name: "More detail" });
  await more.press("Enter");
  await more.press("Enter");
  const graph = page.getByRole("region", { name: "Directed graph" });
  await expect(graph.locator("[data-graph-node]")).toHaveCount(3);
  await expect(graph.locator("[data-graph-edge]")).toHaveCount(3);
  const evidence = page.getByRole("region", { name: "Selection evidence" });
  const edges = page.getByRole("table", { name: "Directed connections" });
  await graph.scrollIntoViewIfNeeded();

  const clickEdge = async (
    source: string,
    target: string,
    member: string,
    name: string
  ) => {
    const identity = JSON.stringify([source, target, "configured"]);
    const path = graph.locator(
      `path[data-graph-edge=${JSON.stringify(identity)}]`
    );
    const point = await path.evaluate((element) => {
      if (!(element instanceof SVGPathElement)) {
        throw new TypeError("Missing actual graph path");
      }
      const matrix = element.getScreenCTM();
      if (!matrix) {
        throw new Error("Missing graph screen geometry");
      }
      const length = element.getTotalLength();
      for (let sample = 5; sample < 95; sample += 1) {
        const candidate = element
          .getPointAtLength((length * sample) / 100)
          .matrixTransform(matrix);
        if (document.elementFromPoint(candidate.x, candidate.y) === element) {
          return { x: candidate.x, y: candidate.y };
        }
      }
      throw new Error(
        "The directed path has no independently pointer-hit-testable segment."
      );
    });
    await page.mouse.click(point.x, point.y);
    await expect(path.locator("..")).toHaveAttribute("data-selected", "true");
    await expect(edges.getByRole("button", { name })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(evidence.locator("li")).toHaveText(member);
  };
  await clickEdge(
    "root",
    "group",
    "root-group",
    "Inspect: North site → Sensor group · Configured"
  );
  await clickEdge(
    "root",
    "sensor",
    "root-sensor",
    "Inspect: North site → Sensor A · Configured"
  );
  await clickEdge(
    "group",
    "sensor",
    "group-sensor",
    "Inspect: Sensor group → Sensor A · Configured"
  );
  await page.screenshot({
    path: info.outputPath("topology-graph-layered.png"),
    fullPage: true,
    animations: "disabled"
  });
});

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
    name: "North site → South site · Observed"
  });
  await observed.press("Enter");
  await expect(observed).toBeFocused();
  await expect(observed).toHaveAttribute("aria-pressed", "true");
  await expect(evidence).toContainText("sample-a");
  await expect(evidence).toContainText("sample-b");
  await expect(evidence).not.toContainText("route-a");
  await expect(callback).toContainText('"kind": "observed"');
  await edges
    .getByRole("button", { name: "North site → South site · Configured" })
    .press("Space");
  await expect(evidence).toContainText("route-a");
  await expect(evidence).not.toContainText("sample-a");
  await edges
    .getByRole("button", { name: "North site → North site · Observed" })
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
    edges.getByRole("button", { name: "Sensor A → Collector · Observed" })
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
      .getByRole("button", { name: "북쪽 현장 → 남쪽 현장 · 관측됨" })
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

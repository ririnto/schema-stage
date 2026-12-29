import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1440]) {
  for (const mode of ["light", "dark"] as const) {
    test(`both views fit at ${width}px in ${mode} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 840 });
      await page.emulateMedia({ colorScheme: mode });
      await page.goto("./");
      const theme = page.locator(".schema-stage");
      await expect(theme).toHaveAttribute("data-theme", mode);
      const grid = page.getByRole("region", { name: "Signal matrix" });
      const cells = grid.getByRole("button");
      await expect(cells).toHaveCount(28);
      const columns = await cells.evaluateAll((buttons) => {
        const firstRow = buttons[0].getBoundingClientRect().top;
        return buttons.filter(
          (button) => button.getBoundingClientRect().top === firstRow
        ).length;
      });
      expect(columns).toBe(7);
      await expect(grid.getByRole("button", { name: "E1 N/A" })).toBeDisabled();
      await expect(grid.getByRole("button", { name: "D2 96" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
      await page.getByRole("button", { name: "Records" }).click();
      await expect(
        page.getByRole("heading", { name: "Records" })
      ).toBeVisible();
      await expect(theme).toHaveAttribute("data-theme", mode);
      await expect(
        page.getByRole("button", { name: "Inspect" }).first()
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
    });
  }
}

test("exposes compact table headers without repeating them in cell names", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 840 });
  await page.goto("./");
  await page.getByRole("button", { name: "Records" }).press("Enter");
  const table = page.getByRole("table", { name: "Observations" });
  await expect(table).toMatchAriaSnapshot(`
    - table "Observations":
      - rowgroup:
        - row "Record Category Status Action":
          - columnheader "Record"
          - columnheader "Category"
          - columnheader "Status"
          - columnheader "Action"
      - rowgroup:
        - row "Ridgeline study Field Ready Inspect":
          - cell "Ridgeline study"
          - cell "Field"
          - cell "Ready"
          - cell "Inspect":
            - button "Inspect"
  `);
});

test("selects a reading, follows a chart peak and restores the original selection", async ({
  page
}) => {
  await page.goto("./");
  const grid = page.getByRole("region", { name: "Signal matrix" });
  const target = grid.getByRole("button", { name: "B1 71" });
  await target.focus();
  await page.keyboard.press("Enter");
  await expect(target).toHaveAttribute("aria-pressed", "true");
  await expect(target).toBeFocused();
  await expect(page.getByText("71", { exact: true })).toHaveCount(2);
  const peak = page
    .getByRole("region", { name: "Peak by channel" })
    .getByRole("button", { name: "82 A" });
  await peak.press("Space");
  await expect(peak).toHaveAttribute("aria-pressed", "true");
  await expect(grid.getByRole("button", { name: "A3 82" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: "Reset selection" }).click();
  await expect(grid.getByRole("button", { name: "D2 96" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
});

test("follows OS changes, preserves focus and input, and persists explicit keyboard choices", async ({
  page
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("./");
  await page.getByRole("button", { name: "Records" }).click();
  const query = page.getByLabel("Search by name");
  await query.fill("survey");
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const stage = page.locator(".schema-stage");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(stage).toHaveAttribute("data-theme", "dark");
  await expect(query).toBeFocused();
  await expect(query).toHaveValue("survey");
  await page.getByRole("radio", { name: "System" }).focus();
  await page.keyboard.press("ArrowRight");
  const light = page.getByRole("radio", { name: "Light" });
  await expect(light).toBeChecked();
  await expect(light).toBeFocused();
  await expect(stage).toHaveAttribute("data-theme", "light");
  await expect(query).toHaveValue("survey");
  expect(requests).toEqual([]);
  await page.reload();
  await expect(light).toBeChecked();
  await expect(stage).toHaveAttribute("data-theme", "light");
});

test("keeps theme changes local when the storage API is inaccessible", async ({
  page
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage unavailable", "SecurityError");
      }
    });
  });
  await page.goto("./");
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator(".schema-stage")).toHaveAttribute(
    "data-theme",
    "dark"
  );
  await page.getByRole("button", { name: "Records" }).click();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await page.getByText("Light", { exact: true }).click();
  await expect(page.locator(".schema-stage")).toHaveAttribute(
    "data-theme",
    "light"
  );
});

test("validates conditional limits, filters rows and delivers row actions through a replacement", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Records" }).click();
  await page
    .getByLabel("Category")
    .selectOption({ label: "Field observations" });
  await page.getByLabel("Search by name").fill("survey");
  const limited = page.getByLabel("Limit results");
  const count = page.getByLabel("Maximum rows");
  await expect(count).toHaveCount(0);
  await limited.check();
  await count.fill("0");
  const apply = page.getByRole("button", { name: "Apply filters" });
  await apply.click();
  await expect(page.getByRole("alert")).toBeVisible();
  const inspect = page.getByRole("button", { name: "Inspect" });
  await expect(inspect).toHaveCount(6);
  await count.fill("1");
  await apply.click();
  await expect(inspect).toHaveCount(1);
  await inspect.click();
  await expect(
    page.getByText("Coastal survey · Field · In review")
  ).toBeVisible();
  await expect(page.getByLabel("Category")).toHaveValue("Field");
  await expect(count).toHaveValue("1");
  await limited.uncheck();
  await apply.click();
  await expect(inspect).toHaveCount(2);
  await page.getByLabel("Search by name").fill("unknown");
  await apply.click();
  await expect(page.getByText("No records match these filters.")).toBeVisible();
});

for (const mode of ["throw", "reject"]) {
  test(`reports a host ${mode} as a browser error`, async ({ page }) => {
    await page.goto(`/tests/form.html?${mode}`);
    await page.evaluate(() => {
      const report = document.createElement("output");
      document.body.append(report);
      window.addEventListener("error", (event) => {
        report.textContent = event.message;
      });
      window.addEventListener("unhandledrejection", () => {
        report.textContent = "Unhandled rejection";
      });
    });
    await page.getByRole("button", { name: "Start" }).press("Enter");
    await expect(page.locator("output")).toContainText("Host failed");
  });
}

test.describe("demo language settings", () => {
  test.use({ locale: "ko-KR", viewport: { width: 390, height: 844 } });

  test("uses the browser language and remembers a choice made in Settings", async ({
    page
  }) => {
    await page.goto("./");

    await page.getByRole("button", { name: "관측 기록" }).click();
    const table = page.getByRole("table", { name: "관측 기록" });
    await table.getByRole("button", { name: "살펴보기" }).first().click();
    await expect(
      page.getByRole("heading", { name: "기록 세부 정보" })
    ).toBeVisible();
    await expect(page.getByText("능선 연구 · 현장 · 준비됨")).toBeVisible();
    await page.getByText("설정", { exact: true }).click();
    await page.getByLabel("언어").selectOption("en");
    await expect(page.getByRole("heading", { name: "Records" })).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Signal atlas" })
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByText("Settings", { exact: true }).click();
    await page.getByLabel("Language").selectOption("system");
    await expect(
      page.getByRole("heading", { name: "신호 지도" })
    ).toBeVisible();
  });
});

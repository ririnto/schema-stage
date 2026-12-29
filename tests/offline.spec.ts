import { expect, test } from "@playwright/test";

import calendarFilters from "../examples/choices.json" with { type: "json" };
import notes from "../examples/notes.json" with { type: "json" };

const preview = new URL("../dist/preview.html", import.meta.url).href;

test.use({ offline: true });

for (const width of [320, 390, 1280]) {
  test(`opens the bundled examples offline at ${width}px`, async ({
    page,
    browserName
  }) => {
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      if (request.url() !== preview) {
        requests.push(request.url());
      }
    });
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(preview);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
    const matrix = page.getByRole("button", { name: "Matrix", exact: true });
    const notesButton = page.getByRole("button", {
      name: "Notes",
      exact: true
    });
    await expect(matrix).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.locator('meta[http-equiv="Content-Security-Policy"]')
    ).toHaveAttribute("content", /default-src 'none'/u);
    await expect(
      page.getByRole("region", { name: "Signal matrix" })
    ).toBeVisible();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await page.getByRole("radio", { name: "System" }).press("ArrowRight");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await page.getByRole("button", { name: "B1 71" }).press("Enter");
    await expect(page.locator("pre")).toContainText('"cell": "B1"');
    await matrix.focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(notesButton).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(notesButton).toHaveAttribute("aria-pressed", "true");
    await expect(matrix).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByLabel("Subject")).toHaveValue("Garden");
    await expect(notesButton).toBeFocused();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(page.locator("pre")).toHaveText("No events yet.");
    await expect(
      page.getByRole("button", { name: "Return to host" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Reload document" })
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("a compact file fits beside the example controls at enlarged text sizes", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(preview);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page
    .locator('input[type="file"]')
    .setInputFiles("examples/compact.json");
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await plot.press("Home");
  await expect(plot).toHaveAccessibleName(/06:00:00 UTC.*Temperature -3 °C/u);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

test("isolates file, example, invalid document and event state", async ({
  page
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url() !== preview) {
      requests.push(request.url());
    }
  });
  await page.goto(preview);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByLabel("Subject").fill("Unsaved example");
  await page.getByLabel("I have reviewed").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("pre")).toContainText("Unsaved example");
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).press("Enter");
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: "local-document.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        ...notes,
        data: { ...notes.data, subject: "Fresh file" }
      })
    )
  });
  await expect(page.getByLabel("Subject")).toHaveValue("Fresh file");
  await expect(page.locator("pre")).toHaveText("No events yet.");
  await expect(page.getByText("local-document.json")).toHaveCount(0);
  await page.getByLabel("Subject").fill("Unsaved file");
  await page.getByLabel("I have reviewed").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("pre")).toContainText("Unsaved file");
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Garden");
  await expect(page.locator("pre")).toHaveText("No events yet.");
  await page.getByLabel("Local document").setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}")
  });
  await expect(page.getByRole("alert")).toContainText("Invalid Stage");
  await expect(page.getByLabel("Subject")).toHaveCount(0);
  await expect(page.getByText("Unsaved example")).toHaveCount(0);
  await expect(page.getByText("broken.json")).toHaveCount(0);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Garden");
  await expect(page.locator("pre")).toHaveText("No events yet.");
  expect(requests).toEqual([]);
});

test("reveals nested controls without sending an event or resetting a draft", async ({
  page
}) => {
  const document = {
    ...calendarFilters,
    layout: [
      {
        type: "group",
        id: "options",
        title: "Preferences",
        disclosure: { label: "Calendar options" },
        children: calendarFilters.layout
      },
      {
        type: "group",
        id: "notes",
        disclosure: { label: "Calendar notes", initiallyOpen: true },
        children: [{ type: "text", id: "note", value: "Dates use local time" }]
      }
    ]
  };
  await page.goto(preview);
  await page.getByLabel("Local document").setInputFiles({
    name: "calendar-options.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document))
  });
  const summary = page.getByText("Calendar options", { exact: true });
  const filings = page.getByRole("checkbox", { name: "Regulatory filings" });
  await expect(
    page.getByRole("heading", { name: "Preferences" })
  ).toBeVisible();
  await expect(page.getByText("Dates use local time")).toBeVisible();
  await expect(filings).toBeHidden();
  await summary.press("Enter");
  await filings.check();
  await summary.click();
  await expect(filings).toBeHidden();
  await summary.press("Space");
  await expect(filings).toBeChecked();
  const events = page.locator("pre");
  await expect(events).toHaveText("No events yet.");

  await page.getByRole("button", { name: "Apply" }).click();
  await expect(events).toContainText('"filings"');
  expect(JSON.parse((await events.textContent()) ?? "{}")).toEqual({
    type: "submit",
    event: "apply",
    source: "filters",
    values: { kinds: ["earnings", "filings"] }
  });
});

test("localizes timeline timestamps and instructions without changing point events", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(preview);
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  const plot = page.getByRole("button", { name: /^Pin reading/u });
  await plot.press("Home");
  await expect(plot).toHaveAccessibleName(/2026-02-12 · 06:00:00 UTC/u);

  await page.getByRole("combobox", { name: "Language" }).selectOption("ko");
  const localizedPlot = page.getByRole("button", { name: /^측정값 고정/u });
  const current = Date.parse("2026-02-12T06:00:00Z");
  const date = new Intl.DateTimeFormat("ko", {
    dateStyle: "medium",
    timeZone: "UTC"
  }).format(current);
  const clock = new Intl.DateTimeFormat("ko", {
    timeStyle: "medium",
    timeZone: "UTC"
  }).format(current);
  await expect(page.locator(".stage-time-head time")).toHaveText(
    `${date} · ${clock} UTC`
  );
  await expect(localizedPlot).toHaveAccessibleDescription(
    /← → 키로 탐색하세요/u
  );
  await localizedPlot.press("Enter");
  await expect(localizedPlot).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "고정 해제" })).toBeVisible();
  await expect(page.locator("pre")).toContainText('"point": "t0600"');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

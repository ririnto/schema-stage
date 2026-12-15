import { expect, test } from "@playwright/test";

import schedule from "../examples/schedule.json" with { type: "json" };

test.use({
  timezoneId: "America/New_York",
  viewport: { width: 320, height: 820 },
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`edits local time explicitly at both clock transitions in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/tests/form.html");
    const start = page
      .getByLabel("Start (local time)", { exact: false })
      .first();
    const save = page.getByRole("button", { name: "Save" });
    const events = page.locator("output");
    await expect(start).toHaveValue("2026-01-14T08:00:00.123");
    await expect(page.getByLabel("Reference (UTC)")).toHaveValue(
      "2026-01-14T13:00:00.123"
    );
    await expect(page.getByText("America/New_York")).toBeVisible();
    await expect(page.getByLabel("Room")).toBeDisabled();
    await start.fill("2026-03-08T02:30");
    await expect(page.getByText(/does not exist/u)).toBeVisible();
    await save.click();
    await expect(events).toHaveText("[]");
    await start.fill("2026-11-01T01:30");
    await expect(page.getByText(/occurs twice/u)).toBeVisible();
    const choice = page.getByRole("combobox");
    await expect(choice).toHaveValue("");
    await save.click();
    await expect(events).toHaveText("[]");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);

    await choice.focus();
    await choice.pressSequentially("UTC-05");
    await expect(choice.locator("option:checked")).toHaveText("UTC-05:00");
    await save.press("Enter");
    await expect(events).toContainText("2026-11-01T06:30:00.000Z");
    await expect(save).toBeEnabled();
    await choice.selectOption({ label: "UTC-04:00" });
    await save.click();
    await expect(events).toContainText("2026-11-01T05:30:00.000Z");
  });
}

test("keeps exact instants, resets by keyboard and blocks busy or disabled submissions", async ({
  page,
}) => {
  await page.goto("/tests/form.html");
  const requests: import("@playwright/test").Route[] = [];
  await page.route(
    "**/schedule.json?refresh",
    (route) => {
      requests.push(route);
    },
    { times: 1 }
  );
  const note = page.getByLabel("Note");
  const start = page.locator('input[type="datetime-local"]').first();
  const reset = page.getByRole("button", { name: "Restore" });
  const save = page.getByRole("button", { name: "Save" });
  const events = page.locator("output");
  await note.fill("Later");
  await start.fill("2026-07-15T12:30");
  await reset.press("Space");
  await expect(note).toHaveValue("Morning");
  await expect(events).toHaveText("[]");
  await page.getByText("Toggle submission").click();
  await expect(save).toBeDisabled();
  await note.fill("Edited");
  await note.press("Enter");
  await expect(events).toHaveText("[]");
  await page.getByText("Toggle submission").click();
  await page.getByText("Toggle form").click();
  await expect(save).toBeDisabled();
  await expect(reset).toBeDisabled();
  await expect(note).toBeDisabled();
  await page.getByText("Toggle form").click();
  await note.press("Enter");
  await expect(note).toBeDisabled();
  await expect(save).toBeDisabled();
  await expect(reset).toBeDisabled();
  await page.getByRole("form").evaluate((form) => {
    if (form instanceof HTMLFormElement) {
      form.requestSubmit();
      form.reset();
    }
  });
  await expect(events).toHaveText(
    JSON.stringify([
      {
        type: "submit",
        event: "save",
        source: "meeting",
        values: { ...schedule.data, note: "Edited" },
      },
    ])
  );
  await expect.poll(() => requests.length).toBe(1);
  await requests[0].fulfill({ json: {} });
  await expect(save).toBeEnabled();
  await start.fill("2026-07-15T12:30");
  await save.click();
  await expect(events).toContainText("2026-07-15T16:30:00.000Z");
});

test("reviews replacement data and keeps the exact occurrence after reset", async ({
  page,
}) => {
  await page.goto("/tests/form.html");
  const start = page.getByLabel("Start (local time)").first();
  await start.fill("2026-07-15T12:30");
  await page.getByText("Refresh schedule").click();
  const save = page.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await expect(start).toHaveValue("2026-07-15T12:30");
  await page.getByText("Restore").click();
  await expect(start).toHaveValue("2026-11-01T01:30:00.987");
  await expect(page.getByRole("combobox").locator("option:checked")).toHaveText(
    "UTC-05:00"
  );
  await expect(save).toBeDisabled();
  await page.getByText("Accept changes").press("Enter");
  await save.click();
  await expect(page.locator("output")).toContainText(
    "2026-11-01T01:30:00.987654321-05:00"
  );
});

test("unlocks the form after a failed submission", async ({ page }) => {
  await page.route("**/schedule.json?refresh", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/tests/form.html");
  const save = page.getByRole("button", { name: "Save" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Submission failed");
  await expect(page.getByLabel("Note")).toBeEnabled();
  await save.click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

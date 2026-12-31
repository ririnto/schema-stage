import type { Locator, Page, Route } from "@playwright/test";
import { expect, test } from "@playwright/test";

import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };

const clickDisabled = async (page: Page, button: Locator) => {
  await expect(button).toBeDisabled();
  await button.hover();
  await page.mouse.down();
  await page.mouse.up();
};

test.use({
  timezoneId: "America/New_York",
  viewport: { width: 320, height: 820 }
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`edits local time explicitly at both clock transitions in ${colorScheme} mode`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/tests/form.html");
    const start = page
      .getByLabel("Start (local time)", { exact: false })
      .first();
    const save = page.getByRole("button", { name: "Save" });
    const events = page.locator("output");
    await expect(start).toHaveValue("2026-01-14T08:00:00.123456789");
    await expect(page.getByLabel("Reference (UTC)")).toHaveValue(
      "2026-01-14T13:00:00.123456789"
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

test("edits and submits precise UTC and local fractions without rounding", async ({
  page
}, info) => {
  await page.goto("/tests/form.html");
  const start = page.getByLabel("Start (local time)").first();
  const reference = page.getByLabel("Reference (UTC)");
  const save = page.getByRole("button", { name: "Save" });
  const events = page.locator("output");
  await expect(start).toHaveValue("2026-01-14T08:00:00.123456789");
  await expect(reference).toHaveValue("2026-01-14T13:00:00.123456789");
  await reference.fill("2026-02-29T12:00:00.123456789");
  await save.click();
  await expect(events).toHaveText("[]");
  await reference.fill("2026-12-31T23:59:59.000000001");
  await start.fill("2026-03-08T02:30:00.123456789");
  await expect(page.getByText(/does not exist/u)).toBeVisible();
  await save.click();
  await expect(events).toHaveText("[]");
  await start.fill("2026-11-01T01:30:00.987654321");
  await expect(page.getByText(/occurs twice/u)).toBeVisible();
  const choice = page.getByRole("combobox");
  await expect(choice).toHaveValue("");
  await save.click();
  await expect(events).toHaveText("[]");
  await choice.selectOption({ label: "UTC-05:00" });
  await save.click();
  await expect(events).toContainText("2026-11-01T06:30:00.987654321Z");
  await expect(events).toContainText("2026-12-31T23:59:59.000000001Z");
  await expect(start).toHaveValue("2026-11-01T01:30:00.987654321");
  await page
    .getByRole("form")
    .screenshot({ path: info.outputPath("exact-date-time.png") });
  await reference.fill("2026-12-31T23:59:59.123");
  const utcField = reference.locator("..");
  await utcField.getByRole("button", { name: "Use calendar input" }).click();
  await expect(reference).toHaveAttribute("type", "datetime-local");
  await reference.fill("2026-12-31T23:59");
  await utcField.getByRole("button", { name: "Use precise input" }).click();
  await reference.fill("");
  await reference.pressSequentially("2026-12-31T23:59:59.123456789");
  await save.click();
  await expect(events).toContainText("2026-12-31T23:59:59.123456789Z");
});

test("keeps exact instants, resets by keyboard and blocks busy or disabled submissions", async ({
  page
}) => {
  await page.goto("/tests/form.html");
  const requests: Route[] = [];
  await page.route(
    "**/schedule.json?refresh",
    (route) => {
      requests.push(route);
    },
    { times: 1 }
  );
  const note = page.getByLabel("Note");
  const start = page.getByLabel("Start (local time)").first();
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
  await expect(save).toHaveJSProperty("disabled", true);
  await note.fill("Edited");
  await note.press("Enter");
  await expect(events).toHaveText("[]");
  await page.getByText("Toggle submission").click();
  await page.getByText("Toggle form").click();
  await expect(save).toBeDisabled();
  await expect(save).toHaveJSProperty("disabled", true);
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
        values: { ...schedule.data, note: "Edited" }
      }
    ])
  );
  await expect.poll(() => requests.length).toBe(1);
  await requests[0].fulfill({ json: {} });
  await expect(save).toBeEnabled();
  await start.fill("2026-07-15T12:30");
  await save.click();
  await expect(events).toContainText("2026-07-15T16:30:00.000Z");
});

test("updates an untouched focused precise input when the host replaces its time", async ({
  page
}) => {
  await page.goto("/tests/form.html");
  const start = page.getByLabel("Start (local time)").first();
  await start.focus();
  await page
    .getByRole("button", { name: "Refresh schedule" })
    .evaluate((button) => {
      if (button instanceof HTMLButtonElement) {
        button.click();
      }
    });
  await expect(start).toHaveValue("2026-11-01T01:30:00.987654321");
});

test("reviews replacement data and keeps the exact occurrence after reset", async ({
  page
}) => {
  await page.goto("/tests/form.html");
  const start = page.getByLabel("Start (local time)").first();
  await start.fill("2026-07-15T12:30");
  await page.getByText("Refresh schedule").click();
  const save = page.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await expect(start).toHaveValue("2026-07-15T12:30");
  await page.getByText("Restore").click();
  await expect(start).toHaveValue("2026-11-01T01:30:00.987654321");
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
  await page.route(
    "**/schedule.json?refresh",
    async (route) => {
      await route.abort();
    },
    {
      times: 1
    }
  );
  await page.goto("/tests/form.html");
  const save = page.getByRole("button", { name: "Save" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Submission failed");
  await expect(page.getByLabel("Note")).toBeEnabled();
  await save.click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`edits notes and confirms by keyboard in ${colorScheme} mode`, async ({
    page
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/tests/form.html?notes");
    const text = page.getByRole("textbox", { name: "Notes" });
    const confirm = page.getByRole("checkbox", {
      name: "I have reviewed these notes"
    });
    const events = page.locator("output");
    const save = page.getByRole("button", { name: "Save" });
    await expect(text).toHaveValue(notes.data.notes);
    await expect(confirm).not.toBeChecked();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await save.click();
    await expect(events).toHaveText("[]");
    await expect(confirm).toHaveAttribute("aria-invalid", "true");
    await expect(confirm).toBeFocused();
    await expect(page.getByRole("alert")).toContainText(/check|confirm/iu);
    await confirm.press("Space");
    await text.fill("🌱");
    await text.press("Enter");
    await expect(text).toBeFocused();
    await expect(events).toHaveText("[]");
    await expect(text).toHaveAttribute("aria-invalid", "true");
    await page.keyboard.type("A");
    await expect(text).toHaveValue("🌱\nA");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await confirm.press("Space");
    await save.click();
    await expect(events).toHaveText("[]");
    await expect(page.getByRole("alert")).toContainText(/check|confirm/iu);
    await confirm.press("Space");
    const limit = "🌱".repeat(120);
    await text.fill(`${limit}!`);
    await expect(text).toHaveValue(`${limit}!`);
    await save.click();
    await expect(events).toHaveText("[]");
    await expect(page.getByRole("alert")).toContainText("120");
    await expect(text).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
    await text.press("Backspace");
    await expect(text).toHaveValue(limit);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await text.fill("First");
    await text.press("Enter");
    await page.keyboard.type("Second");
    await page.getByLabel("Subject").press("Enter");
    await expect(events).toHaveText(
      JSON.stringify([
        {
          type: "submit",
          event: "save",
          source: "entry",
          values: {
            subject: "Garden",
            notes: "First\nSecond",
            pinned: false,
            reviewed: true
          }
        }
      ])
    );
    await page.getByRole("button", { name: "Restore" }).press("Space");
    await expect(text).toHaveValue(notes.data.notes);
    await expect(confirm).not.toBeChecked();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("keeps line breaks visible and editable after an editor change", async ({
  page
}) => {
  await page.goto("/tests/form.html?notes");
  const text = page.getByRole("textbox", { name: "Notes" });
  await text.fill("Blue\nGreen");
  await page.getByText("Use default editors").click();
  await expect(text).toHaveValue("Blue\nGreen");
  await text.press("ControlOrMeta+End");
  await page.keyboard.type(" leaves");
  await expect(text).toHaveValue("Blue\nGreen leaves");
  await text.fill("Edited");
  await expect(text).toBeFocused();
  await page.keyboard.type(" again");
  await expect(text).toHaveValue("Edited again");
});

test("requires a fresh check when an optional confirmation becomes required", async ({
  page
}) => {
  await page.goto("/tests/form.html?notes");
  const toggle = page.getByText("Toggle confirmation requirement");
  const accept = page.getByText("Accept changes");
  const confirm = page.getByRole("checkbox", {
    name: "I have reviewed these notes"
  });
  const save = page.getByRole("button", { name: "Save" });
  await toggle.click();
  await accept.click();
  await confirm.check();
  await confirm.uncheck();
  await save.click();
  const events = page.locator("output");
  await expect(events).toHaveText(
    JSON.stringify([
      {
        type: "submit",
        event: "save",
        source: "entry",
        values: { ...notes.data, pinned: false }
      }
    ])
  );
  await confirm.check();
  await toggle.click();
  await expect(confirm).not.toBeChecked();
  await accept.click();
  await save.click();
  await expect(page.getByRole("alert")).toContainText(/check|confirm/iu);
  await expect(events).not.toContainText("reviewed");
});

for (const { outcome, colorScheme, height, width, settle } of [
  {
    outcome: "success",
    colorScheme: "light",
    width: 320,
    height: 820,
    settle: async (route: Route) => {
      await route.fulfill({ json: {} });
    }
  },
  {
    outcome: "failure",
    colorScheme: "dark",
    width: 1280,
    height: 800,
    settle: async (route: Route, page: Page) => {
      await route.abort();
      await expect(page.getByRole("alert")).toContainText("Submission failed");
    }
  }
] as const) {
  test(`keeps keyboard focus during a pending submission through ${outcome}`, async ({
    page,
    browserName
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height });
    const requests: Route[] = [];
    await page.route("**/schedule.json?refresh", (route) => {
      requests.push(route);
    });
    await page.goto("/tests/form.html");
    const save = page.getByRole("button", { name: "Save" });
    const note = page.getByLabel("Note");
    await note.focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(save).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => requests.length).toBe(1);
    await expect(note).toBeDisabled();
    await expect(save).toBeDisabled();
    await expect(page.locator("button:focus-visible")).toHaveText("Save");
    await expect(save).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await page.evaluate(() => {
      document.forms[0].requestSubmit();
    });
    await expect(page.locator("button:focus-visible")).toHaveText("Save");
    await settle(requests[0], page);
    await expect(save).toBeEnabled();
    await expect(page.locator("button:focus-visible")).toHaveText("Save");
    expect(
      JSON.parse((await page.locator("output").textContent()) ?? "")
    ).toHaveLength(1);
    await page.keyboard.press("Space");
    await expect.poll(() => requests.length).toBe(2);
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    const other = page.getByText("Toggle form");
    await expect(other).toBeFocused();
    await requests[1].fulfill({ json: {} });
    await expect(save).toBeEnabled();
    await expect(other).toBeFocused();
  });
}

test("preserves focus through a submission-only hold and respects reset", async ({
  page,
  browserName
}) => {
  await page.goto("/tests/form.html");
  const toggle = page.getByText("Toggle submission");
  const save = page.getByRole("button", { name: "Save" });
  const note = page.getByLabel("Note");
  const reset = page.getByRole("button", { name: "Restore" });
  await note.fill("Later");
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(save).toBeFocused();
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeDisabled();
  await expect(note).toBeEnabled();
  await expect(page.locator("button:focus-visible")).toHaveText("Save");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeEnabled();
  await expect(page.locator("button:focus-visible")).toHaveText("Save");
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeDisabled();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(reset).toBeFocused();
  await expect(save).toHaveJSProperty("disabled", true);
  await page.keyboard.press("Space");
  await expect(note).toHaveValue("Morning");
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeEnabled();
  await expect(reset).toBeFocused();
  await expect(page.locator("output")).toHaveText("[]");
});

test("keeps a pointer submission locked across overlapping holds", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route("**/schedule.json?refresh", (route) => {
    requests.push(route);
  });
  await page.goto("/tests/form.html");
  const save = page.getByRole("button", { name: "Save" });
  const toggle = page.getByText("Toggle submission");
  await save.click();
  await expect.poll(() => requests.length).toBe(1);
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await clickDisabled(page, save);
  await requests[0].fulfill({ json: {} });
  await expect(page.getByLabel("Note")).toBeEnabled();
  await expect(save).toBeDisabled();
  await clickDisabled(page, save);
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await page.getByLabel("Note").focus();
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeEnabled();
  await expect(page.getByLabel("Note")).toBeFocused();
  expect(
    JSON.parse((await page.locator("output").textContent()) ?? "")
  ).toHaveLength(1);
});

test("requires native disabling when a changed definition interrupts a hold", async ({
  page,
  browserName
}) => {
  await page.goto("/tests/form.html");
  const save = page.getByRole("button", { name: "Save" });
  const toggle = page.getByText("Toggle submission");
  await page.getByLabel("Note").focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(save).toBeFocused();
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(save).toBeDisabled();
  await page
    .getByText("Refresh schedule")
    .evaluate((button: HTMLButtonElement) => {
      button.click();
    });
  await expect(save).toHaveJSProperty("disabled", true);
  await expect(save).not.toBeFocused();
  const review = page.getByText("Accept changes");
  await review.focus();
  await toggle.evaluate((button: HTMLButtonElement) => {
    button.click();
  });
  await expect(review).toBeFocused();
  await expect(save).toBeDisabled();
  await review.press("Enter");
  await expect(save).toBeEnabled();
  await expect(save).not.toBeFocused();
  await expect(page.locator("output")).toHaveText("[]");
});

test("controlled parent observes edits and replaces or clears one value", async ({
  page
}) => {
  await page.goto("/tests/form.html?controlled");
  const editor = page.getByRole("textbox", { name: "Notes" });
  const category = page.getByRole("combobox", { name: "Category" });
  const observed = page.getByTestId("observed");
  const events = page.getByTestId("events");
  await editor.fill("Draft notes");
  await expect(observed).toHaveText('["Draft notes"]');
  await expect(events).toHaveText("[]");
  await page
    .getByText("Replace category")
    .evaluate((button: HTMLButtonElement) => {
      button.click();
    });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("Draft notes");
  await expect(category).toHaveValue("request");
  await page
    .getByText("Clear category")
    .evaluate((button: HTMLButtonElement) => {
      button.click();
    });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("Draft notes");
  await expect(category).toHaveValue("");
  await expect(page.getByTestId("edited")).toHaveText("category,notes");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(events).toHaveText("[]");
  await expect(observed).toHaveText('["Draft notes"]');
  await category.selectOption("request");
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(editor).toHaveValue("Initial");
  await expect(category).toHaveValue("question");
  await expect(events).toHaveText("[]");
  await expect(page.getByTestId("edited")).toBeEmpty();
  await page.getByText("Toggle ignoring edits").click();
  await editor.fill("Ignored");
  await expect(observed).toContainText("Ignored");
  await expect(editor).toHaveValue("Initial");
});

test("controlled drafts review changed definitions and do not route stale submissions", async ({
  page
}) => {
  await page.goto("/tests/form.html?controlled");
  const editor = page.getByRole("textbox", { name: "Notes" });
  const category = page.getByRole("combobox", { name: "Category" });
  const send = page.getByRole("button", { name: "Send" });
  const events = page.getByTestId("events");
  await editor.fill("Keep this");
  await category.selectOption("request");
  await page.getByText("Change choices and route").click();
  await expect(editor).toHaveValue("Keep this");
  await expect(send).toBeDisabled();
  await expect(events).toHaveText("[]");
  await editor.focus();
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await expect(editor).toBeFocused();
  await page.getByText("Accept changes").click();
  await send.click();
  await expect(category).toBeFocused();
  await expect(events).toHaveText("[]");
  await category.selectOption("other");
  await send.click();
  await expect(events).toHaveText(
    JSON.stringify([
      {
        type: "submit",
        event: "send",
        source: "ticket-form",
        values: { category: "other", notes: "Keep this" }
      }
    ])
  );
  await page.getByText("Change document").click();
  await expect(editor).toHaveValue("Initial");
  await expect(category).toHaveValue("question");
  await page.getByText("Change document").click();
  await expect(editor).toHaveValue("Initial");
  await expect(category).toHaveValue("question");
});

test("controlled forms block edits and duplicate submissions while disabled or pending", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route("**/notes.json?controlled", (route) => {
    requests.push(route);
  });
  await page.goto("/tests/form.html?controlled");
  const editor = page.getByRole("textbox", { name: "Notes" });
  const send = page.getByRole("button", { name: "Send" });
  const events = page.getByTestId("events");
  await page.getByText("Toggle controlled form").click();
  await expect(editor).toBeDisabled();
  await expect(send).toBeDisabled();
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await expect(events).toHaveText("[]");
  await page.getByText("Toggle controlled form").click();
  await editor.fill("Pending");
  await send.click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(editor).toBeDisabled();
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await clickDisabled(page, send);
  expect(JSON.parse((await events.textContent()) ?? "")).toHaveLength(1);
  await requests[0].fulfill({ json: {} });
  await expect(editor).toBeEnabled();
});

test.describe("invalid submissions", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("reveals the first enabled invalid field only on submit", async ({
    page
  }) => {
    await page.goto("/tests/form.html?blank");
    await page.addStyleTag({ content: "textarea { margin-bottom: 100vh }" });
    const text = page.getByRole("textbox", { name: "Notes" });
    const save = page.getByRole("button", { name: "Save" });
    const confirm = page.getByRole("checkbox", { name: /reviewed/u });
    await expect(page.getByLabel("Subject")).toBeDisabled();
    await expect(text).not.toBeFocused();
    await expect(text).not.toHaveAttribute("aria-errormessage");
    await save.scrollIntoViewIfNeeded();
    await expect(text).not.toBeInViewport();
    await save.tap();
    await expect(text).toHaveAttribute("aria-invalid", "true");
    await expect(text).toHaveAccessibleErrorMessage("This field is required.");
    await expect(text).toBeFocused();
    await expect(text).toBeInViewport({ ratio: 1 });
    const hidden = await page.addStyleTag({
      content: "textarea { visibility: hidden }"
    });
    await save.click();
    await expect(confirm).toBeFocused();
    await hidden.evaluate((style) => {
      style.textContent = "";
    });
    await text.fill("New notes");
    await expect(text).not.toHaveAttribute("aria-errormessage");
    await expect(text).toBeFocused();
    await save.press("Enter");
    await expect(confirm).toBeFocused();
    await expect(confirm).toBeInViewport();
    await expect(page.locator("output")).toHaveText("0");
  });

  test("keeps failed edits and clears validation after a successful retry", async ({
    page
  }) => {
    await page.route(
      "**/notes.json?save",
      async (route) => {
        await route.abort();
      },
      {
        times: 1
      }
    );
    await page.goto("/tests/form.html?blank");
    const text = page.getByRole("textbox", { name: "Notes" });
    const save = page.getByRole("button", { name: "Save" });
    const confirm = page.getByRole("checkbox", { name: /reviewed/u });
    await text.fill("New notes");
    await confirm.check();
    await save.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Submission failed");
    await expect(text).toHaveValue("New notes");
    await expect(confirm).toBeChecked();
    await expect(save).toBeFocused();
    await save.press("Enter");
    await expect(text).toHaveValue("");
    await expect(confirm).not.toBeChecked();
    await expect(save).toBeEnabled();
    await expect(save).toBeFocused();
    await expect(text).toHaveAttribute("aria-invalid", "false");
    await expect(confirm).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.locator("output")).toHaveText("2");
  });
});

test("localizes renderer messages and host labels while preserving form values", async ({
  page
}) => {
  await page.goto("/tests/form.html?localized");
  const save = page.getByRole("button", { name: "Save" });
  const language = page.getByRole("combobox", { name: "Language" });
  const reviewed = page.getByRole("checkbox", {
    name: "I have reviewed these notes"
  });
  await page.getByRole("textbox", { name: /^Notes/u }).fill("x");
  await save.press("Enter");
  await expect(page.getByRole("textbox", { name: /^Notes/u })).toBeFocused();
  await expect(
    page.getByRole("alert").filter({ hasText: "Enter at least 3 characters." })
  ).toBeVisible();

  await language.selectOption("ko-KR");
  const localizedNotes = page.getByLabel("관찰 기록");
  await expect(localizedNotes).toHaveValue("x");
  await expect(page.locator(".schema-stage")).toHaveAttribute("lang", "ko-KR");
  await expect(
    page.getByRole("alert").filter({ hasText: "3자 이상 입력하세요." })
  ).toBeVisible();
  await expect(reviewed).toHaveAccessibleErrorMessage("검토한 뒤 체크하세요.");
  await localizedNotes.fill("새로운 관찰");
  await reviewed.check();
  await save.press("Enter");
  await expect(page.locator("output")).toHaveText(
    JSON.stringify([
      {
        type: "submit",
        event: "save",
        source: "entry",
        values: {
          subject: "Garden",
          notes: "새로운 관찰",
          pinned: false,
          reviewed: true
        }
      }
    ])
  );

  await language.selectOption("invalid_locale");
  await expect(page.locator(".schema-stage")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("textbox", { name: /^Notes/u })).toHaveValue(
    "새로운 관찰"
  );
  await reviewed.uncheck();
  await save.press("Enter");
  await expect(reviewed).toBeFocused();
  await expect(reviewed).toHaveAccessibleErrorMessage(
    "Check this box to confirm."
  );
});

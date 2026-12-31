import type { Page, Route } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { renderStageMarkup } from "@schema-stage/web/server";

import calendarFilters from "../examples/choices.json" with { type: "json" };
import notes from "../examples/notes.json" with { type: "json" };
import steps from "../examples/steps.json" with { type: "json" };

const root = "http://127.0.0.1:4174/";
const form = `${root}notes/`;

test("submits a checkbox group as an array and restores its initial selection", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: calendarFilters });
  });
  const events: unknown[] = [];
  await page.route(`${root}events`, async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto(root);
  const group = page.getByRole("group", { name: /Event types/u });
  const earnings = group.getByRole("checkbox", { name: "Earnings releases" });
  const filings = group.getByRole("checkbox", { name: "Regulatory filings" });
  const apply = page.getByRole("button", { name: "Apply" });
  await expect(group).toHaveAccessibleDescription("Choose the events to show.");
  await expect(earnings).toBeChecked();
  await earnings.press("Space");
  await apply.click();
  await expect(earnings).toBeFocused();
  await expect(page.getByText("Choose at least 1 option.")).toBeVisible();
  expect(events).toHaveLength(0);
  await earnings.press("Space");
  await filings.check();
  await apply.click();
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  expect(events).toEqual([
    {
      type: "submit",
      event: "apply",
      source: "filters",
      values: { kinds: ["earnings", "filings"] }
    }
  ]);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(earnings).toBeChecked();
  await expect(filings).not.toBeChecked();
  expect(events).toHaveLength(1);
});

const openViewer = async (page: Page, mount: "document" | "shadow root") => {
  await page.goto(root);
  if (mount === "shadow root") {
    await page.locator("#root").evaluate((viewer) => {
      const host = document.createElement("div");
      viewer.before(host);
      host.attachShadow({ mode: "open" }).append(viewer);
    });
  }
};

for (const [mount, choice, before, after, previousTab, nextTab] of [
  ["document", "removed choice", "meetings", "earnings", "accept", "filings"],
  ["document", "remaining choice", "filings", "filings", "earnings", "restore"],
  ["document", "reset button", "restore", "restore", "filings", "refresh"],
  ["shadow root", "removed choice", "meetings", "earnings", "accept", "filings"]
] as const) {
  test(`handles focus on the ${choice} in the ${mount} when the host removes a checkbox`, async ({
    browserName,
    page
  }) => {
    const previous = {
      ...calendarFilters,
      events: [...calendarFilters.events, "refresh"],
      layout: [
        ...calendarFilters.layout,
        {
          type: "button",
          id: "refresh",
          label: "Refresh filters",
          event: "refresh"
        }
      ]
    };
    const { kinds } = previous.schema.properties;
    const requests: Route[] = [];
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: previous });
    });
    await page.route(`${root}events`, (route) => {
      requests.push(route);
    });
    await openViewer(page, mount);
    const controls = {
      accept: page.getByRole("button", { name: "Accept changes" }),
      earnings: page.getByRole("checkbox", { name: "Earnings releases" }),
      filings: page.getByRole("checkbox", { name: "Regulatory filings" }),
      meetings: page.getByRole("checkbox", { name: "Shareholder meetings" }),
      refresh: page.getByRole("button", { name: "Refresh filters" }),
      restore: page.getByRole("button", { name: "Restore" })
    };
    await controls.refresh.press("Enter");
    await expect.poll(() => requests.length).toBe(1);
    await controls[before].focus();
    await expect(controls[before]).toBeFocused();
    await requests[0].fulfill({
      json: {
        ...previous,
        schema: {
          ...previous.schema,
          properties: {
            kinds: { ...kinds, items: { oneOf: kinds.items.oneOf.slice(0, 2) } }
          }
        }
      }
    });

    await expect(controls.meetings).toHaveCount(0);
    await expect(controls.accept).toBeVisible();
    await expect(controls[after]).toBeFocused();
    const tab = { chromium: "Tab", firefox: "Tab", webkit: "Alt+Tab" }[
      browserName
    ];
    await page.keyboard.press(`Shift+${tab}`);
    await expect(controls[previousTab]).toBeFocused();
    await page.keyboard.press(tab);
    await expect(controls[after]).toBeFocused();
    await page.keyboard.press(tab);
    await expect(controls[nextTab]).toBeFocused();
  });
}

test("renders table times and sends row events from keyboard and pointer actions", async ({
  page
}) => {
  const submission = "12345678-1234-4abc-8abc-1234567890ab";
  const row = `submission-${submission}`;
  const dateTime = "2026-11-17T19:34:08.120400+09:00";
  const received = "2026. 11. 17. 오후 7:34";
  const events: unknown[] = [];
  await page.setViewportSize({ width: 320, height: 780 });
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        ...steps,
        events: ["open", "audit", "retry"],
        layout: [
          {
            type: "table",
            id: "submissions",
            title: "Submissions",
            columns: [
              { id: "submission", label: "Submission ID" },
              { id: "status", label: "Status" },
              { id: "received", label: "Received at" },
              { id: "reported", label: "Reported at" },
              { id: "audit", label: "Audit" },
              { id: "retry", label: "Retry" }
            ],
            rows: [
              {
                id: row,
                cells: [
                  { value: submission, event: "open" },
                  { value: "Pending" },
                  { value: received, dateTime, lang: "ko", tone: "accent" },
                  { value: "Nov 17, 10:34 AM", dateTime },
                  { value: "Audit", event: "audit", disabled: true },
                  { value: "Retry", event: "retry" }
                ]
              }
            ]
          }
        ]
      }
    });
  });
  await page.route(`${root}events`, async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto(root);
  const table = page.getByRole("table", { name: "Submissions" });
  const open = table.getByRole("button", { name: submission, exact: true });
  const retry = table.getByRole("button", { name: "Retry", exact: true });
  const audit = table.getByRole("button", { name: "Audit", exact: true });
  await expect(table.getByRole("cell", { name: "Pending" })).toHaveText(
    "Pending"
  );
  const time = table.locator("time").filter({ hasText: received });
  await expect(time).toHaveText(received);
  await expect(time).toHaveAttribute("datetime", dateTime);
  await expect(time).toHaveAttribute("lang", "ko");
  expect(
    await table
      .locator("time")
      .filter({ hasText: "Nov 17, 10:34 AM" })
      .getAttribute("lang")
  ).toBeNull();
  await expect(table.getByRole("button")).toHaveCount(3);
  await expect(open).toBeInViewport({ ratio: 1 });
  await expect(audit).toBeDisabled();
  await audit.hover();
  await page.mouse.down();
  await page.mouse.up();
  await open.press("Enter");
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  const retryRequest = page.waitForRequest(`${root}events`);
  await retry.click();
  await retryRequest;
  await expect
    .poll(() => events)
    .toEqual([
      { type: "row", event: "open", source: "submissions", row },
      { type: "row", event: "retry", source: "submissions", row }
    ]);
});

const localizedTimeGrid = {
  ...steps,
  events: [],
  layout: [
    {
      type: "table",
      id: "readings",
      title: "Readings",
      dataGrid: true,
      columns: [{ id: "time", label: "Time" }],
      rows: [
        {
          id: "korean",
          cells: [
            {
              value: "2026. 11. 17. 오후 7:34",
              dateTime: "2026-11-17T19:34:08+09:00",
              lang: "ko"
            }
          ]
        },
        {
          id: "english",
          cells: [
            {
              value: "Nov 17, 10:34 AM",
              dateTime: "2026-11-17T19:34:08+09:00"
            }
          ]
        }
      ]
    }
  ]
};

test("keeps the localized timestamp language in the client data grid", async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: localizedTimeGrid });
  });
  await page.goto(root);
  const table = page.getByRole("table", { name: "Readings" });
  const localizedTime = table
    .locator("time")
    .filter({ hasText: "2026. 11. 17. 오후 7:34" });
  await expect(localizedTime).toHaveAttribute("lang", "ko");
  await expect(localizedTime).toHaveAttribute(
    "datetime",
    "2026-11-17T19:34:08+09:00"
  );
  const englishTime = table
    .locator("time")
    .filter({ hasText: "Nov 17, 10:34 AM" });
  await expect(englishTime).toBeVisible();
  expect(await englishTime.getAttribute("lang")).toBeNull();
  expect(await table.getAttribute("lang")).toBeNull();
});

test("keeps the localized timestamp language in the server data grid", async ({
  page
}) => {
  await page.setContent(
    `<html lang="en"><body>${renderStageMarkup({ document: localizedTimeGrid }, "readings")}</body></html>`
  );
  const table = page.getByRole("table", { name: "Readings" });
  const localizedTime = table
    .locator("time")
    .filter({ hasText: "2026. 11. 17. 오후 7:34" });
  await expect(localizedTime).toHaveAttribute("lang", "ko");
  await expect(localizedTime).toHaveAttribute(
    "datetime",
    "2026-11-17T19:34:08+09:00"
  );
  const englishTime = table
    .locator("time")
    .filter({ hasText: "Nov 17, 10:34 AM" });
  await expect(englishTime).toBeVisible();
  expect(await englishTime.getAttribute("lang")).toBeNull();
  expect(await table.getAttribute("lang")).toBeNull();
});

test("submits a required text field only when it matches its pattern", async ({
  page
}) => {
  const events: unknown[] = [];
  await page.route(`${form}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        ...notes,
        data: {},
        schema: {
          ...notes.schema,
          properties: {
            reference: {
              type: "string",
              title: "Reference code",
              description:
                "Use two uppercase letters, a hyphen, and four digits.",
              pattern: "^[A-Z]{2}-[0-9]{4}$"
            }
          },
          required: ["reference"]
        },
        layout: [
          {
            ...notes.layout[0],
            fields: [{ ref: "#/properties/reference" }]
          }
        ]
      }
    });
  });
  await page.route(`${form}events`, async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto(form);
  const input = page.getByRole("textbox", { name: "Reference code" });
  const submit = page.getByRole("button", { name: "Save" });
  await input.fill("xAB-1234");
  await submit.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  expect(events).toEqual([]);

  await input.fill("AB-1234");
  await input.press("Enter");
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "false");
  expect(events).toEqual([
    {
      type: "submit",
      source: "entry",
      event: "save",
      values: { reference: "AB-1234" }
    }
  ]);
});

const statusDocument = (mode: string, label: string) => ({
  ...steps,
  layout: [
    { type: "link", id: "guide", destination: "help", label: "Guide" },
    { type: "status", id: "note", label: "Details" },
    {
      type: "status",
      id: "progress",
      label,
      live: { mode, name: "Progress" }
    },
    { type: "button", id: "next", label: "Next", event: "inspect" }
  ]
});

for (const [mode, role] of [
  ["polite", "status"],
  ["assertive", "alert"]
] as const) {
  test(`shows unbound links as text and updates one ${mode} region in place`, async ({
    page
  }) => {
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: statusDocument(mode, "Ready") });
    });
    await page.route(`${root}events`, async (route) => {
      await route.fulfill({ json: statusDocument(mode, "Complete") });
    });
    await page.goto(root);
    const view = page.locator(".schema-stage");
    await expect(view.getByText("Guide")).toBeVisible();
    await expect(view.getByRole("link")).toHaveCount(0);
    await expect(view.getByText("Details")).toBeVisible();
    await expect(view.locator('[role="status"], [role="alert"]')).toHaveCount(
      1
    );
    const status = view.getByRole(role);
    await expect(status).toHaveText("Ready");
    await expect(status).toHaveAccessibleName("Progress");
    const original = await status.elementHandle();
    await view.getByRole("button", { name: "Next" }).click();
    await expect(status).toHaveText("Complete");
    await expect(status).toHaveAccessibleName("Progress");
    await expect
      .poll(async () => await original.textContent())
      .toBe("Complete");
    await expect(view.locator("[aria-live]")).toHaveCount(0);
  });
}

test("describes grid buttons by their current column across document updates", async ({
  page
}) => {
  const first = { id: "a", label: "First", annotation: "Stable" };
  const second = { id: "b", label: "Second", disabled: true };
  const third = { id: "c", label: "Third" };
  const headers = ["North", "South"];
  const updates = [
    { headers, cells: [first, second, third] },
    { headers, cells: [second, first] },
    { cells: [first, second] },
    { headers: ["East", "West"], cells: [third, first] }
  ];
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        version: 1,
        id: "readings",
        events: ["choose"],
        schema: { ...notes.schema, properties: {}, required: [] },
        data: {},
        layout: [
          {
            type: "grid",
            title: "Readings",
            id: "samples",
            event: "choose",
            columns: 2,
            ...updates.shift()
          }
        ]
      }
    });
  });
  await page.goto(root);
  const reload = page.getByRole("button", { name: "Reload document" });
  const stable = page.getByRole("button", { name: "First Stable" });
  const disabled = page.getByRole("button", { name: "Second" });
  await expect(stable).toHaveAccessibleDescription("North");
  await expect(disabled).toBeDisabled();
  await expect(disabled).toHaveAccessibleDescription("South");
  await expect(
    page.getByRole("button", { name: "Third" })
  ).toHaveAccessibleDescription("North");
  await reload.click();
  await expect(stable).toHaveAccessibleDescription("South");
  await expect(disabled).toHaveAccessibleDescription("North");
  await reload.click();
  await expect(stable).not.toHaveAttribute("aria-describedby");
  await expect(stable).toHaveAccessibleDescription("");
  await reload.click();
  await expect(stable).toHaveAccessibleDescription("West");
  await expect(disabled).toHaveCount(0);
});

const slots = (morning?: string, afternoon?: string) => ({
  ...steps,
  layout: [
    {
      ...steps.layout[0],
      columns: 2,
      headers: ["East", "West"],
      cells: [
        {
          id: "a",
          label: "Open",
          annotation: "10:00",
          current: "time",
          labelContext: morning
        },
        {
          id: "b",
          label: "Open",
          disabled: true,
          selected: true,
          labelContext: afternoon
        }
      ]
    }
  ]
});

test("distinguishes repeated grid labels without resizing cells", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const context = "午前の測定".repeat(24);
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: slots(context, "Afternoon") });
  });
  await page.route(`${root}events`, async (route) => {
    await route.fulfill({ json: slots() });
  });
  await page.goto(root);
  const cells = page.getByRole("region", { name: "Steps" }).getByRole("button");
  const first = cells.first();
  const second = cells.last();
  await expect(first).toHaveAccessibleName(`Open 10:00 ${context}`);
  await expect(first).toHaveAccessibleDescription("East");
  await expect(first).toHaveAttribute("aria-current", "time");
  await expect(second).toHaveAccessibleName("Open Afternoon");
  await expect(second).toBeDisabled();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(first.getByText("10:00")).toBeVisible();
  await expect(first.getByText("Open", { exact: true })).toBeVisible();
  await expect(second).toHaveText("Open");
  const bounds = async () =>
    await cells.evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return { x, y, width, height };
      })
    );
  await first.focus();
  const before = await bounds();
  const sent = page.waitForRequest(`${root}events`);
  await page.keyboard.press("Enter");
  const request = await sent;
  expect(request.postDataJSON()).toEqual({
    type: "select",
    event: "inspect",
    source: "progress",
    cell: "a"
  });
  await expect(first).toHaveAccessibleName("Open 10:00");
  await expect(second).toHaveAccessibleName("Open");
  await expect(first).toBeFocused();
  expect(await bounds()).toEqual(before);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`keeps current and selected grid cells independent in ${colorScheme}`, async ({
    page,
    browserName
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme });
    const [grid] = steps.layout;
    const [start, review, finish] = grid.cells;
    const update = (step?: "step", date?: "date") => ({
      ...steps,
      layout: [
        {
          ...grid,
          cells: [
            { ...start, selected: false },
            {
              ...review,
              selected: true,
              current: step
            },
            { ...finish, current: date }
          ]
        }
      ]
    });
    const documents = [steps, update(undefined, "date"), update()];
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: documents.shift() });
    });
    await page.route(`${root}events`, async (route) => {
      await route.fulfill({ json: update("step") });
    });
    await page.goto(root);
    const first = page.getByRole("button", { name: "Start" });
    const second = page.getByRole("button", { name: "Review" });
    const third = page.getByRole("button", { name: "Finish" });
    await expect(second).toHaveAttribute("aria-current", "step");
    await expect(second).toHaveAttribute("aria-pressed", "false");
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(first).not.toHaveAttribute("aria-current");
    await first.focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(second).toBeFocused();
    const sent = page.waitForRequest(`${root}events`);
    await page.keyboard.press("Enter");
    const request = await sent;
    expect(request.postDataJSON()).toEqual({
      type: "select",
      event: "inspect",
      source: "progress",
      cell: "review"
    });
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(second).toHaveAttribute("aria-current", "step");
    await expect(second).toBeFocused();
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await page.emulateMedia({ colorScheme, forcedColors: "active" });
    expect(
      await second.evaluate((cell) => {
        const marker = getComputedStyle(cell, "::after");
        return (
          marker.content !== "none" && marker.borderBlockEndWidth !== "0px"
        );
      })
    ).toBe(true);
    const reload = page.getByRole("button", { name: "Reload document" });
    await reload.press("Enter");
    await expect(second).not.toHaveAttribute("aria-current");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(third).toHaveAttribute("aria-current", "date");
    await expect(third).toBeDisabled();
    await reload.press("Enter");
    await expect(third).not.toHaveAttribute("aria-current");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(reload).toBeFocused();
  });
}

test("one build renders two hosts and applies only explicit events", async ({
  page
}) => {
  await page.goto(root);
  const script = await page
    .locator("script[src]")
    .evaluate(
      (element: HTMLScriptElement) => element.getAttribute("src") ?? ""
    );
  expect(script).not.toBe("");
  const cell = page.getByRole("button", { name: "B1 71" });
  await cell.press("Enter");
  await expect(cell).toHaveAttribute("aria-pressed", "true");
  await expect(cell).toBeFocused();
  await page.getByRole("button", { name: "82 A" }).press("Space");
  await expect(page.getByRole("button", { name: "A3 82" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.getByRole("button", { name: "Reset selection" }).click();
  await expect(page.getByRole("button", { name: "D2 96" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await page.goto(form);
  await expect(page.locator("script[src]")).toHaveAttribute("src", script);
  await page.getByLabel("Subject").fill("Meadow");
  await page.getByLabel("I have reviewed").check();
  const post = page.waitForRequest(`${form}events`);
  await page.getByRole("button", { name: "Save" }).press("Enter");
  const request = await post;
  expect(request.postDataJSON()).toEqual({
    type: "submit",
    event: "save",
    source: "entry",
    values: {
      subject: "Meadow",
      notes: notes.data.notes,
      pinned: false,
      reviewed: true
    }
  });
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  await expect(page.getByLabel("Subject")).toHaveValue("Meadow");
});

for (const width of [320, 1280]) {
  test(`follows system and keyboard appearance choices at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(root);
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await page.getByRole("radio", { name: "System" }).press("ArrowRight");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Dark" })).toBeFocused();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    const matrix = page.getByRole("region", { name: "Signal matrix" });
    expect(
      await matrix.evaluate((grid) => grid.scrollWidth > grid.clientWidth)
    ).toBe(false);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}

test("blocks duplicate submits, keeps focus and draft through failure and refresh", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route(`${form}events`, (route) => {
    requests.push(route);
  });
  await page.goto(form);
  const subject = page.getByLabel("Subject");
  await subject.fill("Unsaved");
  await page.getByLabel("I have reviewed").check();
  const save = page.getByRole("button", { name: "Save" });
  await save.press("Enter");
  await expect(page.getByText("Sending…")).toBeVisible();
  await expect(subject).toBeDisabled();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await page.evaluate(() => {
    document.forms[0].requestSubmit();
  });
  await expect(save).toBeFocused();
  await expect.poll(() => requests.length).toBe(1);
  await requests[0].fulfill({ json: { ...notes, events: [] } });
  await expect(page.getByText(/Could not confirm/u)).toBeVisible();
  await expect(save).toBeFocused();
  await expect(subject).toHaveValue("Unsaved");
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(page.getByText("Loading document…")).toHaveCount(0);
  await expect(page.getByText(/Could not confirm/u)).toHaveCount(0);
  await expect(subject).toHaveValue("Unsaved");
  await save.press("Enter");
  await expect.poll(() => requests.length).toBe(2);
  await requests[1].fulfill({
    json: { ...notes, data: { ...notes.data, notes: "Updated notes" } }
  });
  await expect(page.getByLabel("Notes *", { exact: true })).toHaveValue(
    "Updated notes"
  );
  await expect(subject).toHaveValue("Unsaved");
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Accept changes" }).click();
  await expect(save).toBeEnabled();
  expect(requests).toHaveLength(2);
});

for (const failure of ["abort", "unavailable", "malformed"]) {
  test(`pauses host events until a fresh read (${failure})`, async ({
    page
  }) => {
    await page.setViewportSize({
      width: failure === "unavailable" ? 1280 : 320,
      height: 640
    });
    const posts: string[] = [];
    await page.route(`${form}events`, async (route) => {
      posts.push(route.request().method());
      if (failure === "abort") {
        await route.abort();
        return;
      }
      await route.fulfill(
        failure === "unavailable"
          ? { status: 503 }
          : { contentType: "application/json", body: "{" }
      );
    });
    await page.goto(form);
    await page.addStyleTag({
      content: '* { font-family: "DejaVu Sans", sans-serif !important; }'
    });
    const subject = page.getByLabel("Subject");
    const save = page.getByRole("button", { name: "Save" });
    const reload = page.getByRole("button", { name: "Reload document" });
    const alert = page.getByRole("alert");
    await subject.fill("Draft");
    await page.getByLabel("I have reviewed").check();
    await save.press("Enter");
    await expect(alert).toContainText("Could not confirm");
    await expect(alert).toContainText("Reload document");
    await expect(alert).toBeInViewport();
    await expect(save).toBeFocused();
    await expect(save).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await save.click();
    await subject.press("Enter");
    await page.evaluate(() => {
      document.forms[0].requestSubmit();
    });
    await page.route(`${form}stage.json`, async (route) => {
      await route.fulfill(failure === "abort" ? { json: {} } : { status: 503 });
    });
    await reload.press("Enter");
    await expect(alert).toContainText("Reload failed");
    await expect(subject).toHaveValue("Draft");
    await save.press("Enter");
    await page.evaluate(() => {
      document.forms[0].requestSubmit();
    });
    await page.unroute(`${form}stage.json`);
    const reads: Route[] = [];
    await page.route(`${form}stage.json`, (route) => {
      reads.push(route);
    });
    await reload.press("Enter");
    await expect.poll(() => reads.length).toBe(1);
    await save.press("Enter");
    await page.evaluate(() => {
      document.forms[0].requestSubmit();
    });
    await reads[0].continue();
    await expect(alert).toHaveCount(0);
    await expect(page.getByText("Loading document…")).toHaveCount(0);
    await expect(subject).toHaveValue("Draft");
    expect(posts).toEqual(["POST"]);
    await page.unroute(`${form}events`);
    await save.press("Enter");
    await expect(page.getByText("Received", { exact: true })).toBeVisible();
  });
}

for (const movement of ["scroll", "focus"] as const) {
  test(`keeps a deliberate ${movement} change while a save fails`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 320, height: 360 });
    const requests: Route[] = [];
    await page.route(`${form}events`, (route) => {
      requests.push(route);
    });
    await page.goto(form);
    await page.getByLabel("I have reviewed").check();
    const save = page.getByRole("button", { name: "Save" });
    await save.press("Enter");
    await expect.poll(() => requests.length).toBe(1);
    const open = page.getByRole("button", { name: "Open file" });
    const target = { scroll: save, focus: open }[movement];
    await target.focus();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await expect(save).not.toBeInViewport();
    await requests[0].abort();
    await expect(page.getByRole("alert")).toBeInViewport();
    await expect(target).toBeFocused();
    await expect(save).not.toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}

test("a local file stays independent of an unconfirmed host event", async ({
  page
}) => {
  const posts: string[] = [];
  await page.route(`${form}events`, async (route) => {
    posts.push(route.request().method());
    await route.abort();
  });
  await page.goto(form);
  const save = page.getByRole("button", { name: "Save" });
  await page.getByLabel("I have reviewed").check();
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Could not confirm");
  await page.getByLabel("Local document").setInputFiles("examples/notes.json");
  await page.getByLabel("Subject").fill("Local observation");
  await page.getByLabel("I have reviewed").check();
  await save.click();
  await expect(page.locator("pre")).toContainText("Local observation");
  await page.route(`${form}stage.json`, async (route) => {
    await route.fulfill({ status: 204 });
  });
  await page.getByRole("button", { name: "Return to host" }).click();
  await expect(page.getByText("No document available")).toBeVisible();
  await expect(save).toHaveCount(0);
  expect(posts).toEqual(["POST"]);
});

test("recovers from empty, invalid and failed requests without following redirects or replaying", async ({
  page,
  browserName
}) => {
  const visited: string[] = [];
  page.on("request", (request) => visited.push(request.url()));
  const url = `${root}stage.json`;
  await page.route(
    url,
    async (route) => {
      await route.fulfill({ status: 204 });
    },
    {
      times: 1
    }
  );
  await page.goto(root);
  await expect(
    page.getByRole("heading", { name: "No document available" })
  ).toBeVisible();
  const reload = page.getByRole("button", { name: "Reload document" });
  await page.route(
    url,
    async (route) => {
      await route.fulfill({ json: { ...notes, url: "/other" } });
    },
    { times: 1 }
  );
  await reload.click();
  await expect(page.getByRole("alert")).toHaveText("Invalid Stage document.");
  await page.route(
    url,
    async (route) => {
      await route.fulfill({
        status: browserName === "webkit" ? 503 : 302,
        headers: { location: "/other" }
      });
    },
    { times: 1 }
  );
  await reload.click();
  await expect(page.getByRole("alert")).toContainText("Could not load");
  await reload.click();
  await page.route(`${root}events`, async (route) => {
    await route.fulfill({
      status: browserName === "webkit" ? 503 : 307,
      headers: { location: "/other" }
    });
  });
  const cell = page.getByRole("button", { name: "B1 71" });
  await cell.click();
  await expect(page.getByRole("alert")).toContainText("Could not confirm");
  await expect(cell).toHaveAttribute("aria-pressed", "false");
  await cell.press("Enter");
  await page.getByRole("button", { name: "82 A" }).press("Space");
  await page.getByRole("button", { name: "Reset selection" }).click();
  await reload.click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(visited.filter((address) => address.endsWith("/events"))).toHaveLength(
    1
  );
  expect(visited).not.toContain(`${root}other`);
});

test("a local preview never sends or stores input and renders events as text", async ({
  page
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(`${root}#local`);
  await expect(
    page.getByRole("heading", { name: "Preview a document" })
  ).toBeVisible();
  expect(requests.some((url) => url.endsWith("stage.json"))).toBe(false);
  requests.length = 0;
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose JSON file" }).press("Enter");
  const chooser = await picker;
  await chooser.setFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}")
  });
  await expect(page.getByRole("alert")).toContainText("Invalid Stage");
  const input = page.getByLabel("Local document");
  await input.setInputFiles("examples/notes.json");
  const subject = page.getByLabel("Subject");
  await subject.fill('<img src="/other">');
  await page.getByLabel("I have reviewed").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("pre")).toContainText("img src=");
  await expect(page.getByRole("img")).toHaveCount(0);
  await input.setInputFiles("examples/notes.json");
  await expect(subject).toHaveValue("Garden");
  await expect(page.locator("pre")).toHaveText("No events yet.");
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length])
  ).toEqual([0, 0]);
  expect(requests).toEqual([]);
});

test("a late host result cannot replace a local document or route its edits", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route(`${form}events`, (route) => {
    requests.push(route);
  });
  await page.goto(form);
  await page.getByLabel("Subject").fill("Host draft");
  await page.getByLabel("I have reviewed").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => requests.length).toBe(1);
  await page.getByLabel("Local document").setInputFiles("examples/notes.json");
  await expect(page.getByLabel("Subject")).toHaveValue("Garden");
  await requests[0].fulfill({ json: { ...notes, data: { subject: "Late" } } });
  await page.getByLabel("Subject").fill("Local draft");
  await page.getByLabel("I have reviewed").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("pre")).toContainText("Local draft");
  await page.getByRole("button", { name: "Return to host" }).click();
  await expect(page.getByLabel("Subject")).toHaveValue("Garden");
  expect(requests).toHaveLength(1);
});

test("pauses competing actions until the host responds without moving keyboard focus", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route(`${root}events`, (route) => {
    requests.push(route);
  });
  await page.goto(root);
  const first = page.getByRole("button", { name: "B1 71" });
  const second = page.getByRole("button", { name: "A3 82" });
  await first.press("Enter");
  await expect(page.getByText(/Other actions are paused/u)).toBeVisible();
  await expect(first).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Reload document" })
  ).toBeDisabled();
  await second.click();
  await second.press("Space");
  await expect.poll(() => requests.length).toBe(1);
  await requests[0].continue();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(second).toBeFocused();
  await second.press("Enter");
  await expect.poll(() => requests.length).toBe(2);
  await requests[1].continue();
  await expect(second).toHaveAttribute("aria-pressed", "true");
});

const positions = (controls: Element[]) =>
  controls.map((control) => {
    const { left, right, top, bottom } = control.getBoundingClientRect();
    return { left, right, top, bottom };
  });

for (const width of [320, 390, 1280]) {
  test(`keeps help, confirmations and actions in reading order at ${width}px`, async ({
    page,
    browserName
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(form);
    const entry = page.getByRole("form");
    await expect(entry).toBeVisible();
    const [subject, notesBox, help, pin, review, save, restore] = await entry
      .locator("input, textarea, small, button")
      .evaluateAll(positions);
    expect(subject.left).toBe(notesBox.left);
    expect(subject.bottom).toBeLessThan(notesBox.top);
    expect(notesBox.bottom).toBeLessThan(help.top);
    expect(help.bottom).toBeLessThan(pin.top);
    expect(pin.left).toBe(review.left);
    expect(pin.bottom).toBeLessThan(review.top);
    expect(review.bottom).toBeLessThan(save.top);
    expect(save.top).toBe(restore.top);
    expect(save.right).toBeLessThan(restore.left);
    const confirmation = entry.getByLabel("I have reviewed");
    await expect(confirmation).toHaveAccessibleName(
      "I have reviewed these notes *"
    );
    const label = entry.getByText("I have reviewed these notes");
    const [text, marker] = await label.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const lines = [...range.getClientRects()];
      return [lines[0].bottom, lines.at(-1)?.top];
    });
    expect(marker).toBeLessThan(text);
    await confirmation.focus();
    const tab = { webkit: "Alt+Tab", chromium: "Tab", firefox: "Tab" }[
      browserName
    ];
    await page.keyboard.press(tab);
    await expect(entry.getByRole("button", { name: "Save" })).toBeFocused();
    await page.keyboard.press(tab);
    await expect(entry.getByRole("button", { name: "Restore" })).toBeFocused();
  });
}

test("aligns five short fields even when the first has help text", async ({
  page
}) => {
  const properties = {
    title: {
      type: "string",
      title: "Title",
      description: "Use a short, descriptive title."
    },
    location: { type: "string", title: "Location" },
    reference: { type: "string", title: "Reference" },
    collection: { type: "string", title: "Collection" },
    contact: { type: "string", title: "Contact" }
  };
  await page.route(`${form}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        ...notes,
        data: {},
        schema: {
          ...notes.schema,
          properties,
          required: ["title", "location"]
        },
        layout: [
          {
            ...notes.layout[0],
            fields: Object.keys(properties).map((key) => ({
              ref: `#/properties/${key}`
            }))
          }
        ]
      }
    });
  });
  await page.goto(form);
  const inputs = page.getByRole("textbox");
  await expect(inputs).toHaveCount(5);
  const [title, location, reference, collection, contact] =
    await inputs.evaluateAll(positions);
  expect(title.top).toBe(location.top);
  expect(reference.top).toBe(collection.top);
  expect(contact.top).toBeGreaterThan(collection.bottom);
  expect(contact.left).toBe(title.left);
  await page.setViewportSize({ width: 320, height: 850 });
  const narrow = await inputs.evaluateAll(positions);
  for (const [index, field] of narrow.slice(1).entries()) {
    expect(field.top).toBeGreaterThan(narrow[index].bottom);
  }
});

for (const [width, title] of [
  [
    320,
    "I confirm that I have read and understood the instructions for this activity."
  ],
  [
    390,
    "この作業に関する説明と注意事項をすべて読み、内容を理解したことを確認します。"
  ]
] as const) {
  test(`keeps the required marker inside a wrapping label at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 640 });
    const confirmed = { type: "boolean", const: true, title };
    const fields = [{ ref: "#/properties/confirmed" }];
    await page.route(`${form}stage.json`, async (route) => {
      await route.fulfill({
        json: {
          ...notes,
          data: {},
          schema: {
            ...notes.schema,
            properties: { confirmed },
            required: ["confirmed"]
          },
          layout: [{ ...notes.layout[0], fields }]
        }
      });
    });
    await page.goto(form);
    const checkbox = page.getByRole("checkbox", { name: `${title} *` });
    await expect(checkbox).toBeVisible();
    const bounds = await page.getByText(title).evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      return {
        content: range.getBoundingClientRect().right,
        edge: label.getBoundingClientRect().right
      };
    });
    expect(bounds.content).toBeLessThanOrEqual(bounds.edge);
    await checkbox.press("Space");
    await expect(checkbox).toBeChecked();
    await expect(checkbox).toBeFocused();
  });
}

const annotations = [
  "この測定値は安定しています。次の観測では光の強さと室温を記録してから比較してください。",
  "Repeat the reading after the sensor has cooled. Keep the sample in shade.",
  "측정값이 안정될 때까지 기다린 다음 같은 조건에서 다시 측정하여 두 결과를 비교하세요."
];

const headers = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta"];
const measurements = {
  version: 1,
  id: "readings",
  events: ["choose"],
  schema: { ...notes.schema, properties: {}, required: [] },
  data: {},
  layout: [
    {
      type: "grid",
      id: "samples",
      title: "Measurements",
      event: "choose",
      columns: headers.length,
      headers,
      cells: Array.from({ length: 21 }, (_, index) => ({
        id: `sample-${index}`,
        label: index === 2 ? "S3\nNorth" : `S${index + 1}`,
        annotation: annotations[index % annotations.length],
        selected: index === 6,
        disabled: index === 4
      }))
    }
  ]
};

for (const width of [320, 390, 1280]) {
  test(`keeps long annotations readable inside their grid at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: measurements });
    });
    await page.goto(root);
    const grid = page.getByRole("region", { name: "Measurements" });
    const cells = grid.getByRole("button");
    await expect(cells).toHaveCount(21);
    const first = cells.first();
    await expect(first).toHaveAccessibleName(`S1 ${annotations[0]}`);
    const third = cells.nth(2);
    await expect(third).toHaveAccessibleName(`S3 North ${annotations[2]}`);
    await expect.soft(third.locator("span")).toHaveText(/S3\nNorth/u, {
      useInnerText: true
    });
    const splitWords = await third.locator("small").evaluate((annotation) => {
      const range = document.createRange();
      const content = [...annotation.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE
      );
      if (!content) {
        throw new Error("Expected a rendered grid annotation.");
      }
      let offset = 0;
      return annotation.textContent.split(" ").filter((word) => {
        range.setStart(content, offset);
        range.setEnd(content, offset + word.length);
        offset += word.length + 1;
        return range.getClientRects().length > 1;
      });
    });
    expect(splitWords).toEqual([]);
    const bounds = await first.evaluate((cell) => ({
      width: cell.clientWidth,
      height: cell.clientHeight
    }));
    expect(bounds.width).toBeGreaterThan(100);
    expect(bounds.height).toBeLessThan(180);
    expect(
      await grid.evaluate((region) => region.scrollWidth > region.clientWidth)
    ).toBe(width < 1280);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
    await expect(cells.nth(6)).toHaveAttribute("aria-pressed", "true");
    await expect(cells.nth(6)).toBeInViewport({ ratio: 0.99 });
    await first.focus();
    await expect(first).toBeInViewport({ ratio: 0.99 });
    await expect(cells.nth(4)).toBeDisabled();
    await cells.last().focus();
    await expect(cells.last()).toBeInViewport({ ratio: 0.99 });
    await expect(cells.last()).toBeFocused();
    const sent = page.waitForRequest(`${root}events`);
    await page.route(`${root}events`, async (route) => {
      await route.fulfill({ status: 204 });
    });
    await page.keyboard.press("Enter");
    const request = await sent;
    expect(request.postDataJSON()).toEqual({
      type: "select",
      event: "choose",
      source: "samples",
      cell: "sample-20"
    });
  });
}

test.describe("Touch navigation", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("shows the selected last column without activating it", async ({
    page
  }) => {
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: measurements });
    });
    const events: unknown[] = [];
    await page.route(`${root}events`, async (route) => {
      events.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    await page.goto(root);
    const selected = page.getByRole("button", { pressed: true, name: /^S7 /u });
    await expect(selected).toBeInViewport({ ratio: 0.99 });
    expect(events).toEqual([]);
    await selected.tap();
    await expect
      .poll(() => events)
      .toEqual([
        {
          type: "select",
          source: "samples",
          event: "choose",
          cell: "sample-6"
        }
      ]);
  });
});

test("reveals a replacement selection and respects keyboard focus through resize and updates", async ({
  browserName,
  page
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const [grid] = measurements.layout;
  const start = {
    ...measurements,
    layout: [
      {
        ...grid,
        cells: grid.cells.map((cell, index) => ({
          ...cell,
          selected: index === 0
        }))
      }
    ]
  };
  const documents = [
    {
      ...measurements,
      layout: [
        { ...grid, cells: [...grid.cells.slice(6), ...grid.cells.slice(0, 6)] }
      ]
    },
    measurements,
    {
      ...measurements,
      layout: [
        {
          ...grid,
          cells: grid.cells.map((cell, index) =>
            index === 0 ? { ...cell, label: "Revised" } : cell
          )
        }
      ]
    }
  ];
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: documents.shift() });
  });
  await page.goto(root);
  const region = page.getByRole("region", { name: "Measurements" });
  const cells = region.getByRole("button");
  const reload = page.getByRole("button", { name: "Reload document" });
  await expect(region).toHaveAccessibleDescription(
    "Scroll horizontally for more columns."
  );
  await expect(cells.first()).toHaveAttribute("aria-pressed", "true");
  await expect(cells.first()).toBeInViewport({ ratio: 0.99 });
  await reload.press("Enter");
  await expect(cells.nth(6)).toHaveAttribute("aria-pressed", "true");
  await expect(cells.nth(6)).toBeInViewport({ ratio: 0.99 });
  await expect(reload).toBeFocused();
  await region.evaluate((element) => {
    element.scrollTo({ left: 0 });
  });
  await reload.press("Enter");
  await expect(cells.first()).toContainText("Revised");
  await expect(cells.first()).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(region).toHaveAccessibleDescription("");
  const requests: Route[] = [];
  await page.route(`${root}events`, (route) => {
    requests.push(route);
  });
  await cells.nth(2).press("Enter");
  await expect.poll(() => requests.length).toBe(1);
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(cells.nth(3)).toBeFocused();
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(cells.nth(3)).toBeInViewport({ ratio: 0.99 });
  await requests[0].fulfill({ json: start });
  await expect(cells.first()).toHaveAttribute("aria-pressed", "true");
  await expect(cells.nth(3)).toBeFocused();
  await expect(cells.nth(3)).toBeInViewport({ ratio: 0.99 });
});

import type { Route } from "@playwright/test";
import { expect, test } from "@playwright/test";

import notes from "../examples/notes.json" with { type: "json" };

const root = "http://127.0.0.1:4174/";
const form = `${root}notes/`;

test("describes grid buttons by their current column across document updates", async ({
  page,
}) => {
  const first = { id: "a", label: "First", annotation: "Stable" };
  const second = { id: "b", label: "Second", disabled: true };
  const third = { id: "c", label: "Third" };
  const headers = ["North", "South"];
  const updates = [
    { headers, cells: [first, second, third] },
    { headers, cells: [second, first] },
    { cells: [first, second] },
    { headers: ["East", "West"], cells: [third, first] },
  ];
  await page.route(`${root}stage.json`, (route) =>
    route.fulfill({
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
            ...updates.shift(),
          },
        ],
      },
    })
  );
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

test("one build renders two hosts and applies only explicit events", async ({
  page,
}) => {
  await page.goto(root);
  const script = await page.locator("script[src]").getAttribute("src");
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
  expect(await page.locator("script[src]").getAttribute("src")).toBe(script);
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
      reviewed: true,
    },
  });
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
  await expect(page.getByLabel("Subject")).toHaveValue("Meadow");
});

for (const width of [320, 1280]) {
  test(`follows system and keyboard appearance choices at ${width}px`, async ({
    page,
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
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}

test("blocks duplicate submits, keeps focus and draft through failure and refresh", async ({
  page,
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
  await page.evaluate(() => document.forms[0].requestSubmit());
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
    json: { ...notes, data: { ...notes.data, notes: "Updated notes" } },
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

test("recovers from empty, invalid and failed requests without following redirects or replaying", async ({
  page,
  browserName,
}) => {
  const visited: string[] = [];
  page.on("request", (request) => visited.push(request.url()));
  const url = `${root}stage.json`;
  await page.route(url, (route) => route.fulfill({ status: 204 }), {
    times: 1,
  });
  await page.goto(root);
  await expect(
    page.getByRole("heading", { name: "No document available" })
  ).toBeVisible();
  const reload = page.getByRole("button", { name: "Reload document" });
  await page.route(
    url,
    (route) => route.fulfill({ json: { ...notes, url: "/other" } }),
    { times: 1 }
  );
  await reload.click();
  await expect(page.getByRole("alert")).toHaveText("Invalid Stage document.");
  await page.route(
    url,
    (route) =>
      route.fulfill({
        status: browserName === "webkit" ? 503 : 302,
        headers: { location: "/other" },
      }),
    { times: 1 }
  );
  await reload.click();
  await expect(page.getByRole("alert")).toContainText("Could not load");
  await reload.click();
  await page.route(`${root}events`, (route) =>
    route.fulfill({
      status: browserName === "webkit" ? 503 : 307,
      headers: { location: "/other" },
    })
  );
  const cell = page.getByRole("button", { name: "B1 71" });
  await cell.click();
  await expect(page.getByRole("alert")).toContainText("Could not confirm");
  await expect(cell).toHaveAttribute("aria-pressed", "false");
  expect(visited.filter((address) => address.endsWith("/events"))).toHaveLength(
    1
  );
  expect(visited).not.toContain(`${root}other`);
});

test("a local preview never sends or stores input and renders events as text", async ({
  page,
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
    buffer: Buffer.from("{}"),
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
  page,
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
  page,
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
    browserName,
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
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await page.keyboard.press(tab);
    await expect(entry.getByRole("button", { name: "Save" })).toBeFocused();
    await page.keyboard.press(tab);
    await expect(entry.getByRole("button", { name: "Restore" })).toBeFocused();
  });
}

test("aligns five short fields even when the first has help text", async ({
  page,
}) => {
  const properties = {
    title: {
      type: "string",
      title: "Title",
      description: "Use a short, descriptive title.",
    },
    location: { type: "string", title: "Location" },
    reference: { type: "string", title: "Reference" },
    collection: { type: "string", title: "Collection" },
    contact: { type: "string", title: "Contact" },
  };
  await page.route(`${form}stage.json`, (route) =>
    route.fulfill({
      json: {
        ...notes,
        data: {},
        schema: {
          ...notes.schema,
          properties,
          required: ["title", "location"],
        },
        layout: [
          {
            ...notes.layout[0],
            fields: Object.keys(properties).map((key) => ({
              ref: `#/properties/${key}`,
            })),
          },
        ],
      },
    })
  );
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
    "I confirm that I have read and understood the instructions for this activity.",
  ],
  [
    390,
    "この作業に関する説明と注意事項をすべて読み、内容を理解したことを確認します。",
  ],
] as const) {
  test(`keeps the required marker inside a wrapping label at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    const confirmed = { type: "boolean", const: true, title };
    const fields = [{ ref: "#/properties/confirmed" }];
    await page.route(`${form}stage.json`, (route) =>
      route.fulfill({
        json: {
          ...notes,
          data: {},
          schema: {
            ...notes.schema,
            properties: { confirmed },
            required: ["confirmed"],
          },
          layout: [{ ...notes.layout[0], fields }],
        },
      })
    );
    await page.goto(form);
    const checkbox = page.getByRole("checkbox", { name: `${title} *` });
    await expect(checkbox).toBeVisible();
    const bounds = await page.getByText(title).evaluate((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      return {
        content: range.getBoundingClientRect().right,
        edge: label.getBoundingClientRect().right,
      };
    });
    expect(bounds.content).toBeLessThanOrEqual(bounds.edge);
    await checkbox.press("Space");
    await expect(checkbox).toBeChecked();
    await expect(checkbox).toBeFocused();
  });
}

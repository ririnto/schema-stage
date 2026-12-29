import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { startDesk } from "./hosted-fixture.ts";

let desk: Awaited<ReturnType<typeof startDesk>>;

test.beforeEach(async () => {
  desk = await startDesk();
});

test.afterEach(() => {
  desk.close();
});

const signIn = async (page: Page) => {
  await page.goto(desk.url);
  await page.getByRole("button", { name: "Start test session" }).click();
};

test("restores the host-selected link on Back and notifies the departing mount", async ({
  page
}) => {
  await signIn(page);
  const atlas = page.getByRole("link", { name: "Atlas of Mosses" });
  await atlas.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Atlas of Mosses record" })
  ).toBeVisible();
  await page.goBack();
  await expect.poll(() => desk.leaves).toEqual(["desk-visit"]);
  await expect(atlas).toBeFocused();
  await expect(page).toHaveURL(desk.url);
  await page.goto(`${desk.url}#book`);
  await page.reload();
  await expect(atlas).toBeFocused();
  await expect(page).toHaveURL(desk.url);
});

test("reviews a changed ancestor condition while preserving the visible form and edit", async ({
  page
}) => {
  const before = "#/properties/shown";
  const after = "#/properties/available";
  let condition = before;
  const attempts: unknown[] = [];
  await page.route(`${desk.url}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        version: 1,
        id: "specimen",
        events: ["save"],
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          additionalProperties: false,
          properties: {
            label: { type: "string", title: "Specimen label" },
            shown: { type: "boolean", title: "Shown" },
            available: { type: "boolean", title: "Available" }
          },
          required: ["label"]
        },
        data: { shown: true, available: true },
        layout: [
          {
            type: "group",
            id: "group",
            title:
              condition === before ? "Current specimen" : "Updated specimen",
            when: { ref: condition, const: true },
            children: [
              {
                type: "form",
                id: "entry",
                title: "Label a specimen",
                fields: [{ ref: "#/properties/label" }],
                submit: "Save label",
                event: "save"
              }
            ]
          }
        ]
      }
    });
  });
  await page.route(`${desk.url}events`, async (route) => {
    attempts.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await signIn(page);

  const label = page.getByLabel("Specimen label");
  const save = page.getByRole("button", { name: "Save label" });
  await label.fill("fern");
  await expect(save).toBeEnabled();

  condition = after;
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(
    page.getByRole("heading", { name: "Updated specimen" })
  ).toBeVisible();
  await expect(label).toHaveValue("fern");
  await expect(save).toBeDisabled();
  expect(attempts).toHaveLength(0);
  await page.getByRole("button", { name: "Accept changes" }).click();
  await save.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Received");
  expect(attempts).toEqual([
    {
      type: "submit",
      event: "save",
      source: "entry",
      values: { label: "fern" }
    }
  ]);
});

test("operates a library desk through the hosted viewer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  desk.setViewerPage({ title: "  Field Notes Library  " });
  await signIn(page);
  const brand = page.getByRole("banner").getByText("Field Notes Library", {
    exact: true
  });
  await expect(brand).toBeVisible();
  await expect(page).toHaveTitle("Field Notes Library");
  await expect(
    page.getByRole("heading", { name: "Library desk" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Open file" })).toHaveCount(0);
  await expect(
    page.getByText("Reload document", { exact: true })
  ).toBeVisible();
  const atlas = page.getByRole("link", { name: "Atlas of Mosses" });
  await expect(atlas).toHaveAttribute("href", `${desk.url}atlas/`);
  await expect(page.getByText("Unapproved guide")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Unapproved guide" })
  ).toHaveCount(0);
  const exportRegister = page.getByRole("link", { name: "Download register" });
  const downloaded = page.waitForEvent("download");
  await exportRegister.click();
  const attachment = await downloaded;
  expect(attachment.suggestedFilename()).toBe("register.csv");
  expect(await readFile(await attachment.path(), "utf-8")).toContain(
    "Atlas of Mosses"
  );

  await page.getByLabel("Loan status").selectOption({ label: "Open loans" });
  await page.getByRole("button", { name: "Apply filter" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Open loans" })).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(
    page.getByRole("heading", { name: "More open loans" })
  ).toBeVisible();
  await expect(page.getByText("Atlas of Mosses")).toBeVisible();
  await expect(atlas).toHaveCount(0);
  await expect(exportRegister).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh links" }).click();
  await expect(atlas).toBeVisible();
  await atlas.focus();
  await expect(atlas).toBeFocused();
  await atlas.press("Enter");
  await expect(page).toHaveURL(`${desk.url}atlas/`);
  await expect(
    page.getByRole("heading", { name: "Atlas of Mosses record" })
  ).toBeVisible();
  await expect(page.getByText("Catalogue number 12")).toBeVisible();
  await expect(brand).toBeVisible();
  const save = page.getByRole("button", { name: "Record return" });
  const confirm = page.getByRole("checkbox", { name: "I checked the return" });
  await save.press("Enter");
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await confirm.press("Space");
  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Could not confirm the result"
  );
  await expect(save).toBeFocused();
  await expect(exportRegister).toHaveCount(0);
  await save.press("Enter");
  const reload = page.getByRole("button", { name: "Reload document" });
  desk.setReadMode("unavailable");
  await reload.click();
  await expect(page.getByRole("alert")).toContainText("Reload failed");
  await save.press("Enter");
  desk.setReadMode("normal");
  await reload.click();
  const status = page.getByRole("status", { name: "Loan status" });
  await expect(status).toHaveText("Return recorded");
  const acknowledge = page.getByRole("button", { name: "Acknowledge" });
  await acknowledge.click();
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await expect(exportRegister).toBeVisible();
  await expect(status).toHaveText("Return recorded");
  expect(desk.events).toEqual([
    {
      type: "submit",
      source: "filter",
      event: "filter",
      values: { status: "open" }
    },
    { type: "action", source: "after-map", event: "page" },
    { type: "action", source: "current", event: "restore-links" },
    {
      type: "submit",
      source: "return",
      event: "return",
      values: { reviewed: true }
    },
    { type: "action", source: "acknowledge", event: "acknowledge" }
  ]);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "More open loans" })
  ).toBeVisible();
  await expect(atlas).toBeVisible();
  await expect(brand).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

const testLongTitle = (width: number) => {
  test(`keeps a long hosted title and its controls visible at ${width}px`, async ({
    page
  }) => {
    const title = `별빛 도서관 희귀 자료 열람실 ${"FieldNotesLibrary".repeat(6)}`;
    await page.setViewportSize({ width, height: 780 });
    desk.setViewerPage({ title });
    await signIn(page);

    const brand = page.getByRole("banner").getByText(title, { exact: true });
    const reload = page.getByRole("button", { name: "Reload document" });
    await expect(brand).toBeInViewport({ ratio: 1 });
    await expect(reload).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);

    const atlas = page.getByRole("link", { name: "Atlas of Mosses" });
    await expect(atlas).toBeVisible();
    await reload.focus();
    await expect(reload).toBeFocused();
    await reload.press("Enter");
    await expect(atlas).toBeVisible();
    await atlas.press("Enter");
    await expect(page).toHaveURL(`${desk.url}atlas/`);
    await expect(brand).toBeVisible();
    await page.goBack();
    await expect(atlas).toBeVisible();
    await expect(brand).toBeVisible();
  });
};

testLongTitle(320);
testLongTitle(1280);

test("follows approved links from table cells and preserves the list on Back", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await signIn(page);
  const catalogue = page.getByRole("table", { name: "Catalogue" });
  const atlas = catalogue.getByRole("link", { name: "Open atlas record" });
  await expect(atlas).toHaveAttribute("href", `${desk.url}atlas/`);
  await expect(
    catalogue.getByRole("cell", { name: "External catalogue" })
  ).toBeVisible();
  await expect(
    catalogue.getByRole("link", { name: "External catalogue" })
  ).toHaveCount(0);

  const filter = page.getByLabel("Loan status");
  await filter.selectOption({ label: "Open loans" });
  await page.getByRole("button", { name: "Apply filter" }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(
    catalogue.getByRole("cell", { name: "Open atlas record" })
  ).toBeVisible();
  await expect(atlas).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh links" }).click();
  await expect(atlas).toBeVisible();
  await atlas.focus();
  await expect(atlas).toBeFocused();
  await atlas.press("Enter");
  await expect(page).toHaveURL(`${desk.url}atlas/`);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "More open loans" })
  ).toBeVisible();
  await expect(filter).toHaveValue("open");
  await atlas.click();
  await expect(page).toHaveURL(`${desk.url}atlas/`);
  expect(desk.events).toHaveLength(3);
});

test("uses the viewer name for default and blank hosted titles", async ({
  page
}) => {
  await signIn(page);
  const brand = page.getByRole("banner").getByText("Schema Stage", {
    exact: true
  });
  await expect(brand).toBeVisible();
  desk.setViewerPage({ title: "   " });
  await page.reload();
  await expect(page).toHaveTitle("");
  await expect(brand).toBeVisible();
});

test("keeps the viewer name in standalone and local preview", async ({
  page
}) => {
  const title = "Field Notes Library";
  desk.setViewerPage({ title, hostOnly: false });
  await signIn(page);
  const brand = page.getByRole("banner").getByText("Schema Stage", {
    exact: true
  });
  await expect(page).toHaveTitle(title);
  await expect(brand).toBeVisible();
  await expect(
    page.getByText("Local preview · Files and events stay in this tab.")
  ).toBeVisible();
  await page.getByRole("button", { name: "Return to host" }).click();
  await expect(
    page.getByRole("heading", { name: "Library desk" })
  ).toBeVisible();
  await expect(brand).toBeVisible();
});

test("recovers from an empty document and an expired session", async ({
  page
}) => {
  desk.setReadMode("empty");
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "No document available" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Choose JSON file" })
  ).toHaveCount(0);
  const reload = page.getByRole("button", { name: "Reload document" });
  desk.setReadMode("normal");
  await reload.click();
  await expect(
    page.getByRole("link", { name: "Atlas of Mosses" })
  ).toBeVisible();
  const status = page.getByLabel("Loan status");
  await status.selectOption({ label: "Open loans" });
  desk.expireSession();
  const denied = page.waitForResponse(
    (response) =>
      response.url() === `${desk.url}stage.json` && response.status() === 401
  );
  await reload.click();
  await denied;
  await expect(page.getByRole("heading", { name: "Library desk" })).toHaveCount(
    0
  );
  await expect(status).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(page.getByRole("link", { name: "Atlas of Mosses" })).toHaveCount(
    0
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Start test session" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Start test session" }).click();
  await expect(
    page.getByRole("link", { name: "Atlas of Mosses" })
  ).toBeVisible();
  await expect(status).toHaveValue("all");
  expect(desk.events).toHaveLength(0);
});

const testInvalidKeys = (mode: "unexpected" | "reserved") => {
  test(`rejects a hosted response with ${mode} keys`, async ({ page }) => {
    desk.setReadMode(mode);
    await signIn(page);
    await expect(page.getByRole("alert")).toContainText(
      "Invalid Stage document"
    );
    await expect(
      page.getByRole("link", { name: "Atlas of Mosses" })
    ).toHaveCount(0);
    desk.setReadMode("normal");
    await page.getByRole("button", { name: "Reload document" }).click();
    await expect(
      page.getByRole("link", { name: "Atlas of Mosses" })
    ).toBeVisible();
  });
};

testInvalidKeys("unexpected");
testInvalidKeys("reserved");

test("keeps the hosted language across navigation and submits the same event", async ({
  page
}) => {
  await signIn(page);
  const language = page.getByRole("combobox", {
    name: "Language",
    exact: true
  });
  await expect(language).toHaveValue("en");
  await expect(
    page.getByRole("button", { name: "Reload document" })
  ).toBeVisible();
  await language.focus();
  await language.selectOption("ko");
  await expect(
    page.getByRole("combobox", { name: "언어", exact: true })
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "문서 다시 불러오기" })
  ).toBeVisible();

  await page.getByRole("link", { name: "Atlas of Mosses" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  const confirm = page.getByRole("checkbox", { name: "I checked the return" });
  const save = page.getByRole("button", { name: "Record return" });
  await save.press("Enter");
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAccessibleErrorMessage("확인란에 체크하세요.");
  await confirm.press("Space");

  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "결과를 확인할 수 없습니다."
  );
  await page.getByRole("button", { name: "문서 다시 불러오기" }).press("Enter");
  await expect(page.getByRole("status", { name: "Loan status" })).toHaveText(
    "Return recorded"
  );
  expect(desk.events).toEqual([
    {
      type: "submit",
      event: "return",
      source: "return",
      values: { reviewed: true }
    }
  ]);
});

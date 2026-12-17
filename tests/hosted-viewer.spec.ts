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

test("operates a library desk through the hosted viewer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await signIn(page);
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
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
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
  desk.expireSession();
  await reload.click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not load the document"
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

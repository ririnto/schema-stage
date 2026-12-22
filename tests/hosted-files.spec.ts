import { createHash } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { startDesk } from "./hosted-fixture.ts";

const file = {
  name: "notes.txt",
  mimeType: "text/plain",
  buffer: Buffer.from("library notes")
};
const sha256 = createHash("sha256").update(file.buffer).digest("hex");
const upload = {
  kind: "upload",
  action: "/reserve",
  label: "Choose notes",
  submit: "Save notes",
  failure: "Could not save notes.",
  maxBytes: 32,
  choice: {
    name: "shelf",
    label: "Shelf",
    options: [
      { value: "a", label: "Atlas" },
      { value: "b", label: "Books" }
    ]
  }
};
const digest = {
  kind: "digest",
  action: "/check",
  label: "Local copy",
  submit: "Verify notes",
  failure: "Check the local copy.",
  values: { revision: "17" }
};
let desk: Awaited<ReturnType<typeof startDesk>>;

test.beforeEach(async () => {
  desk = await startDesk();
});

test.afterEach(() => {
  desk.close();
});

const mount = async (page: Page, binding: unknown) => {
  await page.route("**/desk/stage.json", async (route) => {
    await route.fulfill({
      json: {
        version: 1,
        document: {
          version: 1,
          id: "notes",
          events: [],
          data: {},
          schema: {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            type: "object",
            additionalProperties: false,
            properties: {}
          },
          layout: [
            { type: "slot", id: "file", fallback: "File form unavailable" }
          ]
        },
        files: { file: binding }
      }
    });
  });
  await page.goto(desk.url);
  await page.getByRole("button", { name: "Start test session" }).click();
};

test("sends a bounded file only to the approved ready location", async ({
  page
}) => {
  const sent: unknown[] = [];
  await page.route("**/reserve", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({
      status: 202,
      headers: { Location: "/ready", "Retry-After": "1" }
    });
  });
  await page.route("**/ready", async (route) => {
    sent.push(route.request().method());
    await route.fulfill({ status: 201, headers: { Location: "/body" } });
  });
  await page.route("**/body", async (route) => {
    sent.push(route.request().postDataBuffer());
    await route.fulfill({ status: 204, headers: { Location: "/desk/atlas/" } });
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await mount(page, upload);
  const input = page.getByLabel("Choose notes");
  await expect(input).toBeVisible();
  await input.setInputFiles({ ...file, buffer: Buffer.alloc(33) });
  const save = page.getByRole("button", { name: "Save notes" });
  await save.click();
  await expect(page.getByRole("alert")).toHaveText(upload.failure);
  expect(sent).toEqual([]);
  await input.setInputFiles(file);
  await page.getByLabel("Shelf").selectOption("b");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
  await save.press("Enter");
  await expect(page).toHaveURL(`${desk.url}atlas/`);
  expect(sent).toEqual([
    { shelf: "b", name: file.name, size: file.buffer.length, sha256 },
    "GET",
    file.buffer
  ]);
});

test("sends only the digest and host values even if the server requests bytes", async ({
  page
}) => {
  const sent: unknown[] = [];
  await page.route("**/check", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, headers: { Location: "/unexpected" } });
  });
  await page.route("**/unexpected", async (route) => {
    sent.push(route.request().postDataBuffer());
    await route.fulfill({ status: 400 });
  });
  await mount(page, digest);
  await page.getByLabel("Local copy").setInputFiles(file);
  await page.getByRole("button", { name: "Verify notes" }).click();
  await expect(page.getByRole("alert")).toHaveText(digest.failure);
  expect(sent).toEqual([{ revision: "17", sha256 }]);
});

test("rejects a cross-origin form before file selection", async ({ page }) => {
  await mount(page, { ...upload, action: "//other.invalid/reserve" });
  await expect(page.getByRole("alert")).toHaveText("Invalid Stage document.");
  await expect(page.getByLabel("Choose notes")).toHaveCount(0);
});

test("clears the file selection when the host ends access", async ({
  page
}) => {
  await page.route("**/reserve", async (route) => {
    await route.fulfill({ status: 403 });
  });
  await mount(page, upload);
  const input = page.getByLabel("Choose notes");
  await input.setInputFiles(file);
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(input).toHaveCount(0);
});

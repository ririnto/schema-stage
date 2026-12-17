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
  await expect(
    page.getByRole("heading", { name: "Library desk" })
  ).toBeVisible();
};

const deadline = Date.parse("2030-01-01T00:01:00Z");
const useClock = async (page: Page) => {
  await page.clock.install({ time: deadline - 60_000 });
  desk.setViewExpiry(String(deadline));
};

test("clears the hosted draft when an event returns 403", async ({ page }) => {
  await signIn(page);
  const status = page.getByLabel("Loan status");
  await status.selectOption({ label: "Open loans" });
  desk.expireSession(403);

  const denied = page.waitForResponse(
    (response) =>
      response.url() === `${desk.url}events` && response.status() === 403
  );
  await page.getByRole("button", { name: "Apply filter" }).click();
  await denied;
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(status).toHaveCount(0);
  await expect(page.getByText("Atlas of Mosses", { exact: true })).toHaveCount(
    0
  );
  await expect(
    page.getByRole("button", { name: "Reload document" })
  ).toBeEnabled();

  await signIn(page);
  await expect(status).toHaveValue("all");
  expect(desk.events).toHaveLength(0);
});

test("clears an idle hosted draft at its deadline without polling", async ({
  page
}) => {
  const reads: string[] = [];
  page.on("request", (request) => {
    if (request.url() === `${desk.url}stage.json`) {
      reads.push(request.url());
    }
  });

  await useClock(page);
  await signIn(page);
  const status = page.getByLabel("Loan status");
  await status.selectOption({ label: "Open loans" });

  await page.clock.fastForward(60_000);
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(page.getByRole("heading", { name: "Library desk" })).toHaveCount(
    0
  );
  await expect(status).toHaveCount(0);
  await expect(page.getByText("Atlas of Mosses", { exact: true })).toHaveCount(
    0
  );
  expect(reads).toHaveLength(1);

  desk.setViewExpiry();
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(status).toHaveValue("all");
  expect(reads).toHaveLength(2);
  expect(desk.events).toHaveLength(0);
});

test("discards a late event response after expiry and fresh re-entry", async ({
  page
}) => {
  await useClock(page);
  await signIn(page);
  const status = page.getByLabel("Loan status");
  await status.selectOption({ label: "Open loans" });
  const held = desk.holdNextEvent();
  try {
    const aborted = page.waitForEvent(
      "requestfailed",
      (request) => request.url() === `${desk.url}events`
    );
    await page.getByRole("button", { name: "Apply filter" }).click();
    await held.received;

    await page.clock.fastForward(60_000);
    await expect(page.getByRole("alert")).toContainText(
      "Access to this view ended. The result is still unknown."
    );
    await expect(status).toHaveCount(0);
    await aborted;

    desk.setViewExpiry();
    await page.getByRole("button", { name: "Reload document" }).click();
    await expect(status).toHaveValue("all");

    held.release();
    await held.responded;
    await expect(page.getByRole("heading", { name: "Open loans" })).toHaveCount(
      0
    );
    await expect(
      page.getByRole("heading", { name: "Library desk" })
    ).toBeVisible();
    expect(desk.events).toHaveLength(1);
  } finally {
    held.release();
  }
});

test("honors expiry when the hosted page is shown after a wall clock jump", async ({
  page
}) => {
  await useClock(page);
  await signIn(page);
  const heading = page.getByRole("heading", { name: "Library desk" });
  await page.clock.setSystemTime(deadline + 1);
  await expect(heading).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true })
    );
  });
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(heading).toHaveCount(0);
});

test("checks expiry when returning through browser history", async ({
  page
}) => {
  await useClock(page);
  await signIn(page);
  await page.getByRole("link", { name: "Atlas of Mosses" }).click();
  await expect(
    page.getByRole("heading", { name: "Atlas of Mosses record" })
  ).toBeVisible();

  await page.clock.setSystemTime(deadline + 1);
  await page.goBack();
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(page.getByRole("heading", { name: "Library desk" })).toHaveCount(
    0
  );
});

test("keeps the hosted deadline after a 204 acknowledgement", async ({
  page
}) => {
  await useClock(page);
  await signIn(page);
  await page.getByRole("link", { name: "Atlas of Mosses" }).click();
  await page.getByRole("checkbox", { name: "I checked the return" }).check();
  await page.getByRole("button", { name: "Record return" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Could not confirm the result"
  );
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(page.getByRole("status", { name: "Loan status" })).toHaveText(
    "Return recorded"
  );

  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByText("Received", { exact: true })).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(page.getByText("Return recorded", { exact: true })).toHaveCount(
    0
  );
});

test("does not leave old data visible after a malformed deadline", async ({
  page
}) => {
  await signIn(page);
  desk.setViewExpiry("invalid");
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Access to this view ended."
  );
  await expect(page.getByLabel("Loan status")).toHaveCount(0);
  await expect(page.getByText("Atlas of Mosses", { exact: true })).toHaveCount(
    0
  );
});

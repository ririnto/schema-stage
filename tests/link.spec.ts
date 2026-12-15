import { expect, test } from "@playwright/test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { Links } from "./links.tsx";

const guide = "https://example.test/guide";

test("supports keyboard navigation and browser history", async ({
  page,
  context
}) => {
  await context.route(guide, async (route) => {
    await route.fulfill({ body: "Guide" });
  });
  await page.goto("/tests/form.html?links");
  const link = page.getByRole("link", { name: "Read the guide" });
  await expect(link).toHaveAttribute("href", guide);
  await expect(page.getByRole("link")).toHaveCount(1);
  await expect(page.getByText("More")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await link.press("Enter");
  await expect(page).toHaveURL(guide);
  await page.goBack();
  await expect(link).toBeVisible();
});

for (const action of ["middle", "ControlOrMeta"]) {
  test(`opens a new tab on ${action} click`, async ({ page, context }) => {
    await context.route(guide, async (route) => {
      await route.fulfill({ body: "Guide" });
    });
    await page.goto("/tests/form.html?links");
    const opened = context.waitForEvent("page");
    await page
      .getByRole("link")
      .click(
        action === "middle"
          ? { button: "middle" }
          : { modifiers: ["ControlOrMeta"] }
      );
    const tab = await opened;
    await expect(tab).toHaveURL(guide);
    await expect(page).toHaveURL(/\?links$/u);
  });
}

for (const value of [
  "data:text/plain,test",
  "//example.test",
  "///example.test",
  "/\\\\example.test",
  "http://127.0.0.1:4174/guide",
  "http://example.test",
  "https://user@example.test",
  "https:///example.test",
  "https://[",
  ""
]) {
  test(`revokes the previous href for "${value}"`, async ({ page }) => {
    await page.goto("/tests/form.html?links");
    const input = page.getByLabel("Host destination");
    const link = page.getByRole("link");
    await input.fill("https://example.test/next");
    await expect(link).toHaveAttribute("href", "https://example.test/next");
    await input.fill(value);
    await expect(page.locator("a[href]")).toHaveCount(0);
    await expect(page.getByText("Read the guide")).toBeVisible();
  });
}

test.describe("Touch links", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("keeps the destination available across theme changes", async ({
    page
  }) => {
    await page.route(guide, async (route) => {
      await route.fulfill({ body: "Guide" });
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/tests/form.html?links");
    const link = page.getByRole("link");
    const light = await link.evaluate(
      (element) => getComputedStyle(element).color
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(link).not.toHaveCSS("color", light);
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.tap();
    await expect(page).toHaveURL(guide);
  });
});

test("hydrates local paths against the page origin despite a foreign base", async ({
  page
}) => {
  const initialHref = "/guide?q=one#details";
  const html = renderToString(
    createElement(Links, { initialHref, inline: true })
  );
  expect(html).not.toContain("<a ");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/iu.test(message.text())) {
      errors.push(message.text());
    }
  });
  await page.route("**/tests/form.html?links", async (route) => {
    const script = new URL("/tests/form.tsx", route.request().url());
    await route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><base href="https://other.test/" target="_blank">
        <main>${html}</main><script type="module" src="${script}"></script>`
    });
  });
  await page.route("**/guide?q=one*", async (route) => {
    await route.fulfill({ body: "Guide" });
  });
  await page.goto("/tests/form.html?links");
  const url = new URL(initialHref, page.url()).href;
  const heading = page.getByRole("heading", {
    level: 2,
    name: "Read the guide"
  });
  const link = heading.getByRole("link");
  await expect(link).toHaveAttribute("href", url);
  await page.getByLabel("Host destination").fill(url);
  await expect(link).toHaveAttribute("href", url);
  await page.getByLabel("Host destination").fill(initialHref);
  await link.press("Enter");
  await expect(page).toHaveURL(url);
  await page.goBack();
  await expect(link).toHaveAttribute("href", url);
  expect(errors).toEqual([]);
});

test("preserves native heading typography, focus and link fallback", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/tests/form.html?heading");
  const heading = page.getByRole("heading", {
    level: 2,
    name: "Read the guide"
  });
  const root = heading.locator(":scope > span.schema-stage");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveCSS("display", "inline");
  const link = root.getByRole("link", { name: "Read the guide" });
  const font = await heading.evaluate((element) => {
    const style = getComputedStyle(element);
    return { size: style.fontSize, weight: style.fontWeight };
  });
  await expect(link).toHaveCSS("font-size", font.size);
  await expect(link).toHaveCSS("font-weight", font.weight);
  await expect(link).toHaveAttribute("href", guide);
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await page.getByLabel("Host destination").fill("//other.test");
  await expect(heading).toBeVisible();
  await expect(heading.getByRole("link")).toHaveCount(0);
});

test("opens approved HTTPS links without an opener or referrer", async ({
  page,
  context
}) => {
  await context.route(guide, async (route) => {
    await route.fulfill({ body: "Guide" });
  });
  await page.goto("/tests/form.html?heading");
  const link = page.getByRole("link");
  await page.getByLabel("New tab").check();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const opened = context.waitForEvent("page");
  await link.click();
  const tab = await opened;
  await expect(tab).toHaveURL(guide);
  expect(
    await tab.evaluate(() => [window.opener === null, document.referrer])
  ).toEqual([true, ""]);
  await page.getByLabel("Host destination").fill("/guide");
  await expect(link).toHaveCount(0);
  await page.getByLabel("New tab").uncheck();
  await expect(link).toHaveAttribute("target", "_self");
  await expect(link).not.toHaveAttribute("rel");
});

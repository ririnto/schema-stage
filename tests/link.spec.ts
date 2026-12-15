import { expect, test } from "@playwright/test";

const guide = "https://example.test/guide";

test("supports keyboard navigation and browser history", async ({
  page,
  context,
}) => {
  await context.route(guide, (route) => route.fulfill({ body: "Guide" }));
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
    await context.route(guide, (route) => route.fulfill({ body: "Guide" }));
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
  "/guide",
  "http://example.test",
  "https://user@example.test",
  "https:///example.test",
  "https://[",
  "",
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
    page,
  }) => {
    await page.route(guide, (route) => route.fulfill({ body: "Guide" }));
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

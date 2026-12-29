import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-webgl"] } });

const serveBuild = async (page: Page, mount: string, dist: URL) => {
  await page.route("https://deployment.example/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (!pathname.startsWith(mount)) {
      await route.fulfill({ status: 404 });
      return;
    }
    const relative = pathname.slice(mount.length);
    await route.fulfill({
      path: fileURLToPath(new URL(relative || "index.html", dist))
    });
  });
};

test("runs the production demo when only its nested static directory is hosted", async ({
  page
}) => {
  const mount = "/projects/schema-stage/demo/";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await serveBuild(page, mount, new URL("../apps/demo/dist/", import.meta.url));
  await page.goto(`https://deployment.example${mount}`);
  await expect(
    page.getByRole("region", { name: "Signal matrix" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Records" }).click();
  await page.getByLabel("Search by name").fill("coastal");
  await page.getByRole("button", { name: "Apply filters" }).press("Enter");
  const records = page.getByRole("table", { name: "Observations" });
  await expect(records.getByRole("row")).toHaveCount(2);
  await records.getByRole("button", { name: "Inspect" }).press("Enter");
  await expect(
    page.getByText("Coastal survey · Field · In review")
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("loads the spatial table directly from a nested static catalog without WebGL", async ({
  page
}) => {
  const mount = "/projects/schema-stage/catalog/";
  await serveBuild(
    page,
    mount,
    new URL("../apps/catalog/dist/", import.meta.url)
  );
  await page.goto(`https://deployment.example${mount}#spatial`);
  await expect(page.getByText(/The 3D plot is unavailable/u)).toBeVisible();
  const table = page.getByRole("table", { name: "Point coordinates" });
  await table.getByRole("button", { name: "Bank" }).press("Space");
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"point": "bank"');
});

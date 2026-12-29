import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";

const dist = new URL("../apps/demo/dist/", import.meta.url);
const mount = "/projects/schema-stage/demo/";

test("runs the production demo when only its nested static directory is hosted", async ({
  page
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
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

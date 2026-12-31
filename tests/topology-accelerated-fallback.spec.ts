import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-webgl"] } });

test("keeps the native graph and evidence when acceleration cannot start", async ({
  page
}) => {
  await page.goto("/apps/catalog/#topology");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Accelerated topology" });
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Accelerated rendering is unavailable." })
  ).toBeVisible();
  await expect(page.locator(".stage-topology-native svg")).toBeVisible();
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeHidden();
  await page
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", {
      name: "Inspect: North site → South site · Observed"
    })
    .press("Enter");
  await expect(
    page.getByRole("region", { name: "Selection evidence" })
  ).toContainText("sample-a");
});

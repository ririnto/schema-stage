import { expect, test } from "@playwright/test";

test("preserves a host player through updates but not a document switch", async ({
  page
}) => {
  await page.goto("/tests/form.html?slots");
  await expect(page.getByText("Media unavailable")).toBeVisible();
  await page.getByRole("button", { name: "Seek score" }).click();
  await expect(
    page.getByRole("button", { name: "Score position 1" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Refresh workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Updated workspace" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Score position 1" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Switch workspace" }).click();
  await expect(
    page.getByText("<Score unavailable>", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Score position/u })
  ).toHaveCount(0);
});

test("unmounts a slot hidden by a document condition", async ({ page }) => {
  await page.goto("/tests/form.html?slots");
  await page.getByRole("button", { name: "Seek score" }).click();
  const toggle = page.getByRole("button", { name: "Toggle score visibility" });
  await toggle.click();
  await expect(
    page.getByRole("button", { name: /Score position/u })
  ).toHaveCount(0);
  await expect(
    page.getByText("<Score unavailable>", { exact: true })
  ).toHaveCount(0);
  await toggle.click();
  await expect(page.getByRole("button", { name: "Seek score" })).toBeVisible();
});

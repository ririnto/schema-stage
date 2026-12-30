import { expect, test } from "@playwright/test";

test("renders determinate, indeterminate, zero and completed progress with native semantics", async ({
  page
}) => {
  await page.goto("/apps/catalog/#progress");
  const progress = page.getByRole("progressbar", { name: "Archive upload" });
  await expect(progress).toHaveAttribute("value", "42");
  await expect(progress).toHaveAttribute("max", "100");
  await expect(progress).toHaveAccessibleDescription("42 of 100 MB uploaded");
  const variants = page.getByRole("combobox", { name: "Variant" });
  await variants.selectOption({ label: "Indeterminate" });
  await expect(progress).not.toHaveAttribute("value");
  await expect(progress).toHaveAccessibleDescription(
    "Waiting for server response"
  );
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  await variants.selectOption({ label: "Zero and complete" });
  await expect(
    page.getByRole("progressbar", { name: "Starting upload" })
  ).toHaveAttribute("value", "0");
  await expect(
    page.getByRole("progressbar", { name: "Upload complete" })
  ).toHaveAttribute("value", "100");
  await expect(variants).toBeFocused();
});

test.describe("Korean compact progress", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 320, height: 844 },
    colorScheme: "dark"
  });

  test("preserves the label, annotation and indeterminate text in dark mode", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#progress");
    const bar = page.getByRole("progressbar", { name: "아카이브 업로드" });
    await expect(bar).toHaveAttribute("value", "42");
    await expect(bar).toHaveAccessibleDescription("100MB 중 42MB 업로드");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "진행률 미정" });
    await expect(bar).not.toHaveAttribute("value");
    await expect(page.getByText("진행 중", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
  });
});

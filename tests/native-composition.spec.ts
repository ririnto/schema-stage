import { expect, test } from "@playwright/test";

test("pins and previews a controlled compact timeline with the keyboard", async ({
  page
}) => {
  await page.goto("/tests/native-composition.html");
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await expect(plot).toHaveAccessibleName(/12:00:00 UTC/u);
  await plot.press("Home");
  await expect(plot).toHaveAccessibleName(/06:00:00 UTC/u);
  await plot.press("Enter");
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  const selection = page.getByRole("status", { name: "Selection" });
  await expect(selection).toHaveText(
    JSON.stringify({
      type: "point",
      source: "weather",
      event: "inspect",
      point: "h6"
    })
  );
  await plot.press("ArrowRight");
  await expect(plot).toHaveAccessibleName(/07:00:00 UTC/u);
  await expect(plot).toHaveAttribute("aria-pressed", "false");
  await plot.press("Escape");
  await expect(plot).toHaveAccessibleName(/06:00:00 UTC/u);
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(plot).toBeFocused();
  await expect(selection).toContainText('"point":"h6"');
});

test("preserves a host widget on a same-placement update and releases it on removal", async ({
  page
}) => {
  await page.goto("/tests/native-composition.html");
  const lifecycle = page.getByRole("status", { name: "Widget lifecycle" });
  await page.getByRole("button", { name: "Inspect record" }).click();
  await page.getByRole("button", { name: "Replace layout" }).click();
  await expect(page.getByRole("button", { name: "Inspected 1" })).toBeVisible();
  await expect(lifecycle).toHaveText("1 mounted, 0 released");
  await page.getByRole("button", { name: "Remove widget" }).click();
  await expect(lifecycle).toHaveText("1 mounted, 1 released");
  await page.getByRole("button", { name: "Restore widget" }).click();
  await expect(
    page.getByRole("button", { name: "Inspect record" })
  ).toBeVisible();
  await expect(lifecycle).toHaveText("2 mounted, 1 released");
});

test("releases a host widget when switching document IDs", async ({ page }) => {
  await page.goto("/tests/native-composition.html");
  const lifecycle = page.getByRole("status", { name: "Widget lifecycle" });
  await expect(lifecycle).toHaveText("1 mounted, 0 released");
  await page.getByRole("button", { name: "Switch document" }).click();
  await expect(page.getByText("No inspector available")).toBeVisible();
  await expect(lifecycle).toHaveText("1 mounted, 1 released");
});

import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 320, height: 820 } });

test("replaces pressed state after pointer and keyboard actions", async ({
  page
}) => {
  await page.goto("/tests/form.html?pressed");
  const mute = page.getByRole("button", { name: "Mute", exact: true });
  const follow = page.getByRole("button", { name: "Follow", exact: true });
  const events = page.getByTestId("pressed-events");

  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await follow.press("Space");
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await expect(events).toHaveText(
    JSON.stringify([
      { type: "action", event: "mute", source: "mute" },
      { type: "row", event: "follow", source: "accounts", row: "main" }
    ])
  );
});

test("updates pressed state without events and does not toggle it locally", async ({
  page
}) => {
  await page.goto("/tests/form.html?pressed");
  const mute = page.getByRole("button", { name: "Mute", exact: true });
  const follow = page.getByRole("button", { name: "Follow", exact: true });
  const hold = page.getByRole("button", { name: "Hold", exact: true });
  const events = page.getByTestId("pressed-events");

  await page.getByRole("button", { name: "Update host state" }).click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await expect(events).toHaveText("[]");

  await hold.click();
  await expect(hold).toHaveAttribute("aria-pressed", "true");
  await expect(events).toHaveText(
    JSON.stringify([{ type: "action", event: "hold", source: "hold" }])
  );
});

test("keeps a disabled pressed button inert", async ({ page }) => {
  await page.goto("/tests/form.html?pressed");
  const locked = page.getByRole("button", { name: "Locked", exact: true });
  const events = page.getByTestId("pressed-events");

  await expect(locked).toBeDisabled();
  await expect(locked).toHaveAttribute("aria-pressed", "true");
  await locked.hover();
  await page.mouse.down();
  await page.mouse.up();
  await locked.press("Enter");
  await expect(locked).toHaveAttribute("aria-pressed", "true");
  await expect(events).toHaveText("[]");
});

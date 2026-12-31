import type { Route } from "@playwright/test";
import { expect, test } from "@playwright/test";

import choices from "../examples/choices.json" with { type: "json" };

test("validates, awaits, retries and restores a controlled native form", async ({
  page
}) => {
  const requests: Route[] = [];
  await page.route("**/tests/native-save", (route) => {
    requests.push(route);
  });
  const respond = async (status: number) => {
    await expect.poll(() => requests.length).toBe(1);
    await requests.shift()?.fulfill({ status });
  };
  await page.goto("/tests/native-form.html");

  const form = page.getByRole("form", { name: "Observation" });
  const notes = form.getByRole("textbox", { name: /^Notes/u });
  const reviewed = form.getByRole("checkbox", { name: /I have reviewed/u });
  const save = form.getByRole("button", { name: "Save" });
  await notes.fill("Updated\nobservation");
  await save.press("Enter");
  await expect(reviewed).toBeFocused();
  await expect(form.getByRole("alert")).toHaveText("확인란에 체크하세요.");

  await reviewed.check();
  await save.press("Enter");
  await expect(form).toHaveAttribute("aria-busy", "true");
  await expect(save).toBeFocused();
  await expect(notes).toBeDisabled();
  await expect(page.getByRole("status", { name: "Submission" })).toContainText(
    '"notes":"Updated\\nobservation"'
  );

  await respond(503);
  await expect(form.getByRole("alert")).toHaveText(
    "제출에 실패했습니다. 다시 시도하세요."
  );
  await expect(notes).toBeEnabled();

  await save.click();
  await expect(form).toHaveAttribute("aria-busy", "true");
  await respond(204);
  await expect(form.getByRole("alert")).toHaveCount(0);
  await form.getByRole("button", { name: "Restore" }).click();
  await expect(notes).toHaveValue("First bloom\nTwo new leaves");
  await expect(reviewed).not.toBeChecked();
});

test("moves focus to a surviving checkbox when the focused choice is removed", async ({
  page
}) => {
  await page.goto("/tests/native-form.html?example=choices");

  const group = page.getByRole("group", { name: "Event types" });
  const earnings = group.getByRole("checkbox", { name: "Earnings releases" });
  const filings = group.getByRole("checkbox", { name: "Regulatory filings" });
  await expect(earnings).toBeChecked();
  await filings.check();
  await filings.focus();
  const replacement = structuredClone(choices);
  const options = replacement.schema.properties.kinds.items;
  options.oneOf = options.oneOf.filter((item) => item.const !== "filings");
  await page.evaluate((input) => {
    const stage = document.querySelector("schema-stage");
    if (stage) {
      stage.document = input;
    }
  }, replacement);
  await expect(filings).toHaveCount(0);
  await expect(earnings).toBeFocused();
});

test.describe("local time", () => {
  test.use({
    timezoneId: "America/New_York",
    viewport: { width: 320, height: 820 }
  });

  test("reports clock gaps and submits the chosen offset for a repeated time", async ({
    page
  }) => {
    await page.goto("/tests/native-form.html?example=schedule");
    const start = page.getByLabel(/Start/u).first();
    const save = page.getByRole("button", { name: "Save" });
    await expect(start).toHaveValue("2026-01-14T08:00:00.123456789");
    await start.fill("2026-03-08T02:30:00.123456789");
    await expect(page.getByText(/존재하지 않는 시간/u)).toBeVisible();
    await save.click();
    const output = page.getByRole("status", { name: "Submission" });
    await expect(output).toBeEmpty();
    await start.fill("2026-11-01T01:30:00.987654321");
    await expect(page.getByText(/두 번 발생/u)).toBeVisible();
    const offset = page.getByRole("combobox");
    await expect(offset).toHaveValue("");
    await offset.selectOption({ label: "UTC-05:00" });
    await save.click();
    await expect(output).toContainText("2026-11-01T06:30:00.987654321Z");
  });
});

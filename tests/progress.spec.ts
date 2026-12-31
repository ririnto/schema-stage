import { expect, test } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

test("renders determinate, indeterminate, zero and completed progress with native semantics", async ({
  page
}) => {
  await page.goto("/apps/catalog/#progress");
  const progress = page.getByRole("progressbar", { name: "Archive upload" });
  await expect(progress).toHaveAttribute("value", "42");
  await expect(progress).toHaveAttribute("max", "100");
  await expect(progress).toHaveAccessibleDescription("42 of 100 MB uploaded");
  const variants = page.getByRole("combobox", { name: "Variant" });
  await variants.focus();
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

test("keeps progress control and description IDs distinct from valid adjacent node IDs", async ({
  page
}) => {
  await page.goto("/apps/catalog/#progress");
  await page.locator("schema-stage").evaluate((element) => {
    const stage = element.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing progress host");
    }
    stage.options = {
      ...stage.options,
      document: {
        version: 1,
        id: "progress-collision",
        events: [],
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          additionalProperties: false,
          properties: {}
        },
        data: {},
        layout: [
          {
            type: "progress",
            id: "upload",
            label: "First upload",
            annotation: "First annotation",
            value: 10
          },
          {
            type: "progress",
            id: "upload-annotation",
            label: "Second upload",
            annotation: "Second annotation",
            value: 20
          }
        ]
      }
    };
  });
  await expect(
    page.getByRole("progressbar", { name: "First upload" })
  ).toHaveAccessibleDescription("First annotation");
  await expect(
    page.getByRole("progressbar", { name: "Second upload" })
  ).toHaveAccessibleDescription("Second annotation");
  const identities = await page
    .locator("schema-stage progress")
    .evaluateAll((controls) =>
      controls.flatMap((control) => [
        control.id,
        control.getAttribute("aria-describedby")
      ])
    );
  expect(identities).toHaveLength(4);
  expect(new Set(identities).size).toBe(4);
});

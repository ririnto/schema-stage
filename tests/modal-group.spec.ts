import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

const catalog = async (page: Page, language: "en" | "ko" = "en") => {
  await page.goto("/apps/catalog/#group");
  const variant = language === "ko" ? "변형" : "Variant";
  const modal = language === "ko" ? "모달 대화상자" : "Modal dialog";
  await page
    .getByRole("combobox", { name: variant })
    .selectOption({ label: modal });
};

test("opens native modal content and requests an Escape close from its host", async ({
  page
}) => {
  await catalog(page);
  const opener = page.getByRole("button", { name: "Open details" });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Review observation" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(
    "Inspect the selected reading before continuing."
  );
  expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
    true
  );
  await expect(
    page.getByRole("button", { name: "Close details" })
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"event": "close-details"');
});

test("stays open when the host declines a close request", async ({ page }) => {
  await catalog(page);
  const opener = page.getByRole("button", { name: "Open details" });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Review observation" });
  await expect(dialog).toBeVisible();
  await page.locator("schema-stage").evaluate((stage) => {
    stage.addEventListener(
      "stage-event",
      (event) => {
        event.stopImmediatePropagation();
      },
      { capture: true, once: true }
    );
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
    true
  );
  await page.getByRole("button", { name: "Close details" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("restores focus if the host removes an open modal", async ({ page }) => {
  await catalog(page);
  const opener = page.getByRole("button", { name: "Open details" });
  await opener.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Review observation" });
  await expect(dialog).toBeVisible();
  await page.locator("schema-stage").evaluate((element) => {
    const stage = element.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing modal host");
    }
    stage.options = {
      ...stage.options,
      document: {
        version: 1,
        id: "modal-group",
        events: ["open-details", "close-details"],
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          additionalProperties: false,
          properties: {}
        },
        data: {},
        layout: [
          {
            type: "button",
            id: "open-details",
            label: "Open details",
            event: "open-details"
          }
        ]
      }
    };
  });
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test.describe("Korean compact modal", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 320, height: 844 },
    colorScheme: "dark"
  });

  test("keeps the modal title, description and close button usable without overflow", async ({
    page
  }) => {
    await catalog(page, "ko");
    await page.getByRole("button", { name: "상세 보기" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "관측값 검토" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(
      "계속하기 전에 선택한 측정값을 확인합니다."
    );
    await expect(page.getByRole("button", { name: "상세 닫기" })).toBeFocused();
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds?.width ?? 0).toBeLessThanOrEqual(320);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
  });
});

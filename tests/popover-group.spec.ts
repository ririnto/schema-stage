import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { parseStageDocument } from "@schema-stage/core";

import type { SchemaStageElement } from "../packages/web/src/index.js";

const gallery = async (page: Page, language: "en" | "ko" = "en") => {
  await page.goto("/apps/catalog/#group");
  await page
    .getByRole("combobox", { name: language === "en" ? "Variant" : "변형" })
    .selectOption({
      label: language === "en" ? "Contextual popover" : "문맥 팝오버"
    });
};

test("opens a native nonmodal panel and leaves keyboard focus free to reach outside actions", async ({
  page
}) => {
  await gallery(page);
  const trigger = page.getByRole("button", { name: "Observation details" });
  const panel = page.getByRole("region", { name: "Reading details" });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.press("Enter");
  await expect(panel).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(await panel.evaluate((node) => node.matches(":popover-open"))).toBe(
    true
  );
  await expect(panel).toHaveAccessibleDescription(
    "Additional evidence for this observation."
  );
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    panel.getByRole("button", { name: "Close panel" })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    panel.getByRole("button", { name: "Inspect evidence" })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  const outside = page.getByRole("button", { name: "Other action" });
  await expect(outside).toBeFocused();
  await expect(panel).toBeVisible();
  await outside.click();
  await expect(panel).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(outside).toBeFocused();
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"event": "other-action"');
});

test("host may decline open or close; accepted Escape and explicit close restore focus", async ({
  page
}) => {
  await gallery(page);
  const stage = page.locator("schema-stage");
  const trigger = page.getByRole("button", { name: "Observation details" });
  const panel = page.getByRole("region", { name: "Reading details" });
  const decline = async () => {
    await stage.evaluate((node) => {
      node.addEventListener(
        "stage-event",
        (event) => {
          event.stopImmediatePropagation();
        },
        { capture: true, once: true }
      );
    });
  };
  await decline();
  await trigger.press("Enter");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.press("Enter");
  await expect(panel).toBeVisible();
  const close = panel.getByRole("button", { name: "Close panel" });
  await decline();
  await close.press("Escape");
  await expect(panel).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(close).toBeFocused();
  await close.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await close.press("Enter");
  await expect(trigger).toBeFocused();
  await expect(panel).toHaveCount(0);
});

test("outside dismissal requests can be refused without blocking the outside control", async ({
  page
}) => {
  await gallery(page);
  await page
    .getByRole("button", { name: "Observation details" })
    .press("Enter");
  const panel = page.getByRole("region", { name: "Reading details" });
  await expect(panel).toBeVisible();
  await page.locator("schema-stage").evaluate((node) => {
    node.addEventListener(
      "stage-event",
      (event) => {
        event.stopImmediatePropagation();
      },
      { capture: true, once: true }
    );
  });
  const outside = page.getByRole("button", { name: "Other action" });
  await outside.click();
  await expect(panel).toBeVisible();
  await expect(outside).toBeFocused();
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"event": "other-action"');
  await outside.click();
  await expect(panel).toHaveCount(0);
});

const closeAfterRefocus = async (page: Page) => {
  await gallery(page);
  const trigger = page.getByRole("button", { name: "Observation details" });
  const panel = page.getByRole("region", { name: "Reading details" });
  await trigger.press("Enter");
  await expect(panel).toBeVisible();
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    node.addEventListener(
      "stage-event",
      (event) => {
        event.stopImmediatePropagation();
      },
      { capture: true, once: true }
    );
  });
  const outside = page.getByRole("button", { name: "Other action" });
  await outside.click();
  await expect(panel).toBeVisible();
  await expect(outside).toBeFocused();
  const inside = panel.getByRole("button", { name: "Inspect evidence" });
  await inside.focus();
  await expect(inside).toBeFocused();
  const document = parseStageDocument(
    await stage.evaluate(
      (node) => node.closest<SchemaStageElement>("schema-stage")?.document
    )
  );
  const next = {
    ...document,
    layout: document.layout.map((group) =>
      group.type === "group" && group.popover
        ? { ...group, popover: { ...group.popover, open: false } }
        : group
    )
  };
  await stage.evaluate((node, replacement) => {
    const host = node.closest<SchemaStageElement>("schema-stage");
    if (!host) {
      throw new Error("Missing popover host");
    }
    host.document = replacement;
  }, next);
  await expect(panel).toHaveCount(0);
  return trigger;
};

test("host close after a declined outside request restores renewed native panel focus", async ({
  page
}) => {
  await expect(await closeAfterRefocus(page)).toBeFocused();
});

test("host close after a declined outside request restores renewed inline panel focus", async ({
  page
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });
  await expect(await closeAfterRefocus(page)).toBeFocused();
});

test("does not emit outdated trigger or child actions after the document identity changes", async ({
  page
}) => {
  await gallery(page);
  await page
    .getByRole("button", { name: "Observation details" })
    .press("Enter");
  await expect(
    page.getByRole("region", { name: "Reading details" })
  ).toBeVisible();
  await page.locator("schema-stage").evaluate((node) => {
    const stage = node.closest<SchemaStageElement>("schema-stage");
    if (!stage) {
      throw new Error("Missing popover host");
    }
    const old = stage.querySelector<HTMLButtonElement>(
      ".stage-popover-trigger"
    );
    const oldChild = stage.querySelector<HTMLButtonElement>(
      ".stage-popover-panel .stage-group-content button"
    );
    stage.document = {
      version: 1,
      id: "replacement",
      events: [],
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        additionalProperties: false,
        properties: {}
      },
      data: {},
      layout: [{ type: "text", id: "next", value: "Replacement" }]
    };
    old?.click();
    oldChild?.click();
  });
  await expect(page.getByText("Replacement", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"event": "open-popover"');
});

test("uses a connected inline fallback when native popovers are unavailable", async ({
  page
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });
  await gallery(page);
  const trigger = page.getByRole("button", { name: "Observation details" });
  const panel = page.getByRole("region", { name: "Reading details" });
  await trigger.press("Enter");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-inline-open", "");
  await panel.getByRole("button", { name: "Close panel" }).press("Enter");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test.describe("Korean narrow popover", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 320, height: 800 },
    colorScheme: "dark"
  });

  test("keeps contextual content and explicit close in viewport", async ({
    page
  }) => {
    await gallery(page, "ko");
    await page.getByRole("button", { name: "관측값 상세 보기" }).press("Enter");
    const panel = page.getByRole("region", { name: "관측값 상세" });
    await expect(panel).toBeVisible();
    const bounds = await panel.boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320);
    await panel.getByRole("button", { name: "패널 닫기" }).press("Enter");
    await expect(panel).toHaveCount(0);
  });
});

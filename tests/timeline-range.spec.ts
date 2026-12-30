import { expect, test } from "@playwright/test";

import type { SchemaStageElement } from "../packages/web/src/index.js";

test("highlights accepted UTC interval endpoints by elapsed time without altering the pinned cursor", async ({
  page
}) => {
  await page.goto("/apps/catalog/#timeline");
  const variant = page.getByRole("combobox", { name: "Variant" });
  await expect(page.getByRole("slider", { name: "Range start" })).toHaveCount(
    0
  );
  await variant.selectOption({ label: "Controlled interval" });
  const start = page.getByRole("slider", { name: "Range start" });
  const end = page.getByRole("slider", { name: "Range end" });
  const bands = page.locator("[data-timeline-range]");
  await expect(start).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 09:00:00 UTC"
  );
  await expect(end).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 09:30:00 UTC"
  );
  await expect(bands.first()).toHaveAttribute("x", "25%");
  expect(
    Number(
      ((await bands.first().getAttribute("width")) ?? "0").replace("%", "")
    )
  ).toBeCloseTo(100 / 24);
  await end.press("ArrowRight");
  await expect(end).toBeFocused();
  await expect(end).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 10:00:00 UTC"
  );
  await expect(
    page.getByRole("status", { name: "Last host callback" })
  ).toContainText('"end": "2026-02-12T10:00:00Z"');
  expect(
    Number(
      ((await bands.first().getAttribute("width")) ?? "0").replace("%", "")
    )
  ).toBeCloseTo(100 / 12);
  const cursor = page.getByRole("button", { name: /Pin reading/u });
  await cursor.press("Home");
  await cursor.press("Enter");
  await expect(cursor).toHaveAttribute("aria-pressed", "true");
  await expect(start).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 09:00:00 UTC"
  );
  await expect(end).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 10:00:00 UTC"
  );
  await page.getByRole("button", { name: "Clear interval" }).press("Enter");
  await expect(bands).toHaveCount(0);
  await expect(cursor).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Select visible interval" })
    .press("Enter");
  await expect(start).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 06:00:00 UTC"
  );
  await expect(end).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 18:00:00 UTC"
  );
});

test("restores a declined native handle and reports stale or reversed accepted intervals", async ({
  page
}) => {
  await page.goto("/apps/catalog/#timeline");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Controlled interval" });
  const stage = page.locator("schema-stage");
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    const policy = element?.options.timelineRange;
    if (!element || !policy) {
      throw new Error("Missing range policy");
    }
    element.options = {
      ...element.options,
      timelineRange: {
        ...policy,
        onChange: (change) => {
          element.dataset.request = JSON.stringify(change);
        }
      }
    };
  });
  const end = page.getByRole("slider", { name: "Range end" });
  await end.press("ArrowRight");
  await expect(end).toHaveValue("4");
  await expect(end).toBeFocused();
  await expect(end).toHaveAttribute(
    "aria-valuetext",
    "2026-02-12 · 09:30:00 UTC"
  );
  await expect(stage).toHaveAttribute(
    "data-request",
    '{"documentId":"controlled-timeline","timelineId":"harbor","range":{"start":"2026-02-12T09:00:00Z","end":"2026-02-12T10:00:00Z"}}'
  );
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    const policy = element?.options.timelineRange;
    if (!element || !policy) {
      throw new Error("Missing range policy");
    }
    element.options = {
      ...element.options,
      timelineRange: {
        ...policy,
        ranges: new Map([
          [
            "harbor",
            { start: "2026-02-12T12:00:00Z", end: "2026-02-12T09:00:00Z" }
          ]
        ])
      }
    };
  });
  await expect(
    page.getByText("The selected interval is outside the available samples.")
  ).toBeVisible();
  await expect(page.locator("[data-timeline-range]")).toHaveCount(0);
  await expect(end).toHaveCount(0);
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    const policy = element?.options.timelineRange;
    if (!element || !policy) {
      throw new Error("Missing range policy");
    }
    element.options = {
      ...element.options,
      timelineRange: {
        ...policy,
        ranges: new Map([
          [
            "harbor",
            { start: "2026-02-12T06:00:00Z", end: "2026-02-12T19:00:00Z" }
          ]
        ])
      }
    };
  });
  await expect(
    page.getByText("The selected interval is outside the available samples.")
  ).toBeVisible();
  await expect(page.locator("[data-timeline-range]")).toHaveCount(0);
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    const policy = element?.options.timelineRange;
    if (!element || !policy) {
      throw new Error("Missing range policy");
    }
    element.options = {
      ...element.options,
      timelineRange: { ...policy, documentId: "other-document" }
    };
  });
  await expect(
    page.getByRole("region", { name: "Selected time interval" })
  ).toHaveCount(0);
});

test.describe("compact Korean interval", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 320, height: 800 },
    colorScheme: "dark"
  });

  test("exposes localized handles and range band without overflowing", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#timeline");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "간결한 호스트 제어 범위" });
    const start = page.getByRole("slider", { name: "범위 시작" });
    const end = page.getByRole("slider", { name: "범위 끝" });
    await expect(start).toBeVisible();
    await expect(end).toBeVisible();
    await expect(page.locator("[data-timeline-range]").first()).toBeVisible();
    await start.press("ArrowRight");
    await expect(start).toHaveValue("3");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(320);
  });
});

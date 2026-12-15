import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { SchemaStage } from "@schema-stage/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import weather from "../examples/timeline.json" with { type: "json" };

const [node] = weather.layout;
const at = "2026-02-12T09:00:00Z";

const selectFirstInstant = async (selector: Locator) => {
  await selector.focus();
  await selector.press("ArrowDown");
  if (await selector.evaluate((element) => element.matches(":open"))) {
    await selector.press(node.points[0].at.charAt(0));
  }
};

const render = (documentId: string, id: string, instant: string) =>
  renderToStaticMarkup(
    createElement(SchemaStage, {
      document: weather,
      timeline: {
        documentId,
        cursors: new Map([[id, { at: instant, pinned: true }]]),
        onChange: () => {
          throw new Error("Unexpected cursor change");
        }
      },
      onEvent: () => {
        throw new Error("Unexpected event");
      }
    })
  );

test("server rendering scopes a controlled instant to a document and timeline", () => {
  expect(render(weather.id, node.id, at)).toContain('aria-pressed="true"');
  for (const html of [
    render("other", node.id, at),
    render(weather.id, "other", at),
    render(weather.id, node.id, "2026-02-12T09:01:00Z")
  ]) {
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("18:00:00 UTC");
  }
});

test("a sibling selector and two plots share only their own inspection", async ({
  page
}) => {
  await page.goto("/tests/form.html?weather");
  const plots = page.getByRole("button", { name: /Pin reading/u });
  const plot = plots.first();
  const other = plots.last();
  const output = page.locator("output");
  const selector = page.getByLabel("Instant");
  await selectFirstInstant(selector);
  await expect(selector).toBeFocused();
  await expect(plot).toHaveAccessibleName(/06:00:00 UTC/u);
  await selector.selectOption(at);
  await expect(plot).toHaveAccessibleName(
    /09:00:00 UTC, Air temperature 0 °C, Wind speed Missing/u
  );
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(other).toHaveAccessibleName(/18:00:00 UTC/u);
  await expect(output).toHaveText(`${at} pin changes=0 events=`);
  await plot.press("ArrowRight");
  await expect(output).toHaveText(
    "2026-02-12T09:30:00Z preview changes=1 events="
  );
  await plot.press("Enter");
  await expect(output).toHaveText(
    "2026-02-12T09:30:00Z pin changes=2 events=t0930"
  );
  await expect(plot).toBeFocused();
  await other.press("Home");
  await expect(other).toHaveAccessibleName(/06:00:00 UTC/u);
  await expect(plot).toHaveAccessibleName(/09:30:00 UTC/u);
  await plot.press("Escape");
  await expect(output).toHaveText("clear changes=4 events=t0930");
  await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
  const width = await plot.evaluate((el) => el.getBoundingClientRect().width);
  await plot.hover({ position: { x: width * 0.75, y: 60 } });
  await expect(plot).toHaveAccessibleName(/Resumed/u);
  await expect(output).toContainText("15:00:00Z preview");
  await page.mouse.move(0, 0);
  await expect(output).toHaveText("clear changes=6 events=t0930");
});

test("inspection over a controlled pin stays local until activation", async ({
  page
}) => {
  await page.goto("/tests/form.html?weather");
  const version = page.getByLabel("Document", { exact: true });
  const selector = page.getByLabel("Instant");
  await version.selectOption("compare");
  await selector.selectOption(at);
  const plots = page.getByRole("button", { name: /Pin reading/u });
  const plot = plots.first();
  const output = page.locator("output");
  const width = await plot.evaluate((el) => el.getBoundingClientRect().width);
  const position = { x: width * 0.75, y: 80 };
  await selector.focus();
  await plot.hover({ position });
  await expect(selector).toBeFocused();
  await expect(plot).toHaveAccessibleName(
    /Preview.*15:00:00 UTC.*7 m\/s · Resumed.*Pinned.*09:00:00 UTC/u
  );
  await expect(plot).toHaveAttribute("aria-pressed", "false");
  await expect(plots.last()).toHaveAccessibleName(/18:00:00 UTC/u);
  await page.mouse.move(0, 0);
  await expect(plot).toHaveAccessibleName(
    /09:00:00 UTC, Air temperature 0 °C, Wind speed Missing/u
  );
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await plot.press("ArrowRight");
  await expect(plot).toHaveAccessibleName(/Preview.*09:30:00 UTC/u);
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await plot.press("End");
  await plot.press("Tab");
  await expect(plot).not.toBeFocused();
  await expect(plot).toHaveAccessibleName(/09:00:00 UTC/u);
  await expect(output).toHaveText(`${at} pin changes=0 events=`);
  await plot.click({ position });
  await expect(output).toHaveText(
    "2026-02-12T15:00:00Z pin changes=1 events=t1500"
  );
  await plot.press("ArrowRight");
  await expect(plot).toHaveAccessibleName(
    /Preview.*16:00:00 UTC.*≤ 7\.5 m\/s/u
  );
  await plot.press("Space");
  await expect(output).toHaveText(
    "2026-02-12T16:00:00Z pin changes=2 events=t1500,t1600"
  );
  await plot.press("Escape");
  await expect(output).toHaveText("clear changes=3 events=t1500,t1600");
});

test("a canceled pointer leaves the pinned reading available for assistive activation", async ({
  page
}) => {
  await page.goto("/tests/form.html?weather");
  await page.getByLabel("Document", { exact: true }).selectOption("compare");
  await page.getByLabel("Instant").selectOption(at);
  const plot = page.getByRole("button", { name: /Pin reading/u }).first();
  await plot.press("End");
  await plot.dispatchEvent("pointerdown", { pointerType: "touch" });
  await plot.dispatchEvent("pointercancel", { pointerType: "touch" });
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("output")).toHaveText(
    `${at} pin changes=0 events=`
  );
  await plot.dispatchEvent("click", { detail: 0 });
  await expect(page.locator("output")).toHaveText(
    `${at} pin changes=0 events=t0900`
  );
});

test("a refresh or host replacement cannot revive an old preview or press", async ({
  page
}) => {
  await page.goto("/tests/form.html?weather");
  const version = page.getByLabel("Document", { exact: true });
  const selector = page.getByLabel("Instant");
  await version.selectOption("compare");
  const pin = "2026-02-12T15:00:00Z";
  await selector.selectOption(pin);
  const plot = page.getByRole("button", { name: /Pin reading/u }).first();
  const width = await plot.evaluate((el) => el.getBoundingClientRect().width);
  const position = { x: width / 4, y: 80 };
  await plot.hover({ position });
  await expect(plot).toHaveAccessibleName(/Preview.*09:00:00 UTC/u);
  await version.selectOption("shift");
  await expect(plot).toHaveAccessibleName(
    /Pin reading, 2026-02-12 · 15:00:00 UTC/u
  );
  await version.selectOption("compare");
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await plot.press("Home");
  await page.keyboard.down("Space");
  await selector.selectOption("2026-02-12T06:00:00Z");
  await page.keyboard.up("Space");
  await expect(plot).toHaveAccessibleName(/06:00:00 UTC/u);
  await plot.hover({ position: { ...position, x: width * 0.75 } });
  await page.mouse.down();
  await selector.selectOption(at);
  await page.mouse.up();
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("output")).toHaveText(
    `${at} pin changes=0 events=`
  );
  await plot.press("End");
  await version.selectOption("shift");
  await expect(plot).toHaveAttribute("aria-pressed", "false");
  await expect(plot).not.toHaveAccessibleName(/Preview/u);
  await version.selectOption("replace");
  await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
  await expect(plot).toHaveAttribute("aria-pressed", "false");
});

test("a new controlled pin cancels a pending sparkline click", async ({
  page
}) => {
  await page.goto("/tests/form.html?weather");
  await page.getByLabel("Document", { exact: true }).selectOption("compact");
  const selector = page.getByLabel("Instant");
  await selector.selectOption(at);
  const plots = page.getByRole("button", { name: /Pin reading/u });
  const line = plots.first().locator("svg[aria-hidden]").last();
  await line.hover();
  await page.mouse.down();
  const next = "2026-02-12T06:00:00Z";
  await selector.selectOption(next);
  await page.mouse.up();
  await expect(page.locator("output")).toHaveText(
    `${next} pin changes=0 events=`
  );
  await expect(plots.first()).toHaveAccessibleName(/Pinned .*06:00:00 UTC/u);
  await expect(plots.last()).toHaveAccessibleName(/18:00:00 UTC/u);
});

test("a fractional pointer position pins the previewed instant", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tests/form.html?weather");
  const plot = page.getByRole("button", { name: /Pin reading/u }).first();
  const bounds = await plot.evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();
    return { x, y, width };
  });
  await page.mouse.move(bounds.x + bounds.width / 24 + 0.4, bounds.y + 25);
  const selector = page.getByLabel("Instant");
  const preview = await selector.inputValue();
  await page.mouse.down();
  await page.mouse.up();
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(selector).toHaveValue(preview);
  await expect(page.locator("output")).toContainText("pin changes=2 events=t");
});

for (const { press, down, up } of [
  {
    press: "Space",
    down: async (page: Page) => {
      await page.keyboard.down("Space");
    },
    up: async (page: Page, plot: Locator) => {
      await expect(plot).toBeFocused();
      await page.keyboard.up("Space");
    }
  },
  {
    press: "pointer",
    down: async (page: Page, plot: Locator) => {
      const width = await plot.evaluate(
        (el) => el.getBoundingClientRect().width
      );
      await plot.hover({ position: { x: width / 4, y: 60 } });
      await page.mouse.down();
    },
    up: async (page: Page) => {
      await page.mouse.up();
    }
  }
]) {
  test(`refresh during ${press} cannot pin a replacement instant`, async ({
    page
  }) => {
    await page.goto("/tests/form.html?weather");
    const selector = page.getByLabel("Instant");
    await selector.selectOption(at);
    const version = page.getByLabel("Document", { exact: true });
    const plot = page
      .getByRole("region", { name: node.title })
      .getByRole("button", { name: /Pin reading/u });
    await version.selectOption("reorder");
    await expect(page.getByRole("region", { name: "Updated" })).toContainText(
      "09:00:00 UTC"
    );
    await version.selectOption("initial");
    await plot.focus();
    await down(page, plot);
    await version.selectOption("shift");
    await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
    await up(page, plot);
    await expect(plot).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("output")).toHaveText(
      `${at} pin changes=0 events=`
    );
    await version.selectOption("replace");
    await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
    await plot.press("Home");
    await expect(plot).toHaveAccessibleName(/06:00:00 UTC/u);
    await expect(page.locator("output")).toHaveText(
      `${at} pin changes=0 events=`
    );
  });
}

test.describe("Touch selection", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a repeat tap emits another event without echoing the cursor", async ({
    page
  }) => {
    await page.goto("/tests/form.html?weather");
    const plot = page.getByRole("button", { name: /Pin reading/u }).first();
    const width = await plot.evaluate((el) => el.getBoundingClientRect().width);
    const position = { x: width * 0.75, y: 60 };
    await plot.tap({ position });
    await plot.tap({ position });
    await expect(page.locator("output")).toHaveText(
      "2026-02-12T15:00:00Z pin changes=1 events=t1500,t1500"
    );
    await page.getByRole("button", { name: "Unpin" }).tap();
    await expect(page.locator("output")).toHaveText(
      "clear changes=2 events=t1500,t1500"
    );
  });
});

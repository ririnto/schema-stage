import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const openGallery = async (page: Page) => {
  await page.goto("/apps/catalog/#form");
  const gallery = page.locator("#preview");
  await expect(gallery.getByRole("form")).toHaveCount(9);
  const composition = page.locator("#form-composition");
  await expect(composition.getByRole("form")).toBeVisible();
  return { gallery, composition };
};

test.describe("Desktop component reference", () => {
  test.use({
    viewport: { width: 1536, height: 1024 },
    locale: "en-US",
    colorScheme: "light"
  });

  test("renders distinct live states and keyboard validation alongside the composed form", async ({
    page
  }, info) => {
    const { gallery, composition } = await openGallery(page);
    const text = gallery.getByRole("form", { name: "Text input" });
    const code = text.getByRole("textbox", { name: /Project code/u });
    await expect(code).toHaveAttribute("aria-invalid", "false");
    await expect(text.getByRole("textbox", { name: "Filled" })).toHaveValue(
      "Schema Stage"
    );
    await expect(
      text.getByRole("textbox", { name: "Disabled" })
    ).toBeDisabled();
    await code.fill("@!");
    await text.getByRole("button", { name: "Check" }).press("Enter");
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(code).toHaveAccessibleErrorMessage("Enter a valid value.");

    const textarea = gallery.getByRole("form", { name: "Textarea" });
    const short = textarea.getByRole("textbox", { name: /Empty/u });
    await short.fill("Short");
    await textarea.getByRole("button", { name: "Check" }).click();
    await expect(short).toHaveAccessibleErrorMessage(
      "Enter at least 10 characters."
    );

    const number = gallery.getByRole("form", { name: "Number input" });
    const outOfRange = number.getByRole("spinbutton", { name: /Empty/u });
    await outOfRange.fill("-1");
    await number.getByRole("button", { name: "Check" }).click();
    await expect(outOfRange).toHaveAttribute("aria-invalid", "true");
    await expect(
      number.getByRole("spinbutton", { name: "Filled" })
    ).toHaveValue("42");

    const checkbox = gallery.getByRole("form", { name: "Checkbox" });
    await checkbox.getByRole("button", { name: "Check" }).click();
    await expect(
      checkbox.getByRole("checkbox", { name: /Accept terms/u })
    ).toHaveAccessibleErrorMessage("Check this box to confirm.");
    await expect(
      checkbox.getByRole("checkbox", { name: "Unavailable option" })
    ).toBeDisabled();

    const select = gallery.getByRole("form", { name: "Single select" });
    await expect(select.getByRole("combobox", { name: "Filled" })).toHaveValue(
      "standard"
    );
    await expect(
      select.getByRole("combobox", { name: "Disabled" })
    ).toBeDisabled();
    const multi = gallery.getByRole("form", { name: "Multiple choices" });
    await expect(
      multi.getByRole("checkbox", { name: "Analytics" })
    ).toBeChecked();
    await multi.getByRole("checkbox", { name: "Planning" }).uncheck();
    await expect(multi.getByText("Choose at least 2 options.")).toBeVisible();

    const datetime = gallery.getByRole("form", { name: "Date and time" });
    await expect(
      datetime.locator('input[type="datetime-local"]').last()
    ).toHaveValue("2027-01-05T09:00");
    const cond = gallery.getByRole("form", { name: "Conditional fields" });
    await expect(
      cond.getByRole("textbox", { name: /API endpoint/u })
    ).toHaveCount(0);
    await cond
      .getByRole("checkbox", { name: "Enable advanced settings" })
      .check();
    await expect(
      cond.getByRole("textbox", { name: /API endpoint/u })
    ).toBeVisible();

    const project = composition.getByRole("form", { name: "Project request" });
    const advanced = project.getByRole("checkbox", {
      name: "Enable advanced settings"
    });
    await expect(advanced).not.toBeChecked();
    await advanced.check();
    await project
      .getByRole("combobox", { name: /Region/u })
      .selectOption("global");
    await project.getByRole("button", { name: "Submit request" }).click();
    const output = page.getByRole("status", { name: "Last stage event" });
    await expect(output).toContainText('"event": "request-project"');
    await expect(output).toContainText('"region": "global"');
    await composition
      .getByText("Composed form schema", { exact: true })
      .click();
    await expect(composition.locator("pre")).toContainText(
      '"id": "composed-project-form"'
    );

    await code.focus();
    expect(
      await code.evaluate((input) => getComputedStyle(input).outlineStyle)
    ).not.toBe("none");
    const layout = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      pane: document.querySelector("#form-composition")?.getBoundingClientRect()
        .width,
      source: document
        .querySelector("#form-composition pre")
        ?.getBoundingClientRect().width
    }));
    expect(layout.width, JSON.stringify(layout)).toBeLessThanOrEqual(1536);
    const first = await text.boundingBox();
    const second = await textarea.boundingBox();
    const third = await number.boundingBox();
    expect(first?.y).toBe(second?.y);
    expect(first?.y).toBe(third?.y);
    await page.screenshot({
      path: info.outputPath("form-gallery-desktop.png"),
      fullPage: true,
      animations: "disabled"
    });

    await project.getByRole("button", { name: "Reset" }).click();
    await expect(advanced).not.toBeChecked();
    await expect(
      project.getByRole("combobox", { name: /Region/u })
    ).toHaveCount(0);
    await code.fill("alpha-01");
    await text.getByRole("button", { name: "Check" }).click();
    await expect(output).toContainText('"source": "text-controls"');
    await expect(output).not.toContainText("textDisabled");
    await expect(code).toHaveAttribute("aria-invalid", "false");
    await page.getByLabel("Variant").selectOption({ label: "Scalar controls" });
    await expect(composition).toHaveCount(0);
    await expect(page.locator("schema-stage")).toHaveCount(1);
  });
});

test.describe("Tablet component reference", () => {
  test.use({
    viewport: { width: 1024, height: 900 },
    locale: "en-US",
    colorScheme: "light"
  });

  test("flows multiple live specimen cards with a stacked composition and no clipping", async ({
    page
  }, info) => {
    const { gallery, composition } = await openGallery(page);
    const first = gallery.getByRole("form", { name: "Text input" });
    const second = gallery.getByRole("form", { name: "Textarea" });
    const firstBox = await first.boundingBox();
    const secondBox = await second.boundingBox();
    const compositionBox = await composition.boundingBox();
    expect(secondBox?.y).toBe(firstBox?.y);
    expect(compositionBox?.y).toBeGreaterThan(firstBox?.y ?? 0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(1024);
    await page.screenshot({
      path: info.outputPath("form-gallery-tablet.png"),
      fullPage: true,
      animations: "disabled"
    });
  });
});

test.describe("Korean compact component reference", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    locale: "ko-KR",
    colorScheme: "dark"
  });

  test("uses actual localized controls in one column with no overflow", async ({
    page
  }, info) => {
    const { gallery, composition } = await openGallery(page);
    await expect(page.getByRole("combobox", { name: "변형" })).toHaveValue(
      "입력 상태"
    );
    const first = gallery.getByRole("form", { name: "텍스트 입력" });
    const second = gallery.getByRole("form", { name: "여러 줄 텍스트" });
    const firstBox = await first.boundingBox();
    const secondBox = await second.boundingBox();
    expect(secondBox?.y).toBeGreaterThan(firstBox?.y ?? 0);
    await expect(first.getByRole("textbox", { name: "비활성" })).toBeDisabled();
    await first.getByRole("button", { name: "확인" }).click();
    await expect(
      first.getByRole("textbox", { name: /프로젝트 코드/u })
    ).toHaveAttribute("aria-invalid", "true");
    await expect(
      composition.getByRole("form", { name: "프로젝트 요청" })
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: info.outputPath("form-gallery-mobile.png"),
      fullPage: true,
      animations: "disabled"
    });
  });
});

import { expect, test } from "@playwright/test";

test("upgrades a DOM consumer, holds keyboard focus across updates and isolates instances", async ({
  page
}) => {
  await page.goto("/tests/native.html");

  const first = page.locator("#first");
  const second = page.locator("#second");
  const cell = first.getByRole("button", { name: /^A1/u });
  await expect(
    first.getByRole("heading", { name: "Signal atlas" })
  ).toBeVisible();
  await expect(second.getByRole("alert")).toHaveText(
    "이 문서를 표시할 수 없습니다."
  );
  await cell.focus();
  await cell.press("Space");
  await expect(cell).toBeFocused();
  await expect(first.getByText("A1", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("status", { name: "Stage event" })).toHaveText(
    JSON.stringify({
      type: "select",
      event: "select-cell",
      source: "readings",
      cell: "A1"
    })
  );
  await expect(second.getByRole("alert")).toHaveCount(1);
});

test("uses a native inline link and revokes navigation when the host replaces the approved destination", async ({
  page
}) => {
  await page.goto("/tests/native.html");

  const inline = page.locator("#inline");
  const link = inline.getByRole("link", { name: "Guide" });
  await expect(link).toHaveAttribute(
    "href",
    new URL("/guide", page.url()).href
  );
  await page.evaluate(() => {
    const stage = document.querySelector<HTMLElementTagNameMap["schema-stage"]>(
      "schema-stage#inline"
    );
    if (stage) {
      stage.options = {
        ...stage.options,
        links: new Map([["guide", { href: "data:text/plain,unsafe" }]])
      };
    }
  });
  await expect(link).toHaveCount(0);
  await expect(inline).toHaveText("Guide");
});

test("formats hostile text as text and reconnects without duplicating interaction events", async ({
  page
}) => {
  await page.goto("/tests/native.html");

  const mount = page.locator("#first");
  await expect(
    mount.getByRole("heading", { name: "Signal atlas" })
  ).toBeVisible();
  await page.evaluate(() => {
    const stage =
      document.querySelector<HTMLElementTagNameMap["schema-stage"]>(
        "schema-stage#first"
      );
    const example = stage?.document;
    if (!stage || typeof example !== "object" || example === null) {
      throw new Error("Missing stage document.");
    }
    const parent = stage.parentElement;
    stage.remove();
    parent?.prepend(stage);
    stage.document = {
      ...example,
      layout: [
        {
          type: "text",
          id: "title",
          variant: "title",
          value: "<img src=x onerror=alert(1)>"
        },
        {
          type: "button",
          id: "reset",
          event: "reset",
          label: "Reset selection"
        }
      ]
    };
  });
  await expect(mount.getByRole("heading")).toHaveText(
    "<img src=x onerror=alert(1)>"
  );
  await expect(mount.getByRole("img")).toHaveCount(0);
  await mount.getByRole("button", { name: "Reset selection" }).click();
  await expect(page.getByRole("status", { name: "Stage event" })).toContainText(
    '"event":"reset"'
  );
  await expect(
    page.getByRole("status", { name: "Stage event" })
  ).toHaveAttribute("data-interactions", "1");
});

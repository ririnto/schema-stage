import { expect, test } from "@playwright/test";

test("validates carton edits and updates the selected shipment through the demo host", async ({
  page
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Shipments" }).click();
  const table = page.getByRole("table", { name: "Outbound shipments" });
  const dispatched = table.getByRole("row").filter({ hasText: "SH-51001" });
  const waiting = table.getByRole("row").filter({ hasText: "SH-51003" });
  await expect(dispatched.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await waiting.getByRole("button", { name: "Inspect" }).click();

  const edit = waiting.getByRole("button", { name: "Edit" });
  await edit.press("Enter");
  const dialog = page.getByRole("dialog", { name: /SH-51003/u });
  const cartons = dialog.getByRole("spinbutton", { name: "Cartons" });
  await expect(cartons).toHaveValue("39");
  await cartons.fill("501");
  await dialog.getByRole("button", { name: "Save cartons" }).click();
  await expect(cartons).toBeFocused();
  await expect(dialog).toBeVisible();
  await cartons.fill("84");
  await dialog.getByRole("button", { name: "Save cartons" }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(
    waiting.getByRole("cell", { name: "84", exact: true })
  ).toBeVisible();
  await expect(
    waiting.getByRole("button", { name: "Inspect" })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(edit).toBeFocused();
  await expect(
    page.getByText("Updated carton count for SH-51003.")
  ).toBeVisible();

  await edit.press("Enter");
  await expect(cartons).toHaveValue("84");
  await cartons.fill("127");
  await cartons.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    waiting.getByRole("cell", { name: "84", exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Records" }).click();
  await page.getByRole("button", { name: "Shipments" }).click();
  await expect(
    waiting.getByRole("cell", { name: "84", exact: true })
  ).toBeVisible();
});

test.describe("Korean mobile shipment editor", () => {
  test.use({
    colorScheme: "dark",
    hasTouch: true,
    locale: "ko-KR",
    viewport: { width: 390, height: 844 }
  });

  test("reaches an authorized row action and cancels in a localized dialog", async ({
    page
  }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "배송", exact: true }).tap();
    await page.getByRole("searchbox", { name: "행 필터" }).fill("SH-51003");
    const table = page.getByRole("table", { name: "출고 배송" });
    await table.getByRole("button", { name: "수정", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: /배송 수정/u });
    await expect(
      dialog.getByRole("spinbutton", { name: "상자 수" })
    ).toHaveValue("39");
    await dialog.getByRole("button", { name: "취소" }).tap();
    await expect(dialog).toBeHidden();
  });
});

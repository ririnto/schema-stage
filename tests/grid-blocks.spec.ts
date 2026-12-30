import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import type {
  GridBlockRequest,
  GridBlockResponse,
  GridBlockSource,
  SchemaStageElement
} from "../packages/web/src/index.js";

const gallery = async (page: import("@playwright/test").Page) => {
  await page.goto("/apps/catalog/#data-grid");
  await page
    .getByRole("combobox", { name: "Variant" })
    .selectOption({ label: "Host-loaded shipments" });
  await expect(page.locator('tr[data-row="SH-51001"]')).toBeVisible();
};

const deferredHost = async (stage: Locator) => {
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    const pending: {
      request: GridBlockRequest;
      resolve: (response: GridBlockResponse) => void;
    }[] = [];
    const source = (version: string, totalRows: number): GridBlockSource => ({
      version,
      totalRows,
      load: async (request) =>
        // oxlint-disable-next-line promise/avoid-new -- The fixture deliberately controls the host response order.
        await new Promise<GridBlockResponse>((resolve) => {
          const index = pending.length;
          pending.push({ request, resolve });
          element.dataset.requests = String(pending.length);
          element.dataset.latest = JSON.stringify({
            version: request.version,
            offset: request.offset,
            limit: request.limit
          });
          request.signal.addEventListener(
            "abort",
            () => {
              document.body.dataset.aborted = String(index);
            },
            { once: true }
          );
        })
    });
    const replace = (version: string, totalRows: number) => {
      element.options = {
        ...element.options,
        gridBlocks: {
          documentId: "shipments-blocks",
          tables: new Map([["outbound", source(version, totalRows)]])
        }
      };
    };
    element.addEventListener("test-source-version", () => {
      replace(
        element.dataset.version ?? "v2",
        Number(element.dataset.total ?? "21")
      );
    });
    element.addEventListener("test-source-complete", () => {
      const index = Number(element.dataset.complete);
      if (
        !Number.isSafeInteger(index) ||
        index < 0 ||
        index >= pending.length
      ) {
        throw new Error("Missing pending response");
      }
      const { request, resolve } = pending[index];
      resolve({
        version:
          element.dataset.wrong === "true" ? "wrong-version" : request.version,
        offset: request.offset,
        rows: Array.from({ length: request.limit }, (_, i) => {
          const id = `row-${request.version}-${request.offset + i}`;
          return {
            id,
            cells: [
              { value: id },
              { value: "Ready" },
              { value: "Depot" },
              { value: "Hub" },
              { value: 1 }
            ],
            actions: [{ label: "Inspect", event: "inspect-shipment" }]
          };
        })
      });
    });
    replace("v1", 100);
  });
};

const complete = async (stage: Locator, index: number, wrong = false) => {
  await stage.evaluate(
    (node, { index: requestIndex, wrong: wrongVersion }) => {
      if (node instanceof HTMLElement) {
        node.dataset.complete = String(requestIndex);
        node.dataset.wrong = String(wrongVersion);
        node.dispatchEvent(new Event("test-source-complete"));
      }
    },
    { index, wrong }
  );
};

test("renders real host pages with absolute identities and no partial local query or clipboard", async ({
  page
}) => {
  await gallery(page);
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  await expect(grid).toHaveAttribute("aria-rowcount", "641");
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveAttribute(
    "aria-rowindex",
    "2"
  );
  await expect(
    page.getByRole("searchbox", { name: "Filter rows" })
  ).toHaveCount(0);
  await expect(grid.getByRole("button", { name: "Cartons" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Copy selection" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Next page" }).press("Enter");
  await expect(grid.locator('tr[data-row="SH-51021"]')).toHaveAttribute(
    "aria-rowindex",
    "22"
  );
  await expect(grid.locator('tr[data-row="SH-51001"]')).toHaveCount(0);
  await grid
    .locator('tr[data-row="SH-51021"]')
    .getByRole("button", { name: "Inspect" })
    .press("Enter");
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toContainText('"row": "SH-51021"');
});

test("aborts stale pages, clamps a changed source and retries only the current version", async ({
  page
}) => {
  await gallery(page);
  const stage = page.locator("schema-stage");
  await deferredHost(stage);
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  const next = page.getByRole("button", { name: "Next page" });
  await expect(stage).toHaveAttribute("data-requests", "1");
  await expect(grid).toHaveAttribute("aria-busy", "true");
  await expect(grid.locator("tr[data-row]")).toHaveCount(0);
  await next.press("Enter");
  await expect(stage).toHaveAttribute("data-requests", "2");
  await expect(page.locator("body")).toHaveAttribute("data-aborted", "0");
  await complete(stage, 0);
  await expect(grid).toHaveAttribute("aria-busy", "true");
  await expect(grid.locator("tr[data-row]")).toHaveCount(0);
  await complete(stage, 1);
  await expect(grid.locator('tr[data-row="row-v1-20"]')).toHaveAttribute(
    "aria-rowindex",
    "22"
  );
  await expect(grid.locator('tr[data-row="row-v1-0"]')).toHaveCount(0);
  await next.press("Enter");
  await expect(stage).toHaveAttribute("data-requests", "3");
  await stage.evaluate((node) => {
    if (node instanceof HTMLElement) {
      node.dataset.version = "v2";
      node.dataset.total = "21";
      node.dispatchEvent(new Event("test-source-version"));
    }
  });
  await expect(stage).toHaveAttribute("data-requests", "4");
  await expect(page.locator("body")).toHaveAttribute("data-aborted", "2");
  await expect(stage).toHaveAttribute(
    "data-latest",
    '{"version":"v2","offset":20,"limit":1}'
  );
  await expect(grid).toHaveAttribute("aria-rowcount", "22");
  await complete(stage, 2);
  await expect(grid.locator("tr[data-row]")).toHaveCount(0);
  await complete(stage, 3, true);
  await expect(page.getByRole("alert")).toHaveText(
    "Source rows could not be loaded."
  );
  await expect(grid.locator("tr[data-row]")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry loading" }).press("Enter");
  await expect(
    page.getByRole("region", { name: "Outbound shipments" })
  ).toBeFocused();
  await expect(stage).toHaveAttribute("data-requests", "5");
  await complete(stage, 4);
  await expect(grid.locator('tr[data-row="row-v2-20"]')).toHaveAttribute(
    "aria-rowindex",
    "22"
  );
  await expect(grid.locator("tr[data-row]")).toHaveCount(1);
  await expect(next).toHaveAttribute("aria-disabled", "true");
});

test("revokes old request ownership before a stale row action or detached response can appear", async ({
  page
}) => {
  await gallery(page);
  const stage = page.locator("schema-stage");
  await deferredHost(stage);
  await expect(stage).toHaveAttribute("data-requests", "1");
  await complete(stage, 0);
  const grid = page.getByRole("table", { name: "Outbound shipments" });
  await expect(grid.locator('tr[data-row="row-v1-0"]')).toBeVisible();
  await stage.evaluate((node) => {
    const element = node.closest<SchemaStageElement>("schema-stage");
    if (!element) {
      throw new Error("Missing grid host");
    }
    const action = element.querySelector<HTMLButtonElement>(
      'tr[data-row="row-v1-0"] button'
    );
    element.options = { ...element.options, gridBlocks: undefined };
    action?.click();
  });
  await expect(
    page.getByRole("status", { name: "Last stage event" })
  ).toBeEmpty();
  await expect(
    page.getByRole("searchbox", { name: "Filter rows" })
  ).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-aborted", "0");
  await stage.evaluate((node) => {
    if (node instanceof HTMLElement) {
      node.dataset.version = "v2";
      node.dataset.total = "100";
      node.dispatchEvent(new Event("test-source-version"));
    }
  });
  await expect(stage).toHaveAttribute("data-requests", "2");
  await stage.evaluate((node) => {
    node.remove();
  });
  await expect(page.locator("body")).toHaveAttribute("data-aborted", "1");
});

test("does not accept stale page or retry gestures after a synchronous host replacement", async ({
  page
}) => {
  await gallery(page);
  const stage = page.locator("schema-stage");
  await deferredHost(stage);
  await expect(stage).toHaveAttribute("data-requests", "1");
  await complete(stage, 0, true);
  await expect(page.getByRole("alert")).toHaveText(
    "Source rows could not be loaded."
  );
  await stage.evaluate((node) => {
    if (node instanceof HTMLElement) {
      const oldNext = node.querySelector<HTMLButtonElement>(
        ".stage-data-pages button:last-child"
      );
      node.dataset.version = "v2";
      node.dataset.total = "100";
      node.dispatchEvent(new Event("test-source-version"));
      oldNext?.click();
    }
  });
  await expect(stage).toHaveAttribute("data-requests", "2");
  await expect(stage).toHaveAttribute(
    "data-latest",
    '{"version":"v2","offset":0,"limit":20}'
  );
  await complete(stage, 1, true);
  const retry = page.getByRole("button", { name: "Retry loading" });
  await expect(retry).toBeVisible();
  const next = page.getByRole("button", { name: "Next page" });
  await next.focus();
  await stage.evaluate((node) => {
    if (node instanceof HTMLElement) {
      const oldRetry = node.querySelector<HTMLButtonElement>(
        ".stage-data-count button"
      );
      node.dataset.version = "v3";
      node.dataset.total = "100";
      node.dispatchEvent(new Event("test-source-version"));
      oldRetry?.click();
    }
  });
  await expect(next).toBeFocused();
  await expect(stage).toHaveAttribute("data-requests", "3");
  await expect(stage).toHaveAttribute(
    "data-latest",
    '{"version":"v3","offset":0,"limit":20}'
  );
});

test.describe("Korean compact source blocks", () => {
  test.use({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark"
  });

  test("retains real row positions and localized paging without page overflow", async ({
    page
  }) => {
    await page.goto("/apps/catalog/#data-grid");
    await page
      .getByRole("combobox", { name: "변형" })
      .selectOption({ label: "호스트에서 불러오는 출고" });
    await expect(page.locator('tr[data-row="SH-51001"]')).toHaveAttribute(
      "aria-rowindex",
      "2"
    );
    await page.getByRole("button", { name: "다음 페이지" }).press("Enter");
    await expect(page.locator('tr[data-row="SH-51021"]')).toHaveAttribute(
      "aria-rowindex",
      "22"
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  });
});

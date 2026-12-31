import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import { parse } from "csv-parse/sync";
import { unzipSync, strFromU8 } from "fflate";
import { version as reactVersion } from "react";
import { version as vueVersion } from "vue";

import { archivePath, packages, version } from "../.github/scripts/archive.ts";

test.use({
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  }
});

let script: string;
let stylesheet: string;

test.beforeAll(() => {
  test.setTimeout(60_000);
  using project = mkdtempDisposableSync(
    path.join(tmpdir(), "stage-consumers-")
  );
  const cwd = project.path;
  execFileSync("pnpm", [
    ...packages.flatMap(({ name }) => ["--filter", name]),
    "pack",
    "--pack-destination",
    cwd
  ]);
  const archives = Object.fromEntries(
    packages.map(({ name }) => [
      name,
      `file:./${path.basename(archivePath(name, version))}`
    ])
  );
  writeFileSync(
    path.join(cwd, "package.json"),
    JSON.stringify({
      type: "module",
      private: true,
      dependencies: {
        ...archives,
        react: reactVersion,
        "react-dom": reactVersion,
        "@types/react": reactVersion.split(".")[0],
        "@types/react-dom": reactVersion.split(".")[0],
        vue: vueVersion
      }
    })
  );
  writeFileSync(
    path.join(cwd, "pnpm-workspace.yaml"),
    `overrides:\n${Object.entries(archives)
      .map(([name, archive]) => `  "${name}": "${archive}"`)
      .join("\n")}\n`
  );
  execFileSync("pnpm", ["install", "--prefer-offline", "--ignore-scripts"], {
    cwd
  });
  const example = fileURLToPath(
    new URL("../examples/timeline.json", import.meta.url)
  );
  execFileSync("pnpm", ["exec", "schema-stage", "check", example], { cwd });
  const fixture = "installed.ts";
  copyFileSync(
    new URL("fixtures/installed.ts", import.meta.url),
    path.join(cwd, fixture)
  );
  execFileSync(
    "tsc",
    [
      "--noEmit",
      "--strict",
      "--module",
      "nodenext",
      "--noUncheckedSideEffectImports",
      fixture
    ],
    { cwd }
  );
  const viteConfig = path.join(cwd, "vite.config.mjs");
  writeFileSync(
    viteConfig,
    `export default {
      define: { "process.env.NODE_ENV": '"production"' },
      build: {
        lib: { entry: "./installed.ts", name: "StageConsumers", formats: ["iife"], fileName: () => "consumer.js", cssFileName: "consumer" }
      }
    };`
  );
  execFileSync("pnpm", [
    "exec",
    "vite",
    "build",
    cwd,
    "--config",
    viteConfig,
    "--logLevel",
    "error"
  ]);
  script = readFileSync(path.join(cwd, "dist/consumer.js"), "utf-8");
  stylesheet = readFileSync(path.join(cwd, "dist/consumer.css"), "utf-8");
});

test.beforeEach(async ({ page }) => {
  const url = "http://127.0.0.1:4173/installed-consumer";
  await page.route(url, async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: "<title>Installed consumers</title>"
    });
  });
  await page.goto(url);
  await page.setContent(`<!doctype html>
      <section id="dom" aria-label="DOM consumer"><div></div><output></output></section>
      <section id="react" aria-label="React consumer"><div></div><output></output></section>
      <section id="vue" aria-label="Vue consumer"><div></div><output></output></section>
      <button type="button" id="switch">Switch Vue document</button>
      <button type="button" id="restore">Restore Vue document</button>
      <button type="button" id="unmount">Unmount Vue</button>
      <button type="button" id="group-grid">Group Vue records</button>
      <button type="button" id="pivot-grid">Pivot Vue records</button>
      <button type="button" id="range-grid">Select Vue stock ranges</button>
      <button type="button" id="tree-grid">Show Vue stock hierarchy</button>
      <button type="button" id="dom-topology">Select DOM topology</button>
      <button type="button" id="dom-accelerated-topology">Select accelerated DOM topology</button>
      <button type="button" id="vue-topology">Select Vue topology</button>
      <button type="button" id="vue-timeline">Select Vue timeline interval</button>
      <button type="button" id="vue-blocks">Select Vue source blocks</button>
      <button type="button" id="dom-scatter">Select DOM scatter</button>
      <button type="button" id="vue-scatter">Select Vue scatter</button>
      <button type="button" id="vue-acceleration">Toggle Vue hardware acceleration</button>
      <button type="button" id="vue-heatmap">Select Vue heatmap</button>`);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addStyleTag({ content: stylesheet });
  await page.addScriptTag({ content: script });
  expect(pageErrors).toEqual([]);
});

test("submits installed DOM, React and Vue forms and releases slots during navigation", async ({
  page
}) => {
  const submit = async (host: string) => {
    const section = page.getByRole("region", { name: host });
    const subject = section.getByRole("textbox", { name: /Subject/u });
    await expect(subject).toHaveValue("Initial record");
    const subjectBounds = await subject.boundingBox();
    const submitBounds = await section
      .getByRole("button", { name: "Save" })
      .boundingBox();
    expect(subjectBounds?.height).toBeGreaterThanOrEqual(44);
    expect(submitBounds?.height).toBeGreaterThanOrEqual(44);
    await subject.fill(host);
    await subject.press("Enter");
    await expect(section.getByRole("status")).toHaveText(
      JSON.stringify({ subject: host })
    );
  };
  await submit("DOM consumer");
  await submit("React consumer");
  await submit("Vue consumer");

  const vue = page.getByRole("region", { name: "Vue consumer" });
  await vue.getByRole("button", { name: "Inspect" }).click();
  await expect(vue.getByRole("button", { name: "Inspected" })).toBeVisible();
  await page.getByRole("button", { name: "Switch Vue document" }).click();
  await expect(vue.getByText("No inspector")).toBeVisible();
  await expect(vue.getByRole("status")).toHaveAttribute("data-widget", "1");
  await page.getByRole("button", { name: "Restore Vue document" }).click();
  await expect(vue.getByRole("button", { name: "Inspect" })).toBeVisible();
  await page.getByRole("button", { name: "Unmount Vue" }).click();
  await expect(vue.getByRole("form")).toHaveCount(0);
  await expect(vue.getByRole("status")).toHaveAttribute("data-widget", "2");
  await expect(
    page.getByRole("region", { name: "React consumer" }).getByRole("form")
  ).toBeVisible();
});

test("groups and filters rows through the installed Vue package", async ({
  page
}) => {
  await page.getByRole("button", { name: "Group Vue records" }).click();
  const table = page.getByRole("table", { name: "Grouped stock" });
  const ready = table.getByRole("button", { name: "Status: Ready" });
  await expect(ready).toHaveAccessibleDescription(
    "2 rows · Quantity total: 12"
  );
  await ready.press("Enter");
  await expect(ready).toHaveAttribute("aria-expanded", "true");
  await expect(
    table.getByRole("cell", { name: "8", exact: true })
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("8");
  await expect(ready).toHaveAccessibleDescription("1 row · Quantity total: 8");
  await expect(table.getByRole("cell", { name: "4", exact: true })).toHaveCount(
    0
  );
});

test("pivots filtered stock through the installed Vue package", async ({
  page
}) => {
  await page.getByRole("button", { name: "Pivot Vue records" }).click();
  const table = page.getByRole("table", { name: "Pivoted stock" });
  await expect(
    table.getByRole("columnheader", { name: "4", exact: true })
  ).toBeVisible();
  await expect(
    table.getByRole("row").last().getByRole("cell").last()
  ).toHaveText("15");
  await page.getByRole("searchbox", { name: "Filter rows" }).fill("Ready");
  await expect(table.getByRole("rowheader", { name: "Held" })).toHaveCount(0);
  await expect(
    table.getByRole("row").last().getByRole("cell").last()
  ).toHaveText("12");
});

for (const consumer of ["React", "Vue"]) {
  test(`preserves ID-based cell ranges in the installed ${consumer} consumer`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} stock ranges` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    const ready = grid.getByRole("gridcell", { name: "Ready" }).first();
    await ready.click();
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    const middle = grid.getByRole("gridcell", { name: "8", exact: true });
    await expect(middle).toBeFocused();
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(4);
    await grid.getByRole("button", { name: "Quantity" }).click();
    await expect(middle).toHaveAttribute("aria-selected", "true");
    await expect(grid.getByRole("gridcell", { name: "Held" })).toHaveAttribute(
      "aria-selected",
      "false"
    );
    await host.getByRole("searchbox").fill("Held");
    await expect(grid.getByRole("gridcell", { selected: true })).toHaveCount(0);
    await expect(host.getByText("No cells selected")).toBeVisible();
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`downloads a permission-scoped workbook through the installed ${consumer} consumer`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} stock ranges` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const button = host.getByRole("button", { name: "Export 3 rows (.xlsx)" });
    await expect(button).toBeVisible();
    await host.getByRole("searchbox").fill("Held");
    const pending = page.waitForEvent("download");
    await host.getByRole("button", { name: "Export 1 row (.xlsx)" }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe("counts.xlsx");
    const files = unzipSync(readFileSync(await download.path()));
    expect(strFromU8(files["xl/sharedStrings.xml"])).toContain("<t>Held</t>");
    expect(strFromU8(files["xl/sharedStrings.xml"])).not.toContain(
      "<t>Ready</t>"
    );
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain(
      '<c r="B2"><v>3</v></c>'
    );
    const csvPending = page.waitForEvent("download");
    await host.getByRole("button", { name: "Export 1 row (.csv)" }).click();
    const csv = await csvPending;
    expect(csv.suggestedFilename()).toBe("counts.csv");
    const rows = parse(readFileSync(await csv.path()));
    expect(rows).toHaveLength(2);
    expect(rows[1]?.slice(0, 2)).toEqual(["Held", "3"]);
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`navigates stock hierarchy through the installed ${consumer} consumer`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Show ${consumer} stock hierarchy` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("treegrid", { name: "Stock hierarchy" });
    const root = grid.getByRole("row", { expanded: false });
    await root.focus();
    await page.keyboard.press("ArrowRight");
    await expect(root).toHaveCount(0);
    const held = grid.getByRole("row", { name: "Held 3" });
    await expect(held).toHaveAttribute("aria-level", "2");
    await grid.getByRole("button", { name: "Quantity" }).click();
    await expect(held).toHaveAttribute("aria-posinset", "1");
    await host.getByRole("searchbox", { name: "Filter rows" }).fill("Held");
    const ancestor = grid.getByRole("row", { expanded: true });
    await expect(ancestor).toHaveAttribute("aria-level", "1");
    await expect(grid).toHaveAttribute("aria-rowcount", "3");
    await held.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(ancestor).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(held).toHaveCount(0);
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`copies an authorized range through the installed ${consumer} consumer`, async ({
    page,
    context
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: "http://127.0.0.1:4173"
    });
    await page
      .getByRole("button", { name: `Select ${consumer} stock ranges` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    const cell = grid.getByRole("gridcell", { name: "Ready" }).first();
    await cell.click();
    await page.keyboard.press("Shift+ArrowRight");
    await host.getByRole("button", { name: "Copy selection" }).click();
    await expect(host.getByText("Selection copied.")).toBeVisible();
    expect(
      await page.evaluate(async () => await navigator.clipboard.readText())
    ).toBe("Ready\t4");
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`acknowledges and restores source column widths through installed ${consumer}`, async ({
    page
  }) => {
    const load = page.getByRole("button", {
      name: `Select ${consumer} stock ranges`
    });
    const hierarchy = page.getByRole("button", {
      name: `Show ${consumer} stock hierarchy`
    });
    await load.click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    const handle = grid.getByRole("separator", { name: "Resize Quantity" });
    await expect(handle).toHaveAttribute("aria-valuenow", "144");
    await handle.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuenow", "160");
    await expect(host.locator("output")).toHaveText(
      '{"columnId":"qty","width":160}'
    );
    await expect(handle).toBeFocused();
    await hierarchy.click();
    await expect(host.getByRole("separator")).toHaveCount(0);
    await load.click();
    await expect(handle).toHaveAttribute("aria-valuenow", "160");
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`applies and restores a column order through installed ${consumer}`, async ({
    page
  }) => {
    const load = page.getByRole("button", {
      name: `Select ${consumer} stock ranges`
    });
    await load.click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    await host.getByText("Columns", { exact: true }).click();
    const handle = host.getByRole("button", { name: "Move Quantity" });
    await handle.press("Enter");
    await handle.press("ArrowUp");
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "Status"
    );
    await expect(host.locator("output")).toHaveText("");
    await handle.press("Enter");
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "Quantity"
    );
    await expect(host.locator("output")).toHaveText('["qty","status"]');
    await expect(handle).toBeFocused();
    await page
      .getByRole("button", { name: `Show ${consumer} stock hierarchy` })
      .click();
    await expect(
      host.getByRole("button", { name: "Move Quantity" })
    ).toHaveCount(0);
    await load.click();
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "Quantity"
    );
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`acknowledges source column pins through installed ${consumer}`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} stock ranges` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    await host.getByText("Columns", { exact: true }).click();
    const pin = host.getByRole("button", { name: "Pin Quantity" });
    await pin.press("Space");
    await expect(pin).toBeFocused();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await expect(host.locator("output")).toHaveText('["qty"]');
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "Quantity"
    );
    await pin.press("Enter");
    await expect(host.locator("output")).toHaveText("[]");
    await expect(grid.getByRole("columnheader").first()).toContainText(
      "Status"
    );
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`previews and dispatches literal paste through installed ${consumer}`, async ({
    page,
    context
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: "http://127.0.0.1:4173"
    });
    await page
      .getByRole("button", { name: `Select ${consumer} stock ranges` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    await grid.locator('tr[data-row="a"] td[data-range-column="qty"]').click();
    await page.evaluate(async () => {
      await navigator.clipboard.writeText("19");
    });
    await page.keyboard.press("ControlOrMeta+V");
    await expect(
      host.getByRole("region", { name: "Paste preview" })
    ).toContainText("19");
    await host.getByRole("button", { name: "Apply paste" }).click();
    await expect
      .poll(async () => {
        const output = await host.locator("output").textContent();
        return JSON.parse(output ?? "null") as unknown;
      })
      .toEqual({
        documentId: "range-records",
        tableId: "counts",
        cells: [{ rowId: "a", columnId: "qty", text: "19" }]
      });
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`stores and restores accepted flat grid views through installed ${consumer}`, async ({
    page
  }) => {
    const load = page.getByRole("button", {
      name: `Select ${consumer} stock ranges`
    });
    await load.click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Stock range" });
    const search = host.getByRole("searchbox", { name: "Filter rows" });
    await search.fill("Held");
    await expect(grid.getByRole("gridcell", { name: "Held" })).toBeVisible();
    await expect(grid.getByRole("gridcell", { name: "Ready" })).toHaveCount(0);
    await expect
      .poll(async () => {
        const output = await host.locator("output").textContent();
        return JSON.parse(output ?? "null") as unknown;
      })
      .toEqual({
        documentId: "range-records",
        tableId: "counts",
        view: { query: "Held", hidden: [], density: "comfortable" }
      });
    const density = host.getByRole("combobox", { name: "Density" });
    const rowHeight = async () =>
      await grid
        .locator("tbody tr[data-row]")
        .first()
        .evaluate((row) => row.getBoundingClientRect().height);
    const comfortable = await rowHeight();
    await density.selectOption("compact");
    await expect.poll(rowHeight).toBeLessThan(comfortable);
    await grid.getByRole("button", { name: "Quantity" }).click();
    await expect(
      grid.getByRole("columnheader", { name: "Quantity" })
    ).toHaveAttribute("aria-sort", "ascending");
    await host.getByText("Columns", { exact: true }).click();
    await host.getByRole("checkbox", { name: "Quantity" }).uncheck();
    await expect(
      grid.getByRole("columnheader", { name: "Quantity" })
    ).toHaveCount(0);
    await expect
      .poll(async () => {
        const output = await host.locator("output").textContent();
        return JSON.parse(output ?? "null") as unknown;
      })
      .toEqual({
        documentId: "range-records",
        tableId: "counts",
        view: { query: "Held", hidden: ["qty"], density: "compact" }
      });
    await page
      .getByRole("button", { name: `Show ${consumer} stock hierarchy` })
      .click();
    await expect(
      host.getByRole("treegrid", { name: "Stock hierarchy" })
    ).toBeVisible();
    await load.click();
    await expect(density).toHaveValue("compact");
    await expect.poll(rowHeight).toBeLessThan(comfortable);
    await expect(search).toHaveValue("Held");
    await expect(
      grid.getByRole("columnheader", { name: "Quantity" })
    ).toHaveCount(0);
  });
}

for (const consumer of ["DOM", "React", "Vue"]) {
  test(`mounts installed topology evidence through the ${consumer} host slot`, async ({
    page
  }, info) => {
    await page
      .getByRole("button", { name: `Select ${consumer} topology` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const nodes = host.getByRole("table", { name: "Topology nodes" });
    const graph = host.getByRole("region", { name: "Directed graph" });
    await expect(graph.locator('[data-graph-node="stock"]')).toHaveAttribute(
      "data-selected",
      "true"
    );
    await expect(nodes.getByRole("button", { name: "Stock" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const inspector = host.getByRole("region", { name: "Selection evidence" });
    const graphBounds = await graph.boundingBox();
    const inspectorBounds = await inspector.boundingBox();
    expect(inspectorBounds?.x).toBeGreaterThan(graphBounds?.x ?? 0);
    await host
      .locator(".stage-topology-visual")
      .screenshot({ path: info.outputPath("host-inspection-wide.png") });
    await inspector
      .getByRole("button", { name: "Review selection" })
      .press("Enter");
    await expect(
      inspector.getByRole("button", { name: "Reviewed stock" })
    ).toBeFocused();
    await host.getByRole("button", { name: "Less detail" }).press("Enter");
    await expect(inspector.getByRole("button")).toHaveCount(0);
    await expect(host.locator("output")).toHaveAttribute(
      "data-inspection-released",
      "1"
    );
    await expect(nodes.getByRole("button", { name: "Stock" })).toHaveCount(0);
    await expect(graph.locator('[data-graph-node="stock"]')).toHaveCount(0);
    await expect(host.locator("output")).toHaveText(
      '{"depth":0,"selection":null}'
    );
    const route = host
      .getByRole("table", { name: "Directed connections" })
      .getByRole("button", { name: "Warehouse → Delivery · Configured" });
    await route.press("Space");
    await expect(route).toBeFocused();
    await expect(route).toHaveAttribute("aria-pressed", "true");
    const edge = JSON.stringify(["warehouse", "delivery", "configured"]);
    await expect(
      graph
        .locator(`path[data-graph-edge=${JSON.stringify(edge)}]`)
        .locator("..")
    ).toHaveAttribute("data-selected", "true");
    await expect(
      host.getByRole("region", { name: "Selection evidence" })
    ).toContainText("route");
    await expect(host.locator("output")).toContainText('"members":["route"]');
    await inspector
      .getByRole("button", { name: "Review selection" })
      .press("Enter");
    await expect(
      inspector.getByRole("button", { name: "Reviewed route" })
    ).toBeFocused();
  });
}

test("releases host inspection when the installed Vue topology unmounts", async ({
  page
}) => {
  await page.getByRole("button", { name: "Select Vue topology" }).click();
  const host = page.getByRole("region", { name: "Vue consumer" });
  const inspector = host.getByRole("region", { name: "Selection evidence" });
  await expect(
    inspector.getByRole("button", { name: "Review selection" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Unmount Vue" }).click();
  await expect(inspector).toHaveCount(0);
  await expect(host.locator("output")).toHaveAttribute(
    "data-inspection-released",
    "1"
  );
});

test("uses the installed Web package accelerated topology and shared evidence", async ({
  page
}) => {
  await page
    .getByRole("button", { name: "Select accelerated DOM topology" })
    .click();
  const host = page.getByRole("region", { name: "DOM consumer" });
  const canvas = host.locator(".stage-topology-gpu canvas");
  await expect(canvas).toBeVisible();
  await host.getByRole("button", { name: "Less detail" }).press("Enter");
  const route = host
    .getByRole("table", { name: "Directed connections" })
    .getByRole("button", { name: "Warehouse → Delivery · Configured" });
  await route.press("Enter");
  await expect(route).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => {
      const output = await host.locator("output").textContent();
      return JSON.parse(output ?? "null") as unknown;
    })
    .toMatchObject({
      depth: 0,
      selection: {
        type: "edge",
        edge: { kind: "configured", members: ["route"] }
      }
    });
  await page.getByRole("button", { name: "Select DOM scatter" }).click();
  await expect(canvas).toHaveCount(0);
});

for (const consumer of ["React", "Vue"]) {
  test(`accepts timeline intervals through the installed ${consumer} adapter`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} timeline interval` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const start = host.getByRole("slider", { name: "Range start" });
    await expect(start).toHaveValue("0");
    await start.press("ArrowRight");
    await expect(start).toHaveValue("1");
    await expect(start).toHaveAttribute(
      "aria-valuetext",
      "2026-02-12 · 09:00:00 UTC"
    );
    await expect(host.locator("output")).toContainText(
      '"start":"2026-02-12T09:00:00Z"'
    );
    await expect(host.locator("[data-timeline-range]")).toHaveAttribute(
      "x",
      "50%"
    );
    const clear = host.getByRole("button", { name: "Clear interval" });
    await clear.press("Enter");
    await expect(clear).toBeFocused();
    await expect(host.locator("[data-timeline-range]")).toHaveCount(0);
    await expect(host.locator("output")).toHaveText(
      '{"documentId":"controlled-time","timelineId":"observations","range":null}'
    );
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`loads a complete remote page through the installed ${consumer} adapter`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} source blocks` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("table", { name: "Block stock" });
    await expect(grid).toHaveAttribute("aria-rowcount", "4");
    await expect(grid.locator('tr[data-row="alpha"]')).toHaveAttribute(
      "aria-rowindex",
      "2"
    );
    await host.getByRole("button", { name: "Next page" }).press("Enter");
    await expect(grid.locator('tr[data-row="beta"]')).toHaveAttribute(
      "aria-rowindex",
      "3"
    );
    await expect(grid.locator('tr[data-row="alpha"]')).toHaveCount(0);
    await expect(
      host.getByRole("searchbox", { name: "Filter rows" })
    ).toHaveCount(0);
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`accepts heatmap cell identity through installed ${consumer} adapter`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} heatmap` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const grid = host.getByRole("grid", { name: "Availability" });
    const zero = grid.getByRole("button", {
      name: "North, First, 0 %, Measured"
    });
    const missing = grid.getByRole("button", {
      name: "North, Second, Missing"
    });
    await expect(zero.locator("..")).toHaveAttribute("aria-selected", "true");
    await zero.focus();
    await zero.press("ArrowRight");
    await expect(missing).toBeFocused();
    await missing.press("Enter");
    await expect(host.locator("output")).toHaveText(
      '{"type":"select","event":"inspect-reading","cell":"missing","source":"availability"}'
    );
    await expect(missing.locator("..")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(zero.locator("..")).toHaveAttribute("aria-selected", "false");
    await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
  });
}

for (const consumer of ["DOM", "React", "Vue"]) {
  test(`accepts scatter point identity through installed ${consumer} adapter`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} scatter` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const table = host.getByRole("table", { name: "Exact coordinates" });
    const origin = table.getByRole("button", { name: /Select Origin,/u });
    const negative = table.getByRole("button", { name: /Select Negative,/u });
    await expect(origin).toHaveAttribute("aria-pressed", "true");
    await negative.press("Enter");
    await expect(host.locator("output")).toHaveText(
      '{"type":"point","event":"inspect-point","source":"readings","point":"negative"}'
    );
    await expect(negative).toHaveAttribute("aria-pressed", "true");
    await expect(origin).toHaveAttribute("aria-pressed", "false");
  });
}

for (const consumer of ["React", "Vue"]) {
  test(`switches acceleration through the installed ${consumer} adapter`, async ({
    page
  }) => {
    await page
      .getByRole("button", { name: `Select ${consumer} scatter` })
      .click();
    const host = page.getByRole("region", { name: `${consumer} consumer` });
    const canvas = host.locator(".stage-scatter-gpu canvas");
    const point = host.getByRole("button", { name: /Select Negative,/u });
    const toggle = page.getByRole("button", {
      name: `Toggle ${consumer} hardware acceleration`
    });
    await expect(canvas).toBeVisible();
    await point.press("Enter");
    await toggle.click();
    await expect(canvas).toHaveCount(0);
    await expect(host.locator(".stage-scatter-plot svg")).toBeVisible();
    await expect(point).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(canvas).toBeVisible();
    await expect(point).toHaveAttribute("aria-pressed", "true");
  });
}

test("fits a flat React graph and keeps edge focus after host selection", async ({
  page
}) => {
  await page.setViewportSize({ width: 420, height: 800 });
  await page.getByRole("button", { name: "Show compact graph" }).click();
  const host = page.getByRole("region", { name: "React consumer" });
  const graph = host.getByRole("region", { name: "Directed graph" });
  await expect(host.getByRole("button", { name: "More detail" })).toHaveCount(
    0
  );
  await expect(
    host.getByRole("region", { name: "Selection evidence" })
  ).toHaveCount(0);
  const fit = graph.getByRole("button", { name: "Fit graph" });
  const overflow = async () =>
    await graph.evaluate((el) => el.scrollWidth - el.clientWidth);
  await expect(fit).toBeVisible();
  expect(await overflow()).toBe(0);
  const labels = await graph.locator("svg text:visible").evaluateAll((nodes) =>
    nodes.map((node) => ({
      text: node.textContent,
      height: node.getBoundingClientRect().height
    }))
  );
  expect(labels.map(({ text }) => text)).toEqual([
    "Intake",
    "Storage",
    "Dispatch"
  ]);
  for (const { height } of labels) {
    expect(height).toBeGreaterThanOrEqual(12);
  }
  await fit.press("Space");
  expect(await overflow()).toBeGreaterThan(0);
  await fit.click();
  expect(await overflow()).toBe(0);
  await host.getByText("Graph as tables").press("Enter");
  const route = host.getByRole("button", { name: "Intake → Storage · Route" });
  await route.press("Enter");
  await expect(route).toBeFocused();
  await expect(
    host.getByRole("button", { name: "Storage", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(host.locator("output")).toHaveText("stock");
  await host
    .getByRole("button", { name: "Intake → Storage · Movement" })
    .press("Enter");
  await expect(host.locator("output")).toHaveText("sample");
});

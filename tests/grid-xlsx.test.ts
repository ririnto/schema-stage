import { createDraft, parseStageDocument } from "@schema-stage/core";
import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vitest";

import {
  gridExportRows,
  gridExportCellLimit,
  writeWorkbook
} from "../packages/web/src/grid-export-data.js";

const document = parseStageDocument({
  version: 1,
  id: "workbook",
  events: [],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [{ type: "text", id: "title", value: "Workbook" }]
});
const draft = createDraft(document);
const columns = [{ id: "value", label: "Value", index: 0 }];
const entries = (...values: (string | number | boolean)[]) =>
  values.map((value, index) => ({
    kind: "row",
    row: { id: `row-${index}`, cells: [{ value }] }
  }));

test("validates complete scope, text size and unsupported characters before writing", () => {
  expect(
    gridExportRows(
      entries("=1+1", 0, false, "  padded  ", "한글😀"),
      columns,
      draft
    )
  ).toEqual({
    rows: [["Value"], ["=1+1"], [0], [false], ["  padded  "], ["한글😀"]]
  });
  expect(gridExportRows(entries("A\rB"), columns, draft)).toEqual({
    error: "exportInvalid"
  });
  expect(
    gridExportRows(entries(String.fromCodePoint(0xd8_00)), columns, draft)
  ).toEqual({ error: "exportInvalid" });
  expect(gridExportRows(entries("x".repeat(32_768)), columns, draft)).toEqual({
    error: "exportTooLarge"
  });
  expect(
    gridExportRows(
      entries(...Array.from({ length: 40 }, () => "x".repeat(30_000))),
      columns,
      draft
    )
  ).toEqual({ error: "exportTooLarge" });
  expect(
    gridExportRows(
      entries(...Array.from({ length: gridExportCellLimit }, () => 1)),
      columns,
      draft
    )
  ).toEqual({ error: "exportTooLarge" });
  expect(gridExportRows([{ kind: "group" }], columns, draft)).toEqual({
    error: "exportInvalid"
  });
});

test("exports declared displayed values in visible order, without an omitted column or action metadata", () => {
  const row = {
    id: "row-a",
    cells: [{ value: "hidden" }, { value: false }, { value: 0 }],
    actions: [{ label: "private action", event: "ignored" }]
  };
  expect(
    gridExportRows(
      [{ kind: "row", row }],
      [
        { id: "quantity", label: "Quantity", index: 2 },
        { id: "ready", label: "Ready", index: 1 }
      ],
      draft
    )
  ).toEqual({
    rows: [
      ["Quantity", "Ready"],
      [0, false]
    ]
  });
});

test("real OOXML archive contains literal strings, typed numbers and booleans, no formulas", async () => {
  const blob = await writeWorkbook([
    [
      "=1+1",
      "+42",
      "-12",
      "@SUM(1,2)",
      '<x>&"',
      "_x000D_",
      "  padded  ",
      "한글😀",
      0,
      -12.5,
      false,
      true,
      "",
      undefined
    ]
  ]);
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  const strings = strFromU8(files["xl/sharedStrings.xml"]);
  expect(Object.keys(files)).toContain("[Content_Types].xml");
  expect(strings).toContain("<t>=1+1</t>");
  expect(strings).toContain("<t>+42</t>");
  expect(strings).toContain("<t>-12</t>");
  expect(strings).toContain("<t>@SUM(1,2)</t>");
  expect(strings).toContain('<t>&lt;x&gt;&amp;"</t>');
  expect(strings).toContain("<t>_x005F_x000D_</t>");
  expect(strings).toContain('<t xml:space="preserve">  padded  </t>');
  expect(strings).toContain("<t>한글😀</t>");
  expect(sheet).toMatch(/<c r="A1"[^>]* t="s"><v>0<\/v><\/c>/u);
  expect(sheet).toContain('<c r="I1"><v>0</v></c>');
  expect(sheet).toContain('<c r="J1"><v>-12.5</v></c>');
  expect(sheet).toContain('<c r="K1" t="b"><v>0</v></c>');
  expect(sheet).toContain('<c r="L1" t="b"><v>1</v></c>');
  expect(sheet).not.toContain("<f");
});

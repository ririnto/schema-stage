import {
  createDraft,
  parseStageDocument,
  pivotTableRows
} from "@schema-stage/core";
import schema from "@schema-stage/core/schema.json" with { type: "json" };
import { renderStageMarkup } from "@schema-stage/web/server";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";

import { shipmentPivotDocument } from "../examples/shipments.ts";

const columns = [
  { id: "bucket", label: "Bucket" },
  { id: "category", label: "Category" },
  { id: "value", label: "Value" }
];
const draft = createDraft(shipmentPivotDocument("en", []));
const sum = {
  row: "bucket",
  column: "category",
  summary: { type: "sum", column: "value" }
} as const;
const source = [
  { id: "a", cells: [{ value: 1 }, { value: true }, { value: 5 }] },
  { id: "b", cells: [{ value: "1" }, { value: true }, { value: "8" }] },
  { id: "c", cells: [{ value: 1 }, { value: "true" }, { value: -2 }] },
  { id: "d", cells: [{ value: 1 }, { value: true }, { value: -5 }] },
  { id: "e", cells: [{ value: "1" }, { value: "" }, { value: 7 }] }
];

const numericRow = (value: number, category: string) => ({
  id: category,
  cells: [{ value: "row" }, { value: category }, { value }]
});

describe("typed table pivots", () => {
  it("keeps exact dimension keys and distinguishes sparse, unavailable and zero aggregates", () => {
    const matrix = pivotTableRows(columns, source, sum, draft);
    const [numeric, text] = matrix.rows;
    const [bool, literal, blank] = matrix.columns;
    expect(matrix.rows.map(({ value }) => value)).toEqual([1, "1"]);
    expect(matrix.columns.map(({ value }) => value)).toEqual([
      true,
      "true",
      ""
    ]);
    expect(numeric.cells.get(bool.id)).toBe(0);
    expect(numeric.cells.get(literal.id)).toBe(-2);
    expect(numeric.cells.has(blank.id)).toBe(false);
    expect(text.cells.get(bool.id)).toBeNull();
    expect(text.cells.get(blank.id)).toBe(7);
    expect(matrix.rows.map(({ total }) => total)).toEqual([-2, 7]);
    expect(matrix.columns.map(({ total }) => total)).toEqual([0, -2, 7]);
    expect(matrix.total).toBe(5);
  });

  it("retains dimension IDs and recomputes counts after source rows change", () => {
    const pivot = { ...sum, summary: { type: "count" } } as const;
    const full = pivotTableRows(columns, source, pivot, draft);
    const filtered = pivotTableRows(
      columns,
      [source[1], source[4]],
      pivot,
      draft
    );
    expect(filtered.rows[0].id).toBe(full.rows[1].id);
    expect(filtered.columns[1].id).toBe(full.columns[2].id);
    expect(filtered.rows[0].cells.get(full.columns[0].id)).toBe(1);
    expect(filtered.total).toBe(2);
    expect(pivotTableRows(columns, [], pivot, draft)).toEqual({
      rows: [],
      columns: [],
      total: 0
    });
    expect(pivotTableRows(columns, [], sum, draft)).toEqual({
      rows: [],
      columns: [],
      total: null
    });
  });

  it("computes totals directly in source order and reports overflow as unavailable", () => {
    const ordered = [
      numericRow(1e20, "first"),
      numericRow(-1e20, "other"),
      numericRow(1, "first")
    ];
    const matrix = pivotTableRows(columns, ordered, sum, draft);
    expect(matrix.columns.map(({ total }) => total)).toEqual([1e20, -1e20]);
    expect(matrix.total).toBe(1);
    expect(matrix.rows[0].total).toBe(1);
    expect(
      pivotTableRows(
        columns,
        [
          numericRow(Number.MAX_VALUE, "first"),
          numericRow(Number.MAX_VALUE, "second")
        ],
        sum,
        draft
      ).total
    ).toBeNull();
  });

  it("validates and emits a read-only semantic server table", () => {
    const document = shipmentPivotDocument("en");
    const validate = new Ajv2020({ strict: true }).compile(schema);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document).id).toBe(document.id);
    const markup = renderStageMarkup({ document }, "pivot");
    expect(markup).toContain('scope="row"');
    expect(markup).toContain('scope="col"');
    expect(markup).toContain("Gimpo fulfilment");
    expect(markup).toContain("26191");
    expect(markup).not.toContain("Inspect");
  });

  it.each([
    {
      pivot: { ...sum, row: "unknown" },
      error: "Unknown pivot row column unknown"
    },
    {
      pivot: { ...sum, column: "unknown" },
      error: "Unknown pivot column unknown"
    },
    {
      pivot: { ...sum, column: "bucket" },
      error: "Pivot dimensions must use different columns"
    },
    {
      pivot: { ...sum, summary: { type: "sum", column: "unknown" } },
      error: "Unknown sum column unknown"
    }
  ])("rejects invalid references ($error)", ({ pivot, error }) => {
    expect(() =>
      parseStageDocument({
        ...shipmentPivotDocument("en", []),
        layout: [
          {
            type: "table",
            id: "pivot",
            title: "Pivot",
            columns,
            rows: source,
            dataGrid: { pivot }
          }
        ]
      })
    ).toThrow(error);
  });
});

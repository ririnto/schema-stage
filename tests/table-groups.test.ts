import {
  createDraft,
  groupTableRows,
  parseStageDocument
} from "@schema-stage/core";
import type { StageNode } from "@schema-stage/core";
import { renderStageMarkup } from "@schema-stage/web/server";
import { describe, expect, it } from "vitest";

import { shipmentDocument } from "../examples/shipments.ts";

type Table = Extract<StageNode, { type: "table" }>;

const rows: Table["rows"] = [
  { id: "one", cells: [{ value: 1 }, { value: 0 }] },
  { id: "two", cells: [{ value: "1" }, { value: 7 }] },
  { id: "three", cells: [{ value: false }, { value: "8" }] },
  { id: "four", cells: [{ value: 1 }, { value: -5 }] },
  { id: "five", cells: [{ value: 1 }, { value: "12" }] },
  { id: "six", cells: [{ value: "" }, { value: false }] }
];
const table: Table = {
  type: "table",
  id: "typed",
  title: "Typed rows",
  columns: [
    { id: "key", label: "Key" },
    { id: "quantity", label: "Quantity" }
  ],
  rows
};
const grouping = {
  column: "key",
  summaries: [{ type: "count" }, { type: "sum", column: "quantity" }]
} as const;
const draft = createDraft(shipmentDocument("en", { rows: [] }));

describe("typed table grouping", () => {
  it("uses typed resolved identity, filters before grouping, and never coerces a sum", () => {
    const filtered = rows.filter(({ id }) => id !== "four");
    const result = groupTableRows(
      table.columns,
      filtered,
      { ...grouping, summaries: [...grouping.summaries] },
      draft
    );
    expect(
      result.map(({ value, rows: members, summaries }) => ({
        value,
        rows: members.map(({ id }) => id),
        totals: summaries.map((summary) => summary.value)
      }))
    ).toEqual([
      { value: 1, rows: ["one", "five"], totals: [2, 0] },
      { value: "1", rows: ["two"], totals: [1, 7] },
      { value: false, rows: ["three"], totals: [1, null] },
      { value: "", rows: ["six"], totals: [1, null] }
    ]);
    expect(new Set(result.map(({ id }) => id)).size).toBe(4);
    expect(result[0].rows[0]).toBe(rows[0]);
    expect(
      groupTableRows(
        table.columns,
        [],
        { ...grouping, summaries: [...grouping.summaries] },
        draft
      )
    ).toEqual([]);
  });

  it("treats non-finite sums as unavailable", () => {
    const overflow = [
      { id: "left", cells: [{ value: "large" }, { value: Number.MAX_VALUE }] },
      { id: "right", cells: [{ value: "large" }, { value: Number.MAX_VALUE }] }
    ];
    const [group] = groupTableRows(
      table.columns,
      overflow,
      { ...grouping, summaries: [...grouping.summaries] },
      draft
    );
    expect(group.summaries).toEqual([
      { type: "count", value: 2 },
      { type: "sum", column: "quantity", value: null }
    ]);
  });

  it("renders semantic group headings and original member cells on the server", () => {
    const document = shipmentDocument("en", { grouped: true });
    const markup = renderStageMarkup({ document }, "grouping");
    expect(markup).toMatch(
      /<th scope="rowgroup"[^>]*>\s*Status: Dispatched · \d+ rows · Cartons total: \d+/u
    );
    expect(markup).toContain("SH-51001");
    expect(markup).toContain("SH-51640");
  });

  it("disambiguates typed group names before hydration", () => {
    const markup = renderStageMarkup(
      {
        document: {
          ...shipmentDocument("en", { rows: [] }),
          layout: [{ ...table, dataGrid: { groupBy: grouping } }]
        }
      },
      "grouping"
    );
    expect(markup).toContain("Key: Number 1");
    expect(markup).toContain('Key: Text "1"');
    expect(markup).toContain("Key: Boolean false");
  });

  it.each([
    {
      column: "unknown",
      summaries: [{ type: "count" }],
      error: "Unknown grouping column unknown"
    },
    {
      column: "key",
      summaries: [{ type: "sum", column: "unknown" }],
      error: "Unknown sum column unknown"
    },
    {
      column: "key",
      summaries: [{ type: "count" }, { type: "count" }],
      error: "Duplicate group summary"
    }
  ])(
    "validates group columns and unique summaries ($error)",
    ({ column, summaries, error }) => {
      expect(() =>
        parseStageDocument({
          ...shipmentDocument("en", { rows: [] }),
          layout: [{ ...table, dataGrid: { groupBy: { column, summaries } } }]
        })
      ).toThrow(error);
    }
  );
});

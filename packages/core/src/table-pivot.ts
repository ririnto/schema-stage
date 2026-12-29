import type { DataGridPivot, StageNode } from "./contract.js";
import { resolveValue } from "./state.js";
import type { StageDraft } from "./state.js";
import {
  addSummaryValue,
  summaryValue,
  tableDimension
} from "./table-summary.js";

type Table = Extract<StageNode, { type: "table" }>;
type Value = ReturnType<typeof resolveValue>;
type Category = ReturnType<typeof tableDimension> & { total: number | null };

const positionOf = (
  columns: readonly Table["columns"][number][],
  id: string
) => {
  const index = columns.findIndex((column) => column.id === id);
  if (index === -1) {
    throw new TypeError(`Unknown pivot column ${id}.`);
  }
  return index;
};

const tally = <T extends Category>(
  entries: Map<Value, T>,
  value: Value,
  getEntry: (value: Value) => T,
  amount: Value
) => {
  const entry = entries.get(value) ?? getEntry(value);
  entry.total = addSummaryValue(entry.total, amount);
  entries.set(value, entry);
  return entry;
};

export const pivotTableRows = (
  columns: readonly Table["columns"][number][],
  rows: readonly Table["rows"][number][],
  pivot: DataGridPivot,
  draft: StageDraft
) => {
  if (pivot.row === pivot.column) {
    throw new TypeError("Pivot dimensions must use different columns.");
  }
  const rowIndex = positionOf(columns, pivot.row);
  const columnIndex = positionOf(columns, pivot.column);
  const amountIndex =
    pivot.summary.type === "sum"
      ? positionOf(columns, pivot.summary.column)
      : undefined;
  const rowAxis = new Map<
    Value,
    Category & { cells: Map<string, number | null> }
  >();
  const columnAxis = new Map<Value, Category>();
  let total = amountIndex === undefined ? 0 : null;

  for (const { cells } of rows) {
    const rowKey = resolveValue(draft, cells[rowIndex].value);
    const colKey = resolveValue(draft, cells[columnIndex].value);
    const amount =
      amountIndex === undefined
        ? 1
        : resolveValue(draft, cells[amountIndex].value);
    const row = tally(
      rowAxis,
      rowKey,
      (key) => ({
        ...tableDimension(pivot.row, key),
        total: null,
        cells: new Map()
      }),
      amount
    );
    const column = tally(
      columnAxis,
      colKey,
      (key) => ({
        ...tableDimension(pivot.column, key),
        total: null
      }),
      amount
    );
    row.cells.set(
      column.id,
      addSummaryValue(row.cells.get(column.id) ?? null, amount)
    );
    total = addSummaryValue(total, amount);
  }

  return {
    rows: Array.from(rowAxis.values(), (row) => ({
      ...row,
      total: summaryValue(row.total),
      cells: new Map(
        Array.from(row.cells, ([column, cell]) => [column, summaryValue(cell)])
      )
    })),
    columns: Array.from(columnAxis.values(), (column) => ({
      ...column,
      total: summaryValue(column.total)
    })),
    total: summaryValue(total)
  };
};

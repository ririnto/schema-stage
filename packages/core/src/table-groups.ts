import type { DataGridGrouping, StageNode } from "./contract.js";
import { resolveValue } from "./state.js";
import type { StageDraft } from "./state.js";

type Table = Extract<StageNode, { type: "table" }>;
type Row = Table["rows"][number];
type Value = ReturnType<typeof resolveValue>;

type Summary =
  | { type: "count"; value: number }
  | { type: "sum"; column: string; value: number | null };

const summarize = (
  rows: readonly Row[],
  index: number,
  draft: StageDraft
): number | null => {
  let total = 0;
  let seen = false;
  for (const row of rows) {
    const value = resolveValue(draft, row.cells[index].value);
    if (typeof value === "number") {
      total += value;
      seen = true;
    }
  }
  return seen && Number.isFinite(total) ? total : null;
};

export const groupTableRows = (
  columns: readonly Table["columns"][number][],
  rows: readonly Row[],
  grouping: DataGridGrouping,
  draft: StageDraft
) => {
  const positions = new Map(columns.map(({ id }, index) => [id, index]));
  const column = positions.get(grouping.column);
  if (column === undefined) {
    throw new TypeError(`Unknown grouping column ${grouping.column}.`);
  }
  const groups = new Map<Value, Row[]>();
  for (const row of rows) {
    const key = resolveValue(draft, row.cells[column].value);
    const group = groups.get(key);
    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }
  return Array.from(groups, ([value, members]) => ({
    id: JSON.stringify([grouping.column, value ?? null]),
    value,
    rows: members,
    summaries: grouping.summaries.map((summary): Summary => {
      if (summary.type === "count") {
        return { type: "count", value: members.length };
      }
      const index = positions.get(summary.column);
      if (index === undefined) {
        throw new TypeError(`Unknown sum column ${summary.column}.`);
      }
      return { ...summary, value: summarize(members, index, draft) };
    })
  }));
};

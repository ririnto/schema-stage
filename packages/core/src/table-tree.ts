import type { StageNode } from "./contract.js";

type Row = Extract<StageNode, { type: "table" }>["rows"][number];

/** Index an acyclic forest by parent ID. The undefined key holds root rows. */
export const tableRowChildren = (rows: readonly Row[]) => {
  const ids = new Set(rows.map(({ id }) => id));
  if (ids.size !== rows.length) {
    throw new TypeError("Duplicate row id.");
  }
  const children = new Map<string | undefined, Row[]>();
  for (const row of rows) {
    if (row.parent !== undefined && !ids.has(row.parent)) {
      throw new TypeError(`Unknown parent ${row.parent} for row ${row.id}.`);
    }
    const siblings = children.get(row.parent);
    if (siblings) {
      siblings.push(row);
    } else {
      children.set(row.parent, [row]);
    }
  }
  // Each row has at most one parent, so a row unreachable from a root is in
  // or below a cycle. An iterative walk also handles deeply nested forests.
  const reachable = [...(children.get(undefined) ?? [])];
  for (const row of reachable) {
    for (const child of children.get(row.id) ?? []) {
      reachable.push(child);
    }
  }
  if (reachable.length !== rows.length) {
    throw new TypeError("Data grid row parents contain a cycle.");
  }
  return children;
};

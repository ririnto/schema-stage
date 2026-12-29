import { tableRowChildren } from "@schema-stage/core";
import type { StageNode } from "@schema-stage/core";

type Row = Extract<StageNode, { type: "table" }>["rows"][number];

export interface TreeRow {
  kind: "row";
  row: Row;
  level: number;
  position: number;
  siblings: number;
  expanded?: boolean;
}

export const treeOf = (node: Extract<StageNode, { type: "table" }>) =>
  typeof node.dataGrid === "object" && "tree" in node.dataGrid
    ? node.dataGrid.tree
    : undefined;

const matchingPaths = (
  parents: ReadonlyMap<string, string | undefined>,
  matches: Row[]
) => {
  const included = new Set<string>();
  for (const { id } of matches) {
    let current: string | undefined = id;
    while (current !== undefined && !included.has(current)) {
      included.add(current);
      current = parents.get(current);
    }
  }
  return included;
};

export const treeRows = (
  rows: Row[],
  matches: Row[] | undefined,
  expandByDefault: boolean,
  toggled: ReadonlySet<string>,
  sort: (siblings: Row[]) => Row[]
) => {
  const children = tableRowChildren(rows);
  const parents = new Map(rows.map(({ id, parent }) => [id, parent]));
  const included = matches ? matchingPaths(parents, matches) : undefined;
  const entries: TreeRow[] = [];
  const indices = new Map<string, number>();
  const childrenOf = (id: string | undefined) => {
    const siblings = children.get(id) ?? [];
    return included ? siblings.filter((row) => included.has(row.id)) : siblings;
  };
  const stack: TreeRow[] = [];
  const push = (siblings: Row[], level: number) => {
    const ordered = sort(siblings);
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      stack.push({
        kind: "row",
        row: ordered[index],
        level,
        position: index + 1,
        siblings: ordered.length
      });
    }
  };
  push(childrenOf(undefined), 1);
  while (stack.length > 0) {
    const entry = stack.pop();
    if (!entry) {
      break;
    }
    const members = childrenOf(entry.row.id);
    if (members.length > 0) {
      entry.expanded = expandByDefault !== toggled.has(entry.row.id);
      if (entry.expanded) {
        push(members, entry.level + 1);
      }
    }
    indices.set(entry.row.id, entries.length);
    entries.push(entry);
  }
  return { entries, indices, parents, count: matches?.length ?? rows.length };
};

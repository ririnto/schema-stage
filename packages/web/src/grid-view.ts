export type GridDensity = "compact" | "comfortable" | "spacious";

export const isGridDensity = (value: unknown): value is GridDensity =>
  value === "compact" || value === "comfortable" || value === "spacious";

export interface GridViewState {
  query: string;
  sort?: { column: string; direction: "ascending" | "descending" };
  hidden: readonly string[];
  density?: GridDensity;
}

export interface GridViewChange {
  documentId: string;
  tableId: string;
  view: GridViewState;
}

export interface GridViewPolicy {
  documentId: string;
  tables: ReadonlyMap<string, GridViewState>;
  onChange: (change: GridViewChange) => void;
}

/** Reconcile saved column IDs with the currently declared flat grid. */
export const normalizeGridView = (
  view: GridViewState,
  columns: readonly string[]
): GridViewState => {
  const hiddenIds = new Set(Array.isArray(view.hidden) ? view.hidden : []);
  const hidden = columns.filter((id) => hiddenIds.has(id));
  if (hidden.length === columns.length) {
    hidden.shift();
  }
  const { sort } = view;
  return {
    query: typeof view.query === "string" ? view.query : "",
    sort:
      sort &&
      columns.includes(sort.column) &&
      !hidden.includes(sort.column) &&
      (sort.direction === "ascending" || sort.direction === "descending")
        ? { column: sort.column, direction: sort.direction }
        : undefined,
    hidden,
    ...(isGridDensity(view.density) ? { density: view.density } : {})
  };
};

import type { StageNode } from "@schema-stage/core";

type Row = Extract<StageNode, { type: "table" }>["rows"][number];
type Cell = Row["cells"][number];
export type GridEntry = { kind: "row"; row: Row } | { kind: "group" };

export interface Column {
  id: string;
  index: number;
}

export interface Address {
  row: string;
  column: string;
}

export interface Range {
  active: Address;
  anchor: Address | null;
}

export const same = (left: Address | null | undefined, right: Address) =>
  left?.row === right.row && left.column === right.column;

export const selectableCell = (cell: Cell) =>
  !("event" in cell || "destination" in cell);

const positionMap = (ids: string[]) =>
  new Map(ids.map((id, index) => [id, index]));

const tsvField = (value: string) =>
  /["\t\r\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

export class Projection {
  readonly rows: { row: Row; entryIndex: number }[] = [];
  readonly columns: readonly Column[];
  readonly rowPositions: ReadonlyMap<string, number>;
  readonly columnPositions: ReadonlyMap<string, number>;

  constructor(entries: readonly GridEntry[], columns: readonly Column[]) {
    this.columns = columns;
    for (const [entryIndex, entry] of entries.entries()) {
      if (entry.kind === "row") {
        this.rows.push({ row: entry.row, entryIndex });
      }
    }
    this.rowPositions = positionMap(this.rows.map(({ row }) => row.id));
    this.columnPositions = positionMap(columns.map(({ id }) => id));
  }

  match(rowIndex: number, columnIndex: number): Address | undefined {
    const row = this.rows[rowIndex]?.row;
    const column = this.columns[columnIndex];
    if (
      row !== undefined &&
      column !== undefined &&
      selectableCell(row.cells[column.index])
    ) {
      return { row: row.id, column: column.id };
    }
    return undefined;
  }

  position(address: Address) {
    const row = this.rowPositions.get(address.row);
    const column = this.columnPositions.get(address.column);
    if (row !== undefined && column !== undefined && this.match(row, column)) {
      return { row, column };
    }
    return undefined;
  }

  firstInWindow(start: number, end: number) {
    // Find the first projected leaf in the mounted entry interval.
    let low = 0;
    let high = this.rows.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (this.rows[middle].entryIndex < start) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    for (let row = low; row < this.rows.length; row += 1) {
      if (this.rows[row].entryIndex >= end) {
        break;
      }
      for (let column = 0; column < this.columns.length; column += 1) {
        const cell = this.match(row, column);
        if (cell) {
          return cell;
        }
      }
    }
    return undefined;
  }

  step(
    startRow: number,
    startColumn: number,
    rowStep: number,
    columnStep: number
  ) {
    let row = startRow;
    let column = startColumn;
    while (
      row >= 0 &&
      row < this.rows.length &&
      column >= 0 &&
      column < this.columns.length
    ) {
      const next = this.match(row, column);
      if (next) {
        return next;
      }
      row += rowStep;
      column += columnStep;
    }
    return undefined;
  }

  edge(end: boolean, row?: number) {
    const direction = end ? -1 : 1;
    const column = end ? this.columns.length - 1 : 0;
    if (row !== undefined) {
      return this.step(row, column, 0, direction);
    }
    for (
      let index = end ? this.rows.length - 1 : 0;
      index >= 0 && index < this.rows.length;
      index += direction
    ) {
      const next = this.step(index, column, 0, direction);
      if (next) {
        return next;
      }
    }
    return undefined;
  }

  reconcile(range: Range | null): Range | null {
    if (!range) {
      return null;
    }
    const { active, anchor } = range;
    if (this.position(active)) {
      return anchor && !this.position(anchor)
        ? { active, anchor: active }
        : range;
    }
    return anchor && this.position(anchor) ? { active: anchor, anchor } : null;
  }

  text(range: Range | null, display: (cell: Cell) => string) {
    const bounds = this.bounds(range);
    if (!bounds) {
      return undefined;
    }
    const rows: string[] = [];
    for (let y = bounds.top; y <= bounds.bottom; y += 1) {
      const fields: string[] = [];
      for (let x = bounds.first; x <= bounds.last; x += 1) {
        const cell = this.rows[y].row.cells[this.columns[x].index];
        fields.push(selectableCell(cell) ? tsvField(display(cell)) : "");
      }
      rows.push(fields.join("\t"));
    }
    return rows.join("\n");
  }

  bounds(range: Range | null) {
    const active = range && this.position(range.active);
    const anchor = range?.anchor && this.position(range.anchor);
    if (active && anchor) {
      return {
        top: Math.min(active.row, anchor.row),
        bottom: Math.max(active.row, anchor.row),
        first: Math.min(active.column, anchor.column),
        last: Math.max(active.column, anchor.column)
      };
    }
    return undefined;
  }
}

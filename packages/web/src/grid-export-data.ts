import { resolveValue } from "@schema-stage/core";
import type { StageDraft, StageNode } from "@schema-stage/core";

type Grid = Extract<StageNode, { type: "table" }>;
type Row = Grid["rows"][number];
export type ExportColumn = Grid["columns"][number] & { index: number };
type Cell = string | number | boolean | undefined;
export type GridExportRows = Cell[][];
export type GridExportFormat = "xlsx" | "csv";

export const gridExportCellLimit = 20_000;
const gridExportTextLimit = 1_000_000;
const cellTextLimit = 32_767;

const validText = (value: string, format: GridExportFormat) => {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (
      (code < 32 &&
        code !== 9 &&
        code !== 10 &&
        !(format === "csv" && code === 13)) ||
      (code >= 0xd8_00 && code <= 0xdf_ff) ||
      code === 0xff_fe ||
      code === 0xff_ff
    ) {
      return false;
    }
  }
  return true;
};

export const gridExportRows = (
  entries: readonly { kind: string; row?: Row }[],
  columns: readonly ExportColumn[],
  draft: StageDraft,
  format: GridExportFormat = "xlsx"
): { rows: GridExportRows } | { error: "exportInvalid" | "exportTooLarge" } => {
  if (
    columns.length === 0 ||
    (entries.length + 1) * columns.length > gridExportCellLimit
  ) {
    return { error: "exportTooLarge" };
  }
  const rows: GridExportRows = [columns.map(({ label }) => label)];
  for (const entry of entries) {
    if (entry.kind !== "row" || !entry.row) {
      return { error: "exportInvalid" };
    }
    const { row } = entry;
    rows.push(
      columns.map(({ index }) => resolveValue(draft, row.cells[index].value))
    );
  }
  let total = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (typeof cell === "string") {
        total += cell.length;
        if (cell.length > cellTextLimit || total > gridExportTextLimit) {
          return { error: "exportTooLarge" };
        }
        if (!validText(cell, format)) {
          return { error: "exportInvalid" };
        }
      } else if (typeof cell === "number" && !Number.isFinite(cell)) {
        return { error: "exportInvalid" };
      }
    }
  }
  return { rows };
};

export const writeWorkbook = async (rows: GridExportRows) => {
  const { default: write } =
    await import("write-excel-file/universal-single-thread");
  const sheet = rows.map((row) =>
    row.map((value) => {
      if (value === undefined || value === "") {
        return null;
      }
      if (typeof value === "string") {
        return { type: String, value, format: "@" };
      }
      if (typeof value === "number") {
        return { type: Number, value };
      }
      return { type: Boolean, value };
    })
  );
  return await write(sheet).toBlob();
};

const formulaPrefix = /^(?:[\t\r\n]|[\s\uFEFF]*[=+\-@＝＋－＠])/u;

const csvCell = (value: Cell) => {
  if (typeof value !== "string") {
    return value === undefined ? "" : String(value);
  }
  const text = formulaPrefix.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
};

export const writeCsv = (rows: GridExportRows) =>
  new Blob(
    [rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), "\r\n"],
    {
      type: "text/csv;charset=utf-8"
    }
  );

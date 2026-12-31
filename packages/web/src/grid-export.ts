import type { StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import { gridExportRows, writeCsv, writeWorkbook } from "./grid-export-data.js";
import type { ExportColumn, GridExportFormat } from "./grid-export-data.js";
import type { TableView } from "./presentation.js";

type Grid = Extract<StageNode, { type: "table" }>;
interface Entry {
  kind: string;
  row?: Grid["rows"][number];
}
type Feedback =
  | "exportCsvPending"
  | "exportCsvSucceeded"
  | "exportCsvFailed"
  | "exportPending"
  | "exportSucceeded"
  | "exportFailed"
  | "exportInvalid"
  | "exportTooLarge";

export class GridExport {
  #scope?: { entries: readonly Entry[]; columns: string };
  #authorize?: (format: GridExportFormat) => boolean;
  #generation = 0;
  #feedback?: Feedback;
  #pending = false;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  reset() {
    this.#scope = undefined;
    this.#authorize = undefined;
    this.#generation += 1;
    this.#feedback = undefined;
    return nothing;
  }

  #allowed(generation: number, format: GridExportFormat) {
    return (
      this.#generation === generation && this.#authorize?.(format) === true
    );
  }

  #finish(generation: number, feedback?: Feedback) {
    this.#pending = false;
    if (this.#generation === generation) {
      this.#feedback = feedback;
    }
    this.#refresh();
  }

  async #export(
    event: Event,
    node: Grid,
    entries: readonly Entry[],
    columns: readonly ExportColumn[],
    view: TableView,
    generation: number,
    format: GridExportFormat
  ) {
    if (
      !event.isTrusted ||
      this.#pending ||
      !(event.currentTarget instanceof HTMLElement) ||
      !this.#allowed(generation, format)
    ) {
      return;
    }
    const { ownerDocument } = event.currentTarget;
    const csv = format === "csv";
    const failed = csv ? "exportCsvFailed" : "exportFailed";
    const snapshot = gridExportRows(entries, columns, view.draft, format);
    if ("error" in snapshot) {
      this.#finish(generation, snapshot.error);
      return;
    }
    this.#pending = true;
    this.#feedback = csv ? "exportCsvPending" : "exportPending";
    this.#refresh();
    try {
      const blob = await (csv
        ? writeCsv(snapshot.rows)
        : writeWorkbook(snapshot.rows));
      if (!this.#allowed(generation, format)) {
        this.#finish(generation);
        return;
      }
      const window = ownerDocument.defaultView;
      if (!window) {
        this.#finish(generation, failed);
        return;
      }
      const url = window.URL.createObjectURL(blob);
      try {
        const link = ownerDocument.createElement("a");
        link.href = url;
        link.download = `${node.id}.${format}`;
        link.click();
      } finally {
        window.setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 1000);
      }
      this.#finish(generation, csv ? "exportCsvSucceeded" : "exportSucceeded");
    } catch {
      this.#finish(generation, failed);
    }
  }

  render(
    node: Grid,
    entries: readonly Entry[],
    columns: readonly ExportColumn[],
    view: TableView
  ) {
    const authorize = (format: GridExportFormat) =>
      (format === "csv" ? view.canExportGridCsv : view.canExportGrid)?.(
        node.id
      ) === true;
    const formats = (["xlsx", "csv"] as const).filter(authorize);
    if (formats.length === 0) {
      this.reset();
      return nothing;
    }
    const columnKey = JSON.stringify(columns.map(({ id }) => id));
    if (this.#scope?.entries !== entries || this.#scope.columns !== columnKey) {
      this.reset();
      this.#scope = { entries, columns: columnKey };
    }
    this.#authorize = authorize;
    const generation = this.#generation;
    const { messages, number } = view.locale;
    return html`<div class="stage-data-copy">
      ${formats.map(
        (format) =>
          html`<button
            type="button"
            aria-disabled=${this.#pending}
            @click=${async (event: Event) => {
              await this.#export(
                event,
                node,
                entries,
                columns,
                view,
                generation,
                format
              );
            }}
          >
            ${(format === "csv" ? messages.exportGridCsv : messages.exportGrid)(entries.length, number(entries.length))}
          </button>`
      )}
      <span role="status"
        >${this.#feedback ? messages[this.#feedback] : nothing}</span
      >
    </div>`;
  }
}

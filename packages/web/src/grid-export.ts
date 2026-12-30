import type { StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import { workbookRows, writeWorkbook } from "./grid-xlsx.js";
import type { ExportColumn } from "./grid-xlsx.js";
import type { TableView } from "./presentation.js";

type Grid = Extract<StageNode, { type: "table" }>;
interface Entry {
  kind: string;
  row?: Grid["rows"][number];
}
type Feedback =
  | "exportPending"
  | "exportSucceeded"
  | "exportFailed"
  | "exportInvalid"
  | "exportTooLarge";

export class GridExport {
  #scope?: { entries: readonly Entry[]; columns: string };
  #authorize?: () => boolean;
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

  #allowed(generation: number) {
    return this.#generation === generation && this.#authorize?.() === true;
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
    generation: number
  ) {
    if (
      !event.isTrusted ||
      this.#pending ||
      !(event.currentTarget instanceof HTMLElement) ||
      !this.#allowed(generation)
    ) {
      return;
    }
    const { ownerDocument } = event.currentTarget;
    const snapshot = workbookRows(entries, columns, view.draft);
    if ("error" in snapshot) {
      this.#finish(generation, snapshot.error);
      return;
    }
    this.#pending = true;
    this.#feedback = "exportPending";
    this.#refresh();
    try {
      const blob = await writeWorkbook(snapshot.rows);
      if (!this.#allowed(generation)) {
        this.#finish(generation);
        return;
      }
      const window = ownerDocument.defaultView;
      if (!window) {
        this.#finish(generation, "exportFailed");
        return;
      }
      const url = window.URL.createObjectURL(blob);
      try {
        const link = ownerDocument.createElement("a");
        link.href = url;
        link.download = `${node.id}.xlsx`;
        link.click();
      } finally {
        window.setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 1000);
      }
      this.#finish(generation, "exportSucceeded");
    } catch {
      this.#finish(generation, "exportFailed");
    }
  }

  render(
    node: Grid,
    entries: readonly Entry[],
    columns: readonly ExportColumn[],
    view: TableView
  ) {
    if (view.canExportGrid?.(node.id) !== true) {
      this.reset();
      return nothing;
    }
    const columnKey = JSON.stringify(columns.map(({ id }) => id));
    if (this.#scope?.entries !== entries || this.#scope.columns !== columnKey) {
      this.reset();
      this.#scope = { entries, columns: columnKey };
    }
    this.#authorize = () => view.canExportGrid?.(node.id) === true;
    const generation = this.#generation;
    const { messages, number } = view.locale;
    return html`<div class="stage-data-copy">
      <button
        type="button"
        aria-disabled=${this.#pending}
        @click=${async (event: Event) => {
          await this.#export(event, node, entries, columns, view, generation);
        }}
      >
        ${messages.exportGrid(entries.length, number(entries.length))}
      </button>
      <span role="status"
        >${this.#feedback ? messages[this.#feedback] : nothing}</span
      >
    </div>`;
  }
}

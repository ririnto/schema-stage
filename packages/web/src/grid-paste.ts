import type { StageDocument, StageDraft } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import type { CellRange } from "./cell-range.js";
import type { TableView } from "./presentation.js";

export interface GridPasteCell {
  rowId: string;
  columnId: string;
  text: string;
}

export interface GridPasteBatch {
  documentId: string;
  tableId: string;
  cells: readonly GridPasteCell[];
}

/** The host owns permission, data validation and atomic application. */
export interface GridPastePolicy {
  documentId: string;
  tables: ReadonlyMap<string, ReadonlySet<string>>;
  onApply: (batch: GridPasteBatch) => boolean;
}

export interface GridPasteView {
  policy: GridPastePolicy;
  document: StageDocument;
  draft: StageDraft;
  current: () => boolean;
}

const maxText = 65_536;
const maxCells = 1000;

/** Accept literal plain-text TSV, including quoted fields emitted by copy. */
export const pasteRectangle = (text: string): string[][] | undefined => {
  if (text.length === 0 || text.length > maxText || text.includes("\0")) {
    return undefined;
  }
  const rows: string[][] = [];
  let row: string[] = [];
  const field = /"(?:[^"]|"")*"|[^"\t\r\n]*/uy;
  let index = 0;
  let cells = 0;
  while (true) {
    field.lastIndex = index;
    const match = field.exec(text);
    if (!match) {
      return undefined;
    }
    const [value] = match;
    row.push(
      value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value
    );
    cells += 1;
    if (cells > maxCells) {
      return undefined;
    }
    index = field.lastIndex;
    const separator = text[index];
    if (separator === "\t") {
      index += 1;
    } else if (
      separator === "\r" ||
      separator === "\n" ||
      separator === undefined
    ) {
      rows.push(row);
      row = [];
      index += separator === "\r" && text[index + 1] === "\n" ? 2 : 1;
      if (index >= text.length) {
        break;
      }
    } else {
      return undefined;
    }
  }
  if (rows.some((entry) => entry.length !== rows[0].length)) {
    return undefined;
  }
  return rows;
};

type Feedback = "pasteRejected" | "pasteApplied" | "pasteStale";

type Preview = NonNullable<ReturnType<CellRange["pasteTarget"]>> & {
  view: GridPasteView;
};

export class GridPaste {
  #preview?: Preview;
  #feedback?: Feedback;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  reset() {
    this.#preview = undefined;
    this.#feedback = undefined;
  }

  render(
    tableId: string,
    range: CellRange | undefined,
    view: TableView,
    columns: readonly { id: string; label: string }[]
  ) {
    const access = view.gridPaste;
    const allowed = access?.policy.tables.get(tableId);
    if (!range || !access || !allowed) {
      this.reset();
      return undefined;
    }
    const { messages } = view.locale;
    const labels = new Map(columns.map(({ id, label }) => [id, label]));
    const permitted = (cells: readonly GridPasteCell[]) =>
      cells.every(
        ({ columnId }) =>
          access.policy.tables.get(tableId)?.has(columnId) === true
      );
    const current = (preview: Preview) =>
      preview.view.policy === access.policy &&
      preview.view.document === access.document &&
      preview.view.draft === access.draft &&
      range.pasteCurrent(preview) &&
      permitted(preview.cells);
    if (this.#preview && !current(this.#preview)) {
      this.#preview = undefined;
      this.#feedback = "pasteStale";
    }
    const finish = (feedback?: Feedback) => {
      this.#preview = undefined;
      this.#feedback = feedback;
      this.#refresh();
    };
    const preview = this.#preview;
    const status = preview ? messages.pastePreview : messages.pasteHelp;
    return {
      paste: (event: ClipboardEvent) => {
        if (
          !event.isTrusted ||
          event.defaultPrevented ||
          !(event.target instanceof HTMLElement) ||
          !event.target.matches("td[data-range-column]") ||
          event.clipboardData?.types.includes("text/plain") !== true ||
          !access.current()
        ) {
          return;
        }
        event.preventDefault();
        const rectangle = pasteRectangle(
          event.clipboardData.getData("text/plain")
        );
        const target = rectangle && range.pasteTarget(event.target, rectangle);
        if (!target || !permitted(target.cells)) {
          finish("pasteRejected");
          return;
        }
        this.#preview = { ...target, view: access };
        this.#feedback = undefined;
        this.#refresh();
      },
      controls: html`<div class="stage-data-paste">
        <div role="status">
          ${this.#feedback ? messages[this.#feedback] : status}
        </div>
        ${
          preview
            ? html`<section class="stage-paste-preview">
                <h3>${messages.pastePreview}</h3>
                <div
                  class="stage-paste-values"
                  tabindex="0"
                  role="region"
                  aria-label=${messages.pastePreview}
                >
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">${messages.pasteRow}</th>
                        <th scope="col">${messages.pasteColumn}</th>
                        <th scope="col">${messages.pasteText}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${preview.cells.map(
                        ({ rowId, columnId, text }) =>
                          html`<tr>
                            <td>${rowId}</td>
                            <td>${labels.get(columnId) ?? columnId}</td>
                            <td>${text}</td>
                          </tr>`
                      )}
                    </tbody>
                  </table>
                </div>
                <div class="stage-data-copy">
                  <button
                    type="button"
                    @click=${(event: MouseEvent) => {
                      if (
                        !event.isTrusted ||
                        !access.current() ||
                        !current(preview) ||
                        this.#preview !== preview
                      ) {
                        finish("pasteStale");
                        return;
                      }
                      this.#preview = undefined;
                      let applied: boolean;
                      try {
                        applied = access.policy.onApply({
                          documentId: access.document.id,
                          tableId,
                          cells: preview.cells
                        });
                      } catch {
                        applied = false;
                      }
                      finish(applied ? "pasteApplied" : "pasteRejected");
                    }}
                  >
                    ${messages.pasteApply}
                  </button>
                  <button
                    type="button"
                    @click=${() => {
                      finish();
                    }}
                  >
                    ${messages.pasteCancel}
                  </button>
                </div>
              </section>`
            : nothing
        }
      </div>`
    };
  }
}

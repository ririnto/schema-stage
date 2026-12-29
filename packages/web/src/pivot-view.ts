import { pivotTableRows } from "@schema-stage/core";
import type { DataGridPivot, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { gridFilter, gridSpacer, gridViewport } from "./data-grid-controls.js";
import { labelDimension } from "./data-grid-labels.js";
import type { DataGridState } from "./data-grid.js";
import type { TableView } from "./presentation.js";

type Grid = Extract<StageNode, { type: "table" }>;

const pageSize = 12;

const pager = (
  state: DataGridState,
  page: number,
  pages: number,
  description: string,
  { messages }: TableView["locale"]
) =>
  html`<div class="stage-pivot-pages">
    <button
      type="button"
      aria-disabled=${page === 0}
      @click=${() => {
        if (page > 0) {
          state.changePivotPage(page - 1);
        }
      }}
    >
      ${messages.pivotPrevious}
    </button>
    <span role="status">${description}</span>
    <button
      type="button"
      aria-disabled=${page + 1 === pages}
      @click=${() => {
        if (page + 1 < pages) {
          state.changePivotPage(page + 1);
        }
      }}
    >
      ${messages.pivotNext}
    </button>
  </div>`;

export const pivotView = (
  node: Grid,
  pivot: DataGridPivot,
  id: string,
  { locale, draft, ...view }: TableView,
  state: DataGridState | undefined
) => {
  const { number, messages } = locale;
  const matrix = state
    ? state.pivotRows(node, pivot, { ...view, locale, draft })
    : pivotTableRows(node.columns, node.rows, pivot, draft);
  const rows = labelDimension(matrix.rows, locale);
  const columns = labelDimension(matrix.columns, locale);
  const pages = Math.max(1, Math.ceil(columns.length / pageSize));
  const page = Math.min(state?.pivotPage ?? 0, pages - 1);
  const firstColumn = page * pageSize;
  const visible = columns.slice(firstColumn, firstColumn + pageSize);
  const columnCount = visible.length + 2;
  const { start, end, rowSize } = state?.window(rows.length) ?? {
    start: 0,
    end: rows.length,
    rowSize: 0
  };
  const label = (column: string) =>
    node.columns.find((entry) => entry.id === column)?.label ?? column;
  const summary =
    pivot.summary.type === "count"
      ? messages.pivotCount
      : messages.pivotSum(label(pivot.summary.column));
  const columnPage =
    pages > 1
      ? messages.pivotColumnPage(
          number(firstColumn + 1),
          number(firstColumn + visible.length),
          number(columns.length)
        )
      : undefined;
  const value = (amount: number | null | undefined) => {
    if (typeof amount === "number") {
      return number(amount);
    }
    const absence =
      amount === undefined ? messages.pivotEmpty : messages.gridGroupMissing;
    return html`<span class="stage-pivot-missing"
      ><span aria-hidden="true">—</span
      ><span class="stage-pivot-sr">${absence}</span></span
    >`;
  };

  return html`<section class="stage-data-grid stage-pivot">
    <h2 id=${id}>${node.title}</h2>
    <p class="stage-pivot-description" id=${`${id}-description`}>
      ${messages.pivotDescription(label(pivot.row), label(pivot.column), summary)}
    </p>
    ${
      state
        ? html`<div class="stage-data-tools">
            ${gridFilter(state, messages.gridFilter, () => {
              state.pivotPage = 0;
            })}
            ${columnPage === undefined ? nothing : pager(state, page, pages, columnPage, locale)}
          </div>`
        : (columnPage ?? nothing)
    }
    ${gridViewport(
      id,
      state,
      html`
        <table
          aria-labelledby=${id}
          aria-describedby=${`${id}-description`}
          aria-rowcount=${rows.length + 2}
          aria-colcount=${columns.length + 2}
          style=${styleMap({ minInlineSize: `${columnCount * 8}rem` })}
        >
          <thead>
            <tr aria-rowindex="1">
              <th scope="col" aria-colindex="1">${label(pivot.row)}</th>
              ${repeat(
                visible,
                ({ entry }) => entry.id,
                ({ label: heading }, index) =>
                  html`<th
                    scope="col"
                    aria-colindex=${firstColumn + index + 2}
                    title=${heading}
                  >
                    ${heading}
                  </th>`
              )}
              <th scope="col" aria-colindex=${columns.length + 2}>
                ${messages.pivotTotal}
              </th>
            </tr>
          </thead>
          <tbody>
            ${gridSpacer(start * rowSize, columnCount)}
            ${repeat(
              rows.slice(start, end),
              ({ entry }) => entry.id,
              ({ entry, label: heading }, index) =>
                html`<tr aria-rowindex=${start + index + 2}>
                  <th scope="row" aria-colindex="1" title=${heading}>
                    ${heading}
                  </th>
                  ${repeat(
                    visible,
                    ({ entry: column }) => column.id,
                    ({ entry: column }, offset) =>
                      html`<td aria-colindex=${firstColumn + offset + 2}>
                        ${value(entry.cells.get(column.id))}
                      </td>`
                  )}
                  <td
                    class="stage-pivot-total"
                    aria-colindex=${columns.length + 2}
                  >
                    ${value(entry.total)}
                  </td>
                </tr>`
            )}
            ${gridSpacer((rows.length - end) * rowSize, columnCount)}
          </tbody>
          <tfoot>
            <tr aria-rowindex=${rows.length + 2}>
              <th scope="row" aria-colindex="1">${messages.pivotTotal}</th>
              ${repeat(
                visible,
                ({ entry }) => entry.id,
                ({ entry }, index) =>
                  html`<td aria-colindex=${firstColumn + index + 2}>
                    ${value(entry.total)}
                  </td>`
              )}
              <td aria-colindex=${columns.length + 2}>
                ${value(matrix.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      `
    )}
    ${rows.length ? nothing : html`<p class="stage-data-count" role="status">${node.empty ?? messages.gridEmpty}</p>`}
  </section>`;
};

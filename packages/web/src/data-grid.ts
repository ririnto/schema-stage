import { resolveValue } from "@schema-stage/core";
import type { StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { ref } from "lit-html/directives/ref.js";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { rowAction, table, tableCell } from "./presentation.js";
import type { TableView } from "./presentation.js";

type Grid = Extract<StageNode, { type: "table" }>;
type Direction = "ascending" | "descending";
interface Sort {
  column: string;
  direction: Direction;
}

const overscan = 4;

const compare = (
  left: string | number | boolean | undefined,
  right: typeof left,
  collator: Intl.Collator
) => {
  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }
  // Group by type before comparing so mixed columns have a transitive order.
  return (
    collator.compare(typeof left, typeof right) ||
    collator.compare(String(left ?? ""), String(right ?? ""))
  );
};

const projectRows = (
  rows: Grid["rows"],
  query: string,
  sortIndex: number,
  direction: Direction | undefined,
  { draft, locale }: TableView
) => {
  const needle = query.trim().toLocaleLowerCase(locale.lang);
  const matching = needle
    ? rows.filter(({ cells }) =>
        cells.some(({ value }) => {
          const resolved = resolveValue(draft, value);
          const text =
            typeof resolved === "number"
              ? locale.number(resolved)
              : String(resolved ?? "");
          return text.toLocaleLowerCase(locale.lang).includes(needle);
        })
      )
    : rows;
  if (sortIndex === -1) {
    return matching;
  }
  const collator = new Intl.Collator(locale.lang, {
    numeric: true,
    sensitivity: "base"
  });
  const sign = direction === "descending" ? -1 : 1;
  const entries = matching.map((row) => ({
    row,
    value: resolveValue(draft, row.cells[sortIndex].value)
  }));
  entries.sort(
    (left, right) => sign * compare(left.value, right.value, collator)
  );
  return entries.map(({ row }) => row);
};

export class DataGridState {
  query = "";
  sort?: Sort;
  hidden = new Set<string>();
  #viewport?: HTMLElement;
  #observer?: ResizeObserver;
  #resizeFrame?: number;
  #rowSize = 0;
  #first = 0;
  #visible = 12;
  #projection?: {
    rows: Grid["rows"];
    draft: TableView["draft"];
    locale: TableView["locale"];
    query: string;
    sortIndex: number;
    direction?: Direction;
    result: Grid["rows"];
  };

  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  readonly attach = (element?: Element) => {
    this.#observer?.disconnect();
    if (this.#resizeFrame !== undefined) {
      this.#viewport?.ownerDocument.defaultView?.cancelAnimationFrame(
        this.#resizeFrame
      );
      this.#resizeFrame = undefined;
    }
    this.#viewport = element instanceof HTMLElement ? element : undefined;
    if (this.#viewport) {
      this.#observer = new ResizeObserver(this.#measureNextFrame);
      this.#observer.observe(this.#viewport);
      const header = this.#viewport.querySelector("thead");
      if (header) {
        this.#observer.observe(header);
      }
    }
  };

  readonly #measureNextFrame = () => {
    const window = this.#viewport?.ownerDocument.defaultView;
    if (!window || this.#resizeFrame !== undefined) {
      return;
    }
    this.#resizeFrame = window.requestAnimationFrame(() => {
      this.#resizeFrame = undefined;
      this.measure();
    });
  };

  readonly measure = () => {
    const viewport = this.#viewport;
    const rowSize = viewport
      ?.querySelector("thead")
      ?.getBoundingClientRect().height;
    if (!viewport || rowSize === undefined || rowSize === 0) {
      return;
    }
    const first = Math.floor(viewport.scrollTop / rowSize);
    const visible = Math.ceil(viewport.clientHeight / rowSize);
    if (
      this.#first !== first ||
      this.#visible !== visible ||
      this.#rowSize !== rowSize
    ) {
      this.#first = first;
      this.#visible = visible;
      this.#rowSize = rowSize;
      this.#refresh();
    }
  };

  resetScroll() {
    if (this.#viewport) {
      this.#viewport.scrollTop = 0;
    }
    this.#first = 0;
    this.#refresh();
  }

  rows(node: Grid, view: TableView) {
    const sortIndex = node.columns.findIndex(
      ({ id }) => id === this.sort?.column
    );
    const direction = this.sort?.direction;
    const previous = this.#projection;
    if (
      previous?.rows === node.rows &&
      previous.draft === view.draft &&
      previous.locale === view.locale &&
      previous.query === this.query &&
      previous.sortIndex === sortIndex &&
      previous.direction === direction
    ) {
      return previous.result;
    }
    const result = projectRows(
      node.rows,
      this.query,
      sortIndex,
      direction,
      view
    );
    this.#projection = {
      rows: node.rows,
      draft: view.draft,
      locale: view.locale,
      query: this.query,
      sortIndex,
      direction,
      result
    };
    return result;
  }

  window(count: number) {
    const first = Math.min(this.#first, Math.max(0, count - this.#visible + 1));
    return {
      start: Math.max(0, first - overscan),
      end: Math.min(count, first + this.#visible + overscan),
      rowSize: this.#rowSize || 52
    };
  }
}

const spacer = (height: number, columns: number) =>
  height > 0
    ? html`<tr class="stage-data-spacer" aria-hidden="true">
        <td
          colspan=${columns}
          style=${styleMap({ height: `${height}px` })}
        ></td>
      </tr>`
    : nothing;

const sortMarks = { ascending: "↑", descending: "↓" };

const layoutColumns = (node: Grid) => {
  const layout = typeof node.dataGrid === "object" ? node.dataGrid.columns : [];
  const byId = new Map(
    layout.map(({ id, minWidth }, order) => [id, { order, minWidth }])
  );
  const columns = node.columns.map((column, index) => ({
    ...column,
    index,
    ...byId.get(column.id)
  }));
  columns.sort(
    (left, right) =>
      (left.order ?? columns.length) - (right.order ?? columns.length)
  );
  return columns;
};

const tableWidth = (
  visible: ReturnType<typeof layoutColumns>,
  hasActions: boolean
) => {
  let baseline = Number(hasActions);
  let pixels = 0;
  for (const { minWidth } of visible) {
    if (minWidth === undefined) {
      baseline += 1;
    } else {
      pixels += minWidth;
    }
  }
  return `calc(${baseline * 9}rem + ${pixels}px)`;
};

const dataGrid = (
  node: Grid,
  id: string,
  state: DataGridState,
  view: TableView
) => {
  const { locale, emit } = view;
  const { messages, number } = locale;
  const columns = layoutColumns(node);
  const shown = columns.filter(({ id: column }) => !state.hidden.has(column));
  const visible = shown.length ? shown : columns.slice(0, 1);
  const rows = state.rows(node, view);
  const { start, end, rowSize } = state.window(rows.length);
  const count = visible.length + Number(node.actionsLabel !== undefined);
  return html`<section class="stage-data-grid">
    <h2 id=${id}>${node.title}</h2>
    <div class="stage-data-tools">
      <label>
        ${messages.gridFilter}
        <input
          type="search"
          .value=${live(state.query)}
          @input=${(event: InputEvent) => {
            if (event.currentTarget instanceof HTMLInputElement) {
              state.query = event.currentTarget.value;
              state.resetScroll();
            }
          }}
        />
      </label>
      ${
        columns.length > 1
          ? html`<details>
              <summary>${messages.gridColumns}</summary>
              <div class="stage-data-columns">
                ${repeat(
                  columns,
                  (column) => column.id,
                  (column) => {
                    const checked = visible.includes(column);
                    return html`<label>
                      <input
                        type="checkbox"
                        .checked=${live(checked)}
                        ?disabled=${checked && visible.length === 1}
                        @change=${(event: Event) => {
                          if (event.currentTarget instanceof HTMLInputElement) {
                            if (event.currentTarget.checked) {
                              state.hidden.delete(column.id);
                            } else {
                              state.hidden.add(column.id);
                              if (state.sort?.column === column.id) {
                                state.sort = undefined;
                              }
                            }
                            state.resetScroll();
                          }
                        }}
                      />
                      ${column.label}
                    </label>`;
                  }
                )}
              </div>
            </details>`
          : nothing
      }
    </div>
    <div
      class="stage-data-viewport"
      role="region"
      aria-labelledby=${id}
      tabindex="0"
      ${ref(state.attach)}
      @scroll=${state.measure}
    >
      <table
        aria-labelledby=${id}
        aria-rowcount=${rows.length + 1}
        style=${styleMap({ minInlineSize: tableWidth(visible, node.actionsLabel !== undefined) })}
      >
        <colgroup>
          ${repeat(
            visible,
            (column) => column.id,
            ({ minWidth }) =>
              html`<col
                style=${styleMap({
                  width: minWidth === undefined ? undefined : `${minWidth}px`
                })}
              />`
          )}
          ${node.actionsLabel === undefined ? nothing : html`<col />`}
        </colgroup>
        <thead>
          <tr aria-rowindex="1">
            ${repeat(
              visible,
              (column) => column.id,
              (column) => {
                const direction =
                  state.sort?.column === column.id
                    ? state.sort.direction
                    : undefined;
                return html`<th scope="col" aria-sort=${direction ?? nothing}>
                  <button
                    type="button"
                    aria-description=${messages.gridSortable}
                    @click=${() => {
                      state.sort =
                        direction === "descending"
                          ? undefined
                          : {
                              column: column.id,
                              direction: direction ? "descending" : "ascending"
                            };
                      state.resetScroll();
                    }}
                  >
                    <span>${column.label}</span>
                    <span aria-hidden="true"
                      >${direction ? sortMarks[direction] : "↕"}</span
                    >
                  </button>
                </th>`;
              }
            )}
            ${
              node.actionsLabel === undefined
                ? nothing
                : html`<th scope="col">${node.actionsLabel}</th>`
            }
          </tr>
        </thead>
        <tbody>
          ${spacer(start * rowSize, count)}
          ${repeat(
            rows.slice(start, end),
            (row) => row.id,
            (row, offset) =>
              html`<tr aria-rowindex=${start + offset + 2} data-row=${row.id}>
                ${repeat(
                  visible,
                  (column) => column.id,
                  ({ index }) => {
                    const cell = row.cells[index];
                    return html`<td data-tone=${cell.tone ?? nothing}>
                      <div class="stage-data-cell">
                        ${tableCell(cell, row.id, node.id, view)}
                      </div>
                    </td>`;
                  }
                )}
                ${
                  node.actionsLabel === undefined
                    ? nothing
                    : html`<td>
                        <div class="stage-data-cell stage-data-actions">
                          ${repeat(
                            row.actions ?? [],
                            (action) => action.event,
                            (action) =>
                              rowAction(
                                action,
                                action.label,
                                node.id,
                                row.id,
                                emit
                              )
                          )}
                        </div>
                      </td>`
                }
              </tr>`
          )}
          ${spacer((rows.length - end) * rowSize, count)}
        </tbody>
      </table>
    </div>
    <p class="stage-data-count" role="status">
      ${
        rows.length
          ? messages.gridCount(number(rows.length), number(node.rows.length))
          : (node.empty ?? messages.gridEmpty)
      }
    </p>
  </section>`;
};

export const tableView = (
  node: Grid,
  id: string,
  view: TableView & {
    dataGridState?: (id: string) => DataGridState;
  }
) => {
  if (node.dataGrid !== undefined && view.dataGridState) {
    return dataGrid(node, id, view.dataGridState(node.id), view);
  }
  if (typeof node.dataGrid !== "object") {
    return table(node, view);
  }
  const columns = layoutColumns(node);
  return table(
    {
      ...node,
      columns,
      rows: node.rows.map((row) => ({
        ...row,
        cells: columns.map(({ index }) => row.cells[index])
      }))
    },
    view
  );
};

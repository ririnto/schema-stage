import {
  groupTableRows,
  pivotTableRows,
  resolveValue
} from "@schema-stage/core";
import type { DataGridPivot, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { selectableCell } from "./cell-range-projection.js";
import { CellRange } from "./cell-range.js";
import { gridFilter, gridSpacer, gridViewport } from "./data-grid-controls.js";
import { labelDimension } from "./data-grid-labels.js";
import { pivotView } from "./pivot-view.js";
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

type Group = ReturnType<typeof groupTableRows>[number];
type Row = Grid["rows"][number];
type Entry =
  | { kind: "row"; row: Row }
  | { kind: "group"; group: Group; column: string; label: string };

const groupingOf = (node: Grid) =>
  typeof node.dataGrid === "object" && "groupBy" in node.dataGrid
    ? node.dataGrid.groupBy
    : undefined;

const filterRows = (
  rows: Grid["rows"],
  query: string,
  { draft, locale }: TableView
) => {
  const needle = query.trim().toLocaleLowerCase(locale.lang);
  return needle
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
};

const sortRows = (
  rows: Row[],
  index: number,
  order: (left: Group["value"], right: Group["value"]) => number,
  draft: TableView["draft"]
) => {
  const entries = rows.map((row) => ({
    row,
    value: resolveValue(draft, row.cells[index].value)
  }));
  entries.sort((left, right) => order(left.value, right.value));
  return entries.map(({ row }) => row);
};

const rowEntry = (row: Row): Entry => ({ kind: "row", row });

const projectRows = (
  node: Grid,
  state: DataGridState,
  sortIndex: number,
  view: TableView
) => {
  const rows = filterRows(node.rows, state.query, view);
  const grouping = groupingOf(node);
  const collator = new Intl.Collator(view.locale.lang, {
    numeric: true,
    sensitivity: "base"
  });
  const sign = state.sort?.direction === "descending" ? -1 : 1;
  const order = (left: Group["value"], right: Group["value"]) =>
    sign * compare(left, right, collator);
  if (!grouping) {
    const sorted =
      sortIndex === -1 ? rows : sortRows(rows, sortIndex, order, view.draft);
    return { count: rows.length, entries: sorted.map(rowEntry) };
  }
  const groups = groupTableRows(node.columns, rows, grouping, view.draft);
  const sortGroups = state.sort?.column === grouping.column;
  if (sortGroups) {
    groups.sort((left, right) => order(left.value, right.value));
  }
  const entries = labelDimension(groups, view.locale).flatMap(
    ({ entry: group, label }): Entry[] => {
      const header: Entry = {
        kind: "group",
        group,
        column: grouping.column,
        label
      };
      if (!state.expanded.has(group.id)) {
        return [header];
      }
      const members =
        sortIndex === -1 || sortGroups
          ? group.rows
          : sortRows(group.rows, sortIndex, order, view.draft);
      return [header, ...members.map(rowEntry)];
    }
  );
  return { count: rows.length, entries };
};

export class DataGridState {
  query = "";
  sort?: Sort;
  hidden = new Set<string>();
  pivotPage = 0;
  readonly cellRange: CellRange;
  expanded: ReadonlySet<string> = new Set();
  #viewport?: HTMLElement;
  #observer?: ResizeObserver;
  #resizeFrame?: number;
  #rowSize = 0;
  #first = 0;
  #visible = 12;
  #projection?: {
    node: Grid;
    draft: TableView["draft"];
    locale: TableView["locale"];
    query: string;
    sortIndex: number;
    direction?: Direction;
    expanded: DataGridState["expanded"];
    result: ReturnType<typeof projectRows>;
  };

  #pivotProjection?: {
    node: Grid;
    draft: TableView["draft"];
    locale: TableView["locale"];
    query: string;
    result: ReturnType<typeof pivotTableRows>;
  };

  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
    this.cellRange = new CellRange(refresh, (index) => {
      const viewport = this.#viewport;
      const size =
        this.#rowSize ||
        viewport?.querySelector("thead")?.getBoundingClientRect().height;
      if (!viewport || size === undefined || size === 0) {
        return;
      }
      const top = index * size;
      const bottom = (index + 2) * size - viewport.clientHeight;
      if (top < viewport.scrollTop) {
        viewport.scrollTop = top;
      } else if (bottom > viewport.scrollTop) {
        viewport.scrollTop = bottom;
      }
      this.measure();
    });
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

  changePivotPage(page: number) {
    this.pivotPage = page;
    if (this.#viewport) {
      this.#viewport.scrollLeft = 0;
    }
    this.#refresh();
  }

  pivotRows(node: Grid, pivot: DataGridPivot, view: TableView) {
    const previous = this.#pivotProjection;
    if (
      previous?.node === node &&
      previous.draft === view.draft &&
      previous.locale === view.locale &&
      previous.query === this.query
    ) {
      return previous.result;
    }
    const result = pivotTableRows(
      node.columns,
      filterRows(node.rows, this.query, view),
      pivot,
      view.draft
    );
    this.#pivotProjection = {
      node,
      draft: view.draft,
      locale: view.locale,
      query: this.query,
      result
    };
    return result;
  }

  resetScroll() {
    if (this.#viewport) {
      this.#viewport.scrollTop = 0;
    }
    this.#first = 0;
    this.#refresh();
  }

  toggle(group: string) {
    const expanded = new Set(this.expanded);
    if (expanded.has(group)) {
      expanded.delete(group);
    } else {
      expanded.add(group);
    }
    this.expanded = expanded;
    this.#refresh();
  }

  rows(node: Grid, view: TableView): ReturnType<typeof projectRows> {
    const sortIndex = node.columns.findIndex(
      ({ id }) => id === this.sort?.column
    );
    const direction = this.sort?.direction;
    const previous = this.#projection;
    if (
      previous?.node === node &&
      previous.expanded === this.expanded &&
      previous.draft === view.draft &&
      previous.locale === view.locale &&
      previous.query === this.query &&
      previous.sortIndex === sortIndex &&
      previous.direction === direction
    ) {
      return previous.result;
    }
    const result = projectRows(node, this, sortIndex, view);
    this.#projection = {
      node,
      expanded: this.expanded,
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

const sortMarks = { ascending: "↑", descending: "↓" };

const layoutColumns = (node: Grid) => {
  const layout =
    typeof node.dataGrid === "object" && "columns" in node.dataGrid
      ? node.dataGrid.columns
      : [];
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

const groupSummaries = (
  group: Group,
  labels: ReadonlyMap<string, string>,
  { messages, number }: TableView["locale"]
) =>
  group.summaries.map((summary) =>
    summary.type === "count"
      ? messages.gridGroupCount(summary.value, number(summary.value))
      : messages.gridGroupSum(
          labels.get(summary.column) ?? summary.column,
          summary.value === null
            ? messages.gridGroupMissing
            : number(summary.value)
        )
  );

const groupRow = (
  entry: Extract<Entry, { kind: "group" }>,
  index: number,
  count: number,
  labels: ReadonlyMap<string, string>,
  state: DataGridState,
  { locale }: TableView
) => {
  const { group, label, column } = entry;
  const summaries = groupSummaries(group, labels, locale);
  const expanded = state.expanded.has(group.id);
  return html`<tr class="stage-data-group" aria-rowindex=${index}>
    <td colspan=${count}>
      <div class="stage-data-group-content">
        <button
          type="button"
          aria-expanded=${expanded}
          aria-label=${locale.messages.gridGroupLabel(labels.get(column) ?? column, label)}
          aria-description=${summaries.join(" · ")}
          @click=${() => {
            state.toggle(group.id);
          }}
        >
          <span aria-hidden="true">${expanded ? "▾" : "▸"}</span>
          <span>${label}</span>
        </button>
        ${summaries.map((summary) => html`<small>${summary}</small>`)}
      </div>
    </td>
  </tr>`;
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
  const { count: matched, entries } = state.rows(node, view);
  const { start, end, rowSize } = state.window(entries.length);
  const grouping = groupingOf(node);
  const labels = new Map(columns.map((column) => [column.id, column.label]));
  const count = visible.length + Number(node.actionsLabel !== undefined);
  const range =
    typeof node.dataGrid === "object" &&
    "cellRange" in node.dataGrid &&
    node.dataGrid.cellRange
      ? state.cellRange
      : undefined;
  if (!range) {
    state.cellRange.reset();
  }
  const selection = range?.update(entries, visible, start, end);
  const bounds = selection?.bounds;
  const help = `${id}-cell-range-help`;
  return html`<section class="stage-data-grid">
    <h2 id=${id}>${node.title}</h2>
    <div class="stage-data-tools">
      ${gridFilter(state, messages.gridFilter)}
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
    ${gridViewport(
      id,
      state,
      html`
        <table
          aria-labelledby=${id}
          role=${range ? "grid" : nothing}
          aria-multiselectable=${range ? "true" : nothing}
          aria-describedby=${range ? help : nothing}
          aria-rowcount=${entries.length + 1}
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
                                direction: direction
                                  ? "descending"
                                  : "ascending"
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
            ${gridSpacer(start * rowSize, count)}
            ${repeat(
              entries.slice(start, end),
              (entry) =>
                entry.kind === "group"
                  ? `group:${entry.group.id}`
                  : `row:${entry.row.id}`,
              (entry, offset) => {
                const rowIndex = start + offset + 2;
                if (entry.kind === "group") {
                  return groupRow(entry, rowIndex, count, labels, state, view);
                }
                const { row } = entry;
                return html`<tr aria-rowindex=${rowIndex} data-row=${row.id}>
                  ${repeat(
                    visible,
                    (column) => column.id,
                    ({ id: column, index }) => {
                      const cell = row.cells[index];
                      const selectable = selectableCell(cell)
                        ? selection
                        : undefined;
                      return html`<td
                        data-tone=${cell.tone ?? nothing}
                        data-range-column=${selectable ? column : nothing}
                        tabindex=${selectable?.tabIndex(row.id, column) ?? nothing}
                        aria-selected=${selectable?.selected(row.id, column) ?? nothing}
                      >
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
                </tr>`;
              }
            )}
            ${gridSpacer((entries.length - end) * rowSize, count)}
          </tbody>
        </table>
      `,
      grouping !== undefined,
      range,
      selection?.hasTabStop
    )}
    ${
      range
        ? html`<div class="stage-data-range-footer">
            <span id=${help}>${messages.gridRangeHelp}</span>
            <span role="status"
              >${
                bounds
                  ? messages.gridRangeCount(
                      number(bounds.bottom - bounds.top + 1),
                      number(bounds.last - bounds.first + 1)
                    )
                  : messages.gridRangeEmpty
              }</span
            >
          </div>`
        : nothing
    }
    <p class="stage-data-count" role="status">
      ${
        matched
          ? messages.gridCount(number(matched), number(node.rows.length))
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
  if (typeof node.dataGrid === "object" && "pivot" in node.dataGrid) {
    const state = view.dataGridState?.(node.id);
    state?.cellRange.reset();
    return pivotView(node, node.dataGrid.pivot, id, view, state);
  }
  if (node.dataGrid !== undefined && view.dataGridState) {
    return dataGrid(node, id, view.dataGridState(node.id), view);
  }
  if (typeof node.dataGrid !== "object") {
    return table(node, view);
  }
  const columns = layoutColumns(node);
  const orderCells = (row: Row) => ({
    ...row,
    cells: columns.map(({ index }) => row.cells[index])
  });
  const grouping = groupingOf(node);
  const labels = new Map(columns.map((column) => [column.id, column.label]));
  const sections = grouping
    ? labelDimension(
        groupTableRows(node.columns, node.rows, grouping, view.draft),
        view.locale
      ).map(({ entry: group, label }) => ({
        id: group.id,
        label: [
          view.locale.messages.gridGroupLabel(
            labels.get(grouping.column) ?? grouping.column,
            label
          ),
          ...groupSummaries(group, labels, view.locale)
        ].join(" · "),
        rows: group.rows.map(orderCells)
      }))
    : undefined;
  return table(
    {
      ...node,
      columns,
      rows: sections ? node.rows : node.rows.map(orderCells)
    },
    view,
    sections
  );
};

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
import {
  gridDensityTool,
  gridFilter,
  gridSpacer,
  gridViewport
} from "./data-grid-controls.js";
import { labelDimension } from "./data-grid-labels.js";
import { GridBlocks } from "./grid-blocks.js";
import type { GridBlockView } from "./grid-blocks.js";
import { GridClipboard } from "./grid-clipboard.js";
import { ColumnOrder } from "./grid-column-order.js";
import { columnPins } from "./grid-column-pin.js";
import {
  ColumnResize,
  defaultGridColumnWidth,
  gridColumnWidth
} from "./grid-column-resize.js";
import { GridExport } from "./grid-export.js";
import {
  gridPageControls,
  pageOffset,
  sourcePageSize,
  SourcePages
} from "./grid-page.js";
import { GridPaste } from "./grid-paste.js";
import { normalizeGridView } from "./grid-view.js";
import type {
  GridDensity,
  GridViewPolicy,
  GridViewState
} from "./grid-view.js";
import { pivotView } from "./pivot-view.js";
import { displayValue, rowAction, table, tableCell } from "./presentation.js";
import type { TableView } from "./presentation.js";
import { TreeNavigation } from "./tree-navigation.js";
import { treeOf, treeRows } from "./tree-rows.js";
import type { TreeRow } from "./tree-rows.js";

type Grid = Extract<StageNode, { type: "table" }>;
type Direction = NonNullable<GridViewState["sort"]>["direction"];
type Sort = NonNullable<GridViewState["sort"]>;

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
  | TreeRow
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

interface RowProjection {
  count: number;
  entries: Entry[];
  tree?: ReturnType<typeof treeRows>;
}

const projectRows = (
  node: Grid,
  state: DataGridState,
  sortIndex: number,
  view: TableView
): RowProjection => {
  const rows = filterRows(node.rows, state.query, view);
  const grouping = groupingOf(node);
  const collator = new Intl.Collator(view.locale.lang, {
    numeric: true,
    sensitivity: "base"
  });
  const sign = state.sort?.direction === "descending" ? -1 : 1;
  const order = (left: Group["value"], right: Group["value"]) =>
    sign * compare(left, right, collator);
  const sorted = (siblings: Row[]) =>
    sortIndex === -1
      ? siblings
      : sortRows(siblings, sortIndex, order, view.draft);
  if (treeOf(node)) {
    const filtered = state.query.trim() !== "";
    const tree = treeRows(
      node.rows,
      filtered ? rows : undefined,
      filtered,
      state.tree.toggles(state.query),
      sorted
    );
    return { count: tree.count, entries: tree.entries, tree };
  }
  if (!grouping) {
    return { count: rows.length, entries: sorted(rows).map(rowEntry) };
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
      const members = sortGroups ? group.rows : sorted(group.rows);
      return [header, ...members.map(rowEntry)];
    }
  );
  return { count: rows.length, entries };
};

export class DataGridState {
  query = "";
  density?: GridDensity;
  sort?: Sort;
  hidden = new Set<string>();
  pivotPage = 0;
  readonly sourcePages = new SourcePages<Entry>();
  readonly blocks: GridBlocks;
  remote = false;
  #blockIdentity?: object;
  viewportWidth = 0;
  readonly cellRange: CellRange;
  readonly clipboard: GridClipboard;
  readonly exporter: GridExport;
  readonly paste: GridPaste;
  readonly columnResize: ColumnResize;
  readonly columnOrder: ColumnOrder;
  readonly tree: TreeNavigation;
  expanded: ReadonlySet<string> = new Set();
  #control?: {
    node: Grid;
    policy: GridViewPolicy;
    saved: GridViewState;
  };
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
    treeToggles?: ReadonlySet<string>;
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
    this.blocks = new GridBlocks(refresh);
    this.cellRange = new CellRange(refresh, this.#revealRow);
    this.clipboard = new GridClipboard(refresh);
    this.exporter = new GridExport(refresh);
    this.paste = new GridPaste(refresh);
    this.columnResize = new ColumnResize(refresh);
    this.columnOrder = new ColumnOrder(refresh);
    this.tree = new TreeNavigation(refresh, this.#revealRow);
  }

  readonly #revealRow = (index: number) => {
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
  };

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
    if (this.#rowSize !== 0 && this.#rowSize !== rowSize) {
      viewport.scrollTop = (viewport.scrollTop / this.#rowSize) * rowSize;
    }
    const first = Math.floor(viewport.scrollTop / rowSize);
    const visible = Math.ceil(viewport.clientHeight / rowSize);
    const width = viewport.clientWidth;
    if (
      this.#first !== first ||
      this.#visible !== visible ||
      this.#rowSize !== rowSize ||
      this.viewportWidth !== width
    ) {
      this.viewportWidth = width;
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

  retryBlock(identity: object | undefined) {
    if (this.blocks.retry(identity)) {
      this.#viewport?.focus();
    }
  }

  resetSelection() {
    this.cellRange.reset();
    this.clipboard.reset();
    this.exporter.reset();
    this.paste.reset();
  }

  syncBlocks(block?: GridBlockView) {
    const remote = block !== undefined;
    if (remote !== this.remote) {
      this.query = "";
      this.sort = undefined;
      this.hidden = new Set();
      this.sourcePages.reset();
    }
    if (remote !== this.remote || block?.identity !== this.#blockIdentity) {
      this.resetSelection();
      this.tree.update();
      this.resetScroll();
    }
    this.remote = remote;
    this.#blockIdentity = block?.identity;
  }

  #applyView(next: GridViewState) {
    const queryChanged = this.query !== next.query;
    const sortChanged =
      this.sort?.column !== next.sort?.column ||
      this.sort?.direction !== next.sort?.direction;
    const visibilityChanged =
      this.hidden.size !== next.hidden.length ||
      next.hidden.some((id) => !this.hidden.has(id));
    if (this.density !== next.density) {
      this.density = next.density;
      this.#measureNextFrame();
    }
    if (!queryChanged && !sortChanged && !visibilityChanged) {
      return;
    }
    this.query = next.query;
    this.sort = next.sort;
    this.hidden = new Set(next.hidden);
    if (queryChanged || sortChanged) {
      this.sourcePages.reset();
    }
    this.resetScroll();
  }

  syncView(node: Grid, policy?: GridViewPolicy) {
    const saved =
      !groupingOf(node) && !treeOf(node)
        ? policy?.tables.get(node.id)
        : undefined;
    if (policy && saved) {
      this.#control = { node, policy, saved };
      this.#applyView(
        normalizeGridView(
          saved,
          node.columns.map(({ id }) => id)
        )
      );
    } else if (this.#control) {
      this.#control = undefined;
      this.#applyView({ query: "", hidden: [] });
    }
  }

  #changeView(patch: Partial<GridViewState>) {
    const next: GridViewState = {
      query: this.query,
      sort: this.sort,
      hidden: [...this.hidden],
      density: this.density,
      ...patch
    };
    const control = this.#control;
    if (control) {
      if (control.policy.tables.get(control.node.id) === control.saved) {
        control.policy.onChange({
          documentId: control.policy.documentId,
          tableId: control.node.id,
          view: normalizeGridView(
            next,
            control.node.columns.map(({ id }) => id)
          )
        });
      }
      // A declined request must restore the native input to the accepted value.
      this.#refresh();
      return;
    }
    this.#applyView(next);
  }

  changeDensity(density: GridDensity) {
    this.#changeView({ density });
  }

  changeQuery(query: string) {
    this.#changeView({ query });
  }

  changeSort(sort?: Sort) {
    this.#changeView({ sort });
  }

  changeVisibility(column: string, visible: boolean) {
    const hidden = new Set(this.hidden);
    if (visible) {
      hidden.delete(column);
    } else {
      hidden.add(column);
    }
    this.#changeView({
      hidden: [...hidden],
      sort: !visible && this.sort?.column === column ? undefined : this.sort
    });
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
    const treeToggles = treeOf(node)
      ? this.tree.toggles(this.query)
      : undefined;
    const previous = this.#projection;
    if (
      previous?.node === node &&
      previous.expanded === this.expanded &&
      previous.treeToggles === treeToggles &&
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
      treeToggles,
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

const layoutColumns = (node: Grid, order?: readonly string[]) => {
  const layout =
    typeof node.dataGrid === "object" && "columns" in node.dataGrid
      ? (node.dataGrid.columns ?? [])
      : [];
  const byId = new Map(
    layout.map(({ id, minWidth }, index) => [id, { order: index, minWidth }])
  );
  const hierarchy = treeOf(node)?.column;
  const columns = node.columns.map((column, index) => {
    const specified = byId.get(column.id);
    return {
      ...column,
      index,
      order: specified?.order,
      minWidth:
        specified?.minWidth ?? (column.id === hierarchy ? 192 : undefined)
    };
  });
  const ranks = new Map([...new Set(order)].map((id, index) => [id, index]));
  const priority = (column: (typeof columns)[number]) =>
    column.id === hierarchy
      ? -1
      : (ranks.get(column.id) ?? ranks.size + (column.order ?? columns.length));
  columns.sort((left, right) => priority(left) - priority(right));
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

const gridRole = (
  tree: RowProjection["tree"],
  range: CellRange | undefined
) => {
  if (tree) {
    return "treegrid";
  }
  return range ? "grid" : nothing;
};

const treeTabIndex = (entry: TreeRow | undefined, active: string | undefined) =>
  entry === undefined ? nothing : Number(entry.row.id === active) - 1;

const treeLabel = (
  { row, expanded, level }: TreeRow,
  cell: Row["cells"][number],
  source: string,
  tree: TreeNavigation,
  view: TableView
) => {
  const name =
    displayValue(view.draft, cell.value, view.locale).trim() || row.id;
  const label = view.locale.messages.gridTreeToggle(expanded === true, name);
  return html`<div
    class="stage-data-tree-label"
    style=${styleMap({ "--stage-tree-indent": String(Math.min(level - 1, 5)) })}
  >
    ${
      expanded === undefined
        ? html`<span class="stage-data-tree-leaf" aria-hidden="true"></span>`
        : html`<button
            type="button"
            data-tree-toggle
            tabindex="-1"
            aria-expanded=${expanded}
            aria-label=${label}
            @click=${() => {
              tree.toggle(row.id);
            }}
          >
            <span aria-hidden="true">${expanded ? "▾" : "▸"}</span>
          </button>`
    }
    ${tableCell(cell, row.id, source, view)}
  </div>`;
};

const gridColumnsTool = (
  columns: ReturnType<typeof layoutColumns>,
  visible: ReturnType<typeof layoutColumns>,
  fixedColumn: string | undefined,
  state: DataGridState,
  locale: TableView["locale"],
  ordering: ColumnOrder | undefined,
  help: string,
  pinning: ReturnType<typeof columnPins>,
  limited: boolean
) =>
  html`<div
    class="stage-data-tools"
    ?data-column-order-tools=${ordering !== undefined || pinning !== undefined}
  >
    ${state.remote ? nothing : gridFilter(state, locale.messages.gridFilter)}
    ${gridDensityTool(state, locale.messages)}
    ${
      columns.length > 1
        ? html`<details
            @toggle=${(event: Event) => {
              if (
                event.currentTarget instanceof HTMLDetailsElement &&
                !event.currentTarget.open
              ) {
                ordering?.cancel();
              }
            }}
          >
            <summary>${locale.messages.gridColumns}</summary>
            <div
              class="stage-data-columns"
              ?data-column-order=${ordering !== undefined || pinning !== undefined}
              @keydown=${ordering?.keyDown}
              @pointermove=${ordering?.pointerMove}
              @pointerup=${ordering?.pointerUp}
              @pointercancel=${ordering?.pointerCancel}
              @lostpointercapture=${ordering?.pointerCancel}
            >
              <ul class="stage-column-order-list">
                ${repeat(
                  columns,
                  (column) => column.id,
                  (column) => {
                    const checked = visible.includes(column);
                    return html`<li
                      data-order-column=${column.id}
                      data-order-marker=${ordering?.marker(column.id) ?? nothing}
                    >
                      <label>
                        <input
                          type="checkbox"
                          .checked=${live(checked)}
                          ?disabled=${column.id === fixedColumn || (checked && visible.length === 1)}
                          @change=${(event: Event) => {
                            if (
                              event.currentTarget instanceof HTMLInputElement
                            ) {
                              state.changeVisibility(
                                column.id,
                                event.currentTarget.checked
                              );
                            }
                          }}
                        />
                        ${column.label}
                      </label>
                      <div class="stage-column-controls">
                        ${pinning?.button(column) ?? nothing}
                        ${ordering?.item(column, locale, help) ?? nothing}
                      </div>
                    </li>`;
                  }
                )}
              </ul>
              ${ordering?.controls(locale, help) ?? nothing}
              ${limited ? html`<p class="stage-column-order-help" role="status">${locale.messages.gridPinLimited}</p>` : nothing}
            </div>
          </details>`
        : nothing
    }
  </div>`;

const gridOrder = (
  node: Grid,
  controller: ColumnOrder,
  { columnOrdering }: TableView
) => {
  const fixed = treeOf(node)?.column;
  const order = columnOrdering?.tables.get(node.id);
  const columns = layoutColumns(node, order);
  if (
    !order ||
    !columnOrdering ||
    columns.length - Number(fixed !== undefined) < 2
  ) {
    controller.update();
    return { columns, fixed, ordering: undefined };
  }
  controller.update({
    columns,
    fixed,
    ordering: columnOrdering,
    commit: (next) => {
      if (columnOrdering.tables.get(node.id) === order) {
        columnOrdering.onChange({
          documentId: columnOrdering.documentId,
          tableId: node.id,
          order: next
        });
      }
    }
  });
  return { columns, fixed, ordering: controller };
};

const enabledRange = (node: Grid, state: DataGridState) => {
  if (
    !state.remote &&
    typeof node.dataGrid === "object" &&
    "cellRange" in node.dataGrid &&
    node.dataGrid.cellRange
  ) {
    return state.cellRange;
  }
  state.cellRange.reset();
  return undefined;
};

const gridTreeHelp = (
  tree: RowProjection["tree"],
  id: string,
  messages: TableView["locale"]["messages"]
) =>
  tree
    ? html`<p class="stage-data-tree-help" id=${id}>
        ${messages.gridTreeHelp}
      </p>`
    : nothing;

const gridRangeFooter = (
  help: string,
  selection: ReturnType<CellRange["update"]> | undefined,
  { messages, number }: TableView["locale"]
) => {
  if (!selection) {
    return nothing;
  }
  const { bounds } = selection;
  return html`<div class="stage-data-range-footer">
    <span id=${help}>${messages.gridRangeHelp}</span>
    <span role="status">
      ${
        bounds
          ? messages.gridRangeCount(
              number(bounds.bottom - bounds.top + 1),
              number(bounds.last - bounds.first + 1)
            )
          : messages.gridRangeEmpty
      }
    </span>
  </div>`;
};

const gridRange = (
  node: Grid,
  state: DataGridState,
  entries: Entry[],
  visible: ReturnType<typeof layoutColumns>,
  { start, end }: ReturnType<DataGridState["window"]>,
  view: TableView
) => {
  const range = enabledRange(node, state);
  const selection = range?.update(entries, visible, start, end);
  const copy = state.clipboard.render(
    node.id,
    range,
    selection?.bounds !== undefined,
    view
  );
  const paste = state.paste.render(node.id, range, view, visible);
  const shortcuts = [copy && "Control+C Meta+C", paste && "Control+V Meta+V"]
    .filter(Boolean)
    .join(" ");
  return {
    range,
    selection,
    copy,
    shortcuts: shortcuts || nothing,
    pasteHandler: paste?.paste,
    pasteControls: paste?.controls
  };
};

const gridSizing = (
  node: Grid,
  visible: ReturnType<typeof layoutColumns>,
  controller: ColumnResize,
  { columnSizing, locale }: TableView,
  fixedWidths: boolean
) => {
  const source = columnSizing?.tables.get(node.id);
  if (!source && !fixedWidths) {
    controller.reconcile();
    return undefined;
  }
  const widths = new Map(
    visible.map(({ id, minWidth }) => [
      id,
      gridColumnWidth(source?.get(id), minWidth ?? defaultGridColumnWidth)
    ])
  );
  controller.reconcile(widths, columnSizing);
  const width = (column: string) => {
    const original = widths.get(column) ?? defaultGridColumnWidth;
    return controller.width(column, original);
  };
  let total = node.actionsLabel === undefined ? 0 : defaultGridColumnWidth;
  for (const { id } of visible) {
    total += width(id);
  }
  return {
    total: `${total}px`,
    pixels: width,
    width: (id: string) => `${width(id)}px`,
    handle: (column: (typeof visible)[number]) =>
      source && columnSizing
        ? controller.handle(column, widths.get(column.id), locale, (size) => {
            columnSizing.onChange({
              documentId: columnSizing.documentId,
              tableId: node.id,
              columnId: column.id,
              width: size
            });
          })
        : nothing,
    resizable: source !== undefined
  };
};

const gridColgroup = (
  visible: ReturnType<typeof layoutColumns>,
  actionsLabel: string | undefined,
  sizing: ReturnType<typeof gridSizing>
) =>
  html`<colgroup>
    ${repeat(
      visible,
      (column) => column.id,
      ({ id: column, minWidth }) =>
        html`<col
          style=${styleMap({
            width:
              sizing?.width(column) ??
              (minWidth === undefined ? undefined : `${minWidth}px`)
          })}
        />`
    )}
    ${
      actionsLabel === undefined
        ? nothing
        : html`<col
            style=${styleMap({ width: sizing ? `${defaultGridColumnWidth}px` : undefined })}
          />`
    }
  </colgroup>`;

const gridDisplay = (node: Grid, state: DataGridState, view: TableView) => {
  const { columns, fixed, ordering } = gridOrder(node, state.columnOrder, view);
  const pinning = columnPins(node.id, columns, view.locale, view.columnPinning);
  const shown = columns.filter(
    ({ id }) => id === fixed || !state.hidden.has(id)
  );
  const candidates = shown.length ? shown : columns.slice(0, 1);
  const pins = candidates.filter(({ id }) => pinning?.pinned.has(id) === true);
  const visible =
    pins.length > 0
      ? [
          ...candidates.filter(({ id }) => id === fixed),
          ...pins.filter(({ id }) => id !== fixed),
          ...candidates.filter(
            ({ id }) => id !== fixed && pinning?.pinned.has(id) !== true
          )
        ]
      : candidates;
  const sizing = gridSizing(
    node,
    visible,
    state.columnResize,
    view,
    pins.length > 0
  );
  const starts = new Map<string, number>();
  let width = 0;
  const budget = Math.max(0, state.viewportWidth - 96);
  if (sizing) {
    for (const { id } of pins) {
      const pixels = sizing.pixels(id);
      if (width + pixels > budget) {
        break;
      }
      starts.set(id, width);
      width += pixels;
    }
  }
  const edge = [...starts.keys()].at(-1);
  return {
    columns,
    fixed,
    ordering,
    pinning,
    visible,
    sizing,
    starts,
    edge,
    width,
    limited: state.viewportWidth > 0 && starts.size < pins.length
  };
};

const pinStyle = (start: number | undefined) => ({
  insetInlineStart: start === undefined ? undefined : `${start}px`
});

const blockCount = (
  block: GridBlockView,
  node: Grid,
  state: DataGridState,
  { messages, number }: TableView["locale"]
) => {
  if (block.status === "loading") {
    return html`<span role="status">${messages.gridBlockLoading}</span>`;
  }
  if (block.status === "error") {
    return html`<span role="alert">${messages.gridBlockError}</span>
      <button
        type="button"
        @click=${() => {
          state.retryBlock(block.identity);
        }}
      >
        ${messages.gridBlockRetry}
      </button>`;
  }
  if (block.status === "unavailable") {
    return html`<span role="alert">${messages.gridBlockUnavailable}</span>`;
  }
  return html`<span role="status"
    >${
      block.rows.length
        ? messages.gridCount(
            number(block.rows.length),
            number(block.page?.total ?? 0)
          )
        : (node.empty ?? messages.gridEmpty)
    }</span
  >`;
};

const guardedBlockView = (
  view: TableView,
  block?: GridBlockView
): TableView => {
  if (!block) {
    return view;
  }
  return {
    ...view,
    emit: (event) => {
      if (block.current()) {
        view.emit(event);
      }
    }
  };
};

const gridSource = (node: Grid, state: DataGridState, view: TableView) => {
  const block = state.blocks.update(node, view.gridBlocks);
  state.syncBlocks(block);
  state.syncView(node, block ? undefined : view.gridView);
  const rowView = guardedBlockView(view, block);
  const { locale } = rowView;
  const { messages, number } = locale;
  const projection: RowProjection = block
    ? { count: block.rows.length, entries: block.rows.map(rowEntry) }
    : state.rows(node, view);
  const { count: matched, entries: allEntries, tree } = projection;
  const { entries, page } = block
    ? { entries: allEntries, page: block.page }
    : state.sourcePages.project(allEntries, sourcePageSize(node));
  const rowOffset = pageOffset(page);
  const pagination = gridPageControls(page, locale, (next) => {
    if (block) {
      state.blocks.select(next, block.identity);
    } else {
      state.sourcePages.select(next);
      state.resetScroll();
    }
  });
  const footer = block
    ? blockCount(block, node, state, locale)
    : html`<p role="status">
        ${
          matched
            ? messages.gridCount(number(matched), number(node.rows.length))
            : (node.empty ?? messages.gridEmpty)
        }
      </p>`;
  return {
    block,
    rowView,
    tree,
    entries,
    allEntries,
    rowOffset,
    pagination,
    rowCount: (block ? (block.page?.total ?? 0) : allEntries.length) + 1,
    busy: block?.status === "loading" ? "true" : nothing,
    footer
  };
};

const dataGrid = (
  node: Grid,
  id: string,
  state: DataGridState,
  view: TableView
) => {
  const {
    block,
    rowView,
    tree,
    entries,
    allEntries,
    rowOffset,
    pagination,
    rowCount,
    busy,
    footer
  } = gridSource(node, state, view);
  const { locale, emit } = rowView;
  const { messages } = locale;
  const {
    columns,
    fixed,
    ordering,
    pinning,
    visible,
    sizing,
    starts,
    edge,
    width,
    limited
  } = gridDisplay(node, state, view);
  const window = state.window(entries.length);
  const { start, end, rowSize } = window;
  state.tree.update(tree);
  const treeTabStop = state.tree.tabStop(start, end);
  const grouping = groupingOf(node);
  const labels = new Map(columns.map((column) => [column.id, column.label]));
  const count = visible.length + Number(node.actionsLabel !== undefined);
  const { range, selection, copy, shortcuts, pasteHandler, pasteControls } =
    gridRange(node, state, entries, visible, window, view);
  const exportControl =
    block || tree || grouping
      ? state.exporter.reset()
      : state.exporter.render(node, allEntries, visible, view);
  const help = `${id}-cell-range-help`;
  const treeHelp = `${id}-tree-help`;
  const describedBy = [tree && treeHelp, range && help]
    .filter(Boolean)
    .join(" ");
  return html`<section
    class="stage-data-grid"
    data-density=${state.density ?? nothing}
    @keydown=${copy?.keyDown}
    @paste=${pasteHandler}
  >
    <h2 id=${id}>${node.title}</h2>
    ${gridColumnsTool(columns, visible, fixed, state, locale, ordering, `${id}-column-order-help`, pinning, limited)}
    ${gridViewport(
      id,
      state,
      html`
        <table
          aria-labelledby=${id}
          role=${gridRole(tree, range)}
          @focusin=${tree && state.tree.focusIn}
          aria-multiselectable=${range ? "true" : nothing}
          aria-keyshortcuts=${shortcuts}
          aria-describedby=${describedBy || nothing}
          aria-rowcount=${rowCount}
          aria-busy=${busy}
          style=${styleMap(
            sizing
              ? { inlineSize: sizing.total }
              : {
                  minInlineSize: tableWidth(
                    visible,
                    node.actionsLabel !== undefined
                  )
                }
          )}
        >
          ${gridColgroup(visible, node.actionsLabel, sizing)}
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
                  const sortButton = html`<button
                    type="button"
                    aria-description=${messages.gridSortable}
                    @click=${() => {
                      state.changeSort(
                        direction === "descending"
                          ? undefined
                          : {
                              column: column.id,
                              direction: direction ? "descending" : "ascending"
                            }
                      );
                    }}
                  >
                    <span>${column.label}</span>
                    <span aria-hidden="true"
                      >${direction ? sortMarks[direction] : "↕"}</span
                    >
                  </button>`;
                  const heading = block
                    ? html`<span>${column.label}</span>`
                    : sortButton;
                  return html`<th
                    scope="col"
                    aria-sort=${direction ?? nothing}
                    ?data-grid-pinned=${starts.has(column.id)}
                    ?data-grid-pin-edge=${edge === column.id}
                    style=${styleMap(pinStyle(starts.get(column.id)))}
                  >
                    ${sizing?.resizable === true ? html`<div class="stage-data-resizable-header">${heading}${sizing.handle(column)}</div>` : heading}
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
          <tbody
            @click=${(event: Event) => {
              if (block && !block.current()) {
                event.preventDefault();
              }
            }}
          >
            ${gridSpacer(start * rowSize, count)}
            ${repeat(
              entries.slice(start, end),
              (entry) =>
                entry.kind === "group"
                  ? `group:${entry.group.id}`
                  : `row:${entry.row.id}`,
              (entry, offset) => {
                const rowIndex = rowOffset + start + offset + 2;
                if (entry.kind === "group") {
                  return groupRow(entry, rowIndex, count, labels, state, view);
                }
                const { row } = entry;
                const branch = "level" in entry ? entry : undefined;
                return html`<tr
                  aria-rowindex=${rowIndex}
                  data-row=${row.id}
                  ?data-tree-row=${branch !== undefined}
                  tabindex=${treeTabIndex(branch, treeTabStop)}
                  aria-level=${branch?.level ?? nothing}
                  aria-posinset=${branch?.position ?? nothing}
                  aria-setsize=${branch?.siblings ?? nothing}
                  aria-expanded=${branch?.expanded ?? nothing}
                >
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
                        ?data-grid-pinned=${starts.has(column)}
                        ?data-grid-pin-edge=${edge === column}
                        style=${styleMap(pinStyle(starts.get(column)))}
                        data-range-column=${selectable ? column : nothing}
                        tabindex=${selectable?.tabIndex(row.id, column) ?? nothing}
                        aria-selected=${selectable?.selected(row.id, column) ?? nothing}
                      >
                        <div class="stage-data-cell">
                          ${
                            branch && column === fixed
                              ? treeLabel(
                                  branch,
                                  cell,
                                  node.id,
                                  state.tree,
                                  view
                                )
                              : tableCell(cell, row.id, node.id, rowView)
                          }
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
      (selection?.hasTabStop ?? false) || treeTabStop !== undefined,
      tree ? { id: node.id, navigation: state.tree } : undefined,
      width > 0
        ? {
            width,
            layout: JSON.stringify(
              visible.map(({ id: key }) => [
                key,
                starts.get(key),
                sizing?.pixels(key)
              ])
            )
          }
        : undefined
    )}
    ${gridTreeHelp(tree, treeHelp, messages)}
    ${gridRangeFooter(help, selection, locale)} ${copy?.controls ?? nothing}
    ${pasteControls} ${exportControl} ${pagination}
    <div class="stage-data-count">${footer}</div>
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
    state?.blocks.dispose();
    state?.syncBlocks();
    state?.syncView(node);
    state?.sourcePages.reset();
    state?.resetSelection();
    state?.columnResize.reconcile();
    state?.columnOrder.update();
    state?.tree.update();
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
  const hierarchy = treeOf(node);
  const rows = hierarchy
    ? treeRows(
        node.rows,
        node.rows,
        true,
        new Set(),
        (siblings) => siblings
      ).entries.map(({ row }) => row)
    : node.rows;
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
      rows: sections ? rows : rows.map(orderCells)
    },
    view,
    sections
  );
};

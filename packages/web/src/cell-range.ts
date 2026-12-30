import { Projection, same } from "./cell-range-projection.js";
import type {
  Address,
  Column,
  GridEntry,
  Range
} from "./cell-range-projection.js";

const addressOf = (
  element: Element | null | undefined
): Address | undefined => {
  if (element?.closest("[data-tree-toggle]")) {
    return undefined;
  }
  const cell = element?.closest<HTMLElement>("td[data-range-column]");
  const row = cell?.closest<HTMLElement>("tr")?.dataset.row;
  const column = cell?.dataset.rangeColumn;
  if (row !== undefined && column !== undefined) {
    return { row, column };
  }
  return undefined;
};

const cellSelector = ({ row, column }: Address) =>
  `tr[data-row="${CSS.escape(row)}"] td[data-range-column="${CSS.escape(column)}"]`;

const arrows = new Map<string, readonly [number, number]>([
  ["ArrowUp", [-1, 0]],
  ["ArrowDown", [1, 0]],
  ["ArrowLeft", [0, -1]],
  ["ArrowRight", [0, 1]]
]);

const gridKeyTarget = ({
  currentTarget,
  target,
  altKey,
  metaKey,
  defaultPrevented
}: KeyboardEvent) => {
  if (
    !(currentTarget instanceof HTMLElement) ||
    !(target instanceof HTMLElement) ||
    (target !== currentTarget && !target.matches("td[data-range-column]")) ||
    altKey ||
    metaKey ||
    defaultPrevented
  ) {
    return undefined;
  }
  return { viewport: currentTarget, target };
};

const move = (
  projection: Projection,
  { row, column }: { row: number; column: number },
  key: string,
  ctrl: boolean,
  rtl: boolean
) => {
  if (key === "Home" || key === "End") {
    return projection.edge(key === "End", ctrl ? undefined : row);
  }
  const step = arrows.get(key);
  if (ctrl || !step) {
    return undefined;
  }
  const [dy, dx] = step;
  const inline = rtl ? -dx : dx;
  return projection.step(row + dy, column + inline, dy, inline);
};

const revealRangeCell = (
  viewport: HTMLElement,
  element: HTMLElement,
  target = element
) => {
  const cell = target.getBoundingClientRect();
  const region = viewport.getBoundingClientRect();
  const style = getComputedStyle(viewport);
  const rtl = style.direction === "rtl";
  const pinned = Object.hasOwn(element.dataset, "gridPinned")
    ? 0
    : Number(style.scrollPaddingInlineStart.replace(/px$/u, "")) || 0;
  const left = region.left + viewport.clientLeft + (rtl ? 0 : pinned);
  const right =
    region.left +
    viewport.clientLeft +
    viewport.clientWidth -
    (rtl ? pinned : 0);
  if (cell.width > right - left) {
    viewport.scrollLeft += rtl ? cell.right - right : cell.left - left;
  } else if (cell.left < left) {
    viewport.scrollLeft += cell.left - left;
  } else if (cell.right > right) {
    viewport.scrollLeft += cell.right - right;
  }
};

export const trackPinnedCellFocus = (active: Element | null, root: Node) => {
  const cell = active?.closest<HTMLElement>("th[scope=col], td");
  const viewport = cell?.closest<HTMLElement>(".stage-data-viewport");
  if (!(active instanceof HTMLElement) || !cell || !viewport) {
    return undefined;
  }
  const layout = viewport.dataset.gridPinLayout;
  return () => {
    const current =
      root instanceof ShadowRoot
        ? root.activeElement
        : cell.ownerDocument.activeElement;
    if (
      active === current &&
      viewport.contains(cell) &&
      layout !== viewport.dataset.gridPinLayout
    ) {
      revealRangeCell(viewport, cell, active);
    }
  };
};

export class CellRange {
  #current: Range | null = null;
  #projection?: Projection;
  #entries?: readonly GridEntry[];
  #columnsKey = "";
  #tabStop?: Address;
  #drag?: number;

  readonly #refresh: () => void;
  readonly #reveal: (index: number) => void;

  constructor(refresh: () => void, reveal: (index: number) => void) {
    this.#refresh = refresh;
    this.#reveal = reveal;
  }

  text(display: Parameters<Projection["text"]>[1]) {
    return this.#projection?.text(this.#current, display);
  }

  pasteTarget(element: HTMLElement, rectangle: readonly (readonly string[])[]) {
    const projection = this.#projection;
    const anchor = addressOf(element);
    const origin = anchor && projection?.position(anchor);
    if (!projection || !origin) {
      return undefined;
    }
    const cells: { rowId: string; columnId: string; text: string }[] = [];
    for (const [y, row] of rectangle.entries()) {
      for (const [x, text] of row.entries()) {
        const target = projection.match(origin.row + y, origin.column + x);
        if (!target) {
          return undefined;
        }
        cells.push({ rowId: target.row, columnId: target.column, text });
      }
    }
    return { projection, cells };
  }

  pasteCurrent({ projection }: { projection: Projection }) {
    return this.#projection === projection;
  }

  reset() {
    this.#current = null;
    this.#projection = undefined;
    this.#entries = undefined;
    this.#tabStop = undefined;
    this.#drag = undefined;
  }

  update(
    entries: readonly GridEntry[],
    columns: readonly Column[],
    start: number,
    end: number
  ) {
    const key = JSON.stringify(columns.map(({ id, index }) => [id, index]));
    if (
      entries !== this.#entries ||
      key !== this.#columnsKey ||
      !this.#projection
    ) {
      this.#entries = entries;
      this.#columnsKey = key;
      this.#projection = new Projection(entries, columns);
      this.#current = this.#projection.reconcile(this.#current);
    }
    const projection = this.#projection;
    const active = this.#current?.active;
    const position = active && projection.position(active);
    const entry = position && projection.rows[position.row].entryIndex;
    const tab =
      entry !== undefined && entry >= start && entry < end
        ? active
        : projection.firstInWindow(start, end);
    this.#tabStop = tab;
    const bounds = projection.bounds(this.#current);
    return {
      bounds,
      hasTabStop: tab !== undefined,
      tabIndex: (row: string, column: string) =>
        tab?.row === row && tab.column === column ? 0 : -1,
      selected: (row: string, column: string) => {
        const y = projection.rowPositions.get(row);
        const x = projection.columnPositions.get(column);
        return (
          bounds !== undefined &&
          x !== undefined &&
          y !== undefined &&
          x >= bounds.first &&
          x <= bounds.last &&
          y >= bounds.top &&
          y <= bounds.bottom
        );
      }
    };
  }

  #select(cell: Address, extend: boolean, viewport: HTMLElement) {
    const projection = this.#projection;
    const position = projection?.position(cell);
    if (!projection || !position) {
      return;
    }
    const anchor = extend
      ? (this.#current?.anchor ?? this.#current?.active ?? cell)
      : cell;
    if (
      !same(this.#current?.active, cell) ||
      !same(this.#current?.anchor, anchor)
    ) {
      this.#current = { anchor, active: cell };
      this.#refresh();
    }
    this.#focus(cell, projection.rows[position.row].entryIndex, viewport);
  }

  #focus(cell: Address, entry: number, viewport: HTMLElement) {
    this.#reveal(entry);
    queueMicrotask(() => {
      const element = viewport.querySelector<HTMLElement>(cellSelector(cell));
      const root = viewport.getRootNode();
      const active =
        root instanceof ShadowRoot
          ? root.activeElement
          : viewport.ownerDocument.activeElement;
      if (!element || !active || !viewport.contains(active)) {
        return;
      }
      element.focus({ preventScroll: true });
      revealRangeCell(viewport, element);
    });
  }

  readonly focusIn = (event: FocusEvent) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const cell = addressOf(event.target);
    if (cell && !same(this.#current?.active, cell)) {
      this.#current = { active: cell, anchor: null };
      this.#refresh();
    }
  };

  readonly keyDown = (event: KeyboardEvent) => {
    const origin = gridKeyTarget(event);
    const projection = this.#projection;
    if (!origin || !projection) {
      return;
    }
    const { viewport, target } = origin;
    const { key } = event;
    const active =
      addressOf(target) ??
      this.#current?.active ??
      this.#tabStop ??
      projection.firstInWindow(0, Number.POSITIVE_INFINITY);
    const position = active && projection.position(active);
    if (!active || !position) {
      return;
    }
    if (key === "Escape" && this.#current?.anchor) {
      event.preventDefault();
      this.#current = { active, anchor: null };
      this.#refresh();
      return;
    }
    const rtl = getComputedStyle(viewport).direction === "rtl";
    const next = move(projection, position, key, event.ctrlKey, rtl);
    if (next) {
      event.preventDefault();
      if (event.shiftKey && !this.#current) {
        this.#current = { active, anchor: null };
      }
      this.#select(next, event.shiftKey, viewport);
    } else if (key === "Home" || key === "End" || arrows.has(key)) {
      event.preventDefault();
    }
  };

  readonly pointerDown = (event: PointerEvent) => {
    const viewport = event.currentTarget;
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === "touch" ||
      !(viewport instanceof HTMLElement) ||
      !(event.target instanceof Element)
    ) {
      return;
    }
    const cell = addressOf(event.target);
    if (cell) {
      event.preventDefault();
      this.#drag = event.pointerId;
      viewport.setPointerCapture(event.pointerId);
      // The deferred focus can then detect a host that deliberately moves focus away.
      viewport.focus({ preventScroll: true });
      this.#select(cell, event.shiftKey, viewport);
    }
  };

  readonly pointerMove = (event: PointerEvent) => {
    const viewport = event.currentTarget;
    if (this.#drag !== event.pointerId || !(viewport instanceof HTMLElement)) {
      return;
    }
    const root = viewport.getRootNode();
    const target =
      root instanceof ShadowRoot
        ? root.elementFromPoint(event.clientX, event.clientY)
        : viewport.ownerDocument.elementFromPoint(event.clientX, event.clientY);
    const cell = viewport.contains(target) ? addressOf(target) : undefined;
    if (cell && !same(this.#current?.active, cell)) {
      this.#select(cell, true, viewport);
    }
  };

  readonly pointerEnd = (event: PointerEvent) => {
    if (this.#drag === event.pointerId) {
      this.#drag = undefined;
    }
  };

  readonly click = (event: MouseEvent) => {
    const viewport = event.currentTarget;
    if (
      !(viewport instanceof HTMLElement) ||
      !(event.target instanceof Element) ||
      (event.detail !== 0 &&
        !(event instanceof PointerEvent && event.pointerType === "touch"))
    ) {
      return;
    }
    const cell = addressOf(event.target);
    if (cell) {
      viewport.focus({ preventScroll: true });
      this.#select(cell, event.shiftKey, viewport);
    }
  };
}

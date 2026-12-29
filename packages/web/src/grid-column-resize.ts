import type { StageDocument } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import type { TableView } from "./presentation.js";

export interface GridColumnResize {
  documentId: string;
  tableId: string;
  columnId: string;
  width: number;
}

export interface GridColumnSizing {
  documentId: string;
  tables: ReadonlyMap<string, ReadonlyMap<string, number>>;
  onChange: (change: GridColumnResize) => void;
}

export interface GridColumnSizingView extends GridColumnSizing {
  document: StageDocument;
  policy: GridColumnSizing;
}

const minimum = 96;
const maximum = 960;
const increment = 16;
export const defaultGridColumnWidth = 144;

const clamp = (width: number) =>
  Math.min(maximum, Math.max(minimum, Math.round(width)));

export const gridColumnWidth = (
  preferred: number | undefined,
  fallback: number
) =>
  preferred !== undefined && Number.isFinite(preferred)
    ? clamp(preferred)
    : fallback;

interface Drag {
  pointer: number;
  handle: HTMLElement;
  column: string;
  start: number;
  original: number;
  width: number;
  direction: number;
}

const dragWidth = (event: PointerEvent, drag: Drag) =>
  clamp(drag.original + (event.clientX - drag.start) * drag.direction);

interface Column {
  id: string;
  label: string;
}

export class ColumnResize {
  #drag?: Drag;
  #document?: StageDocument;
  #policy?: GridColumnSizing;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  reconcile(
    widths?: ReadonlyMap<string, number>,
    sizing?: GridColumnSizingView
  ) {
    const drag = this.#drag;
    if (
      drag &&
      (widths?.get(drag.column) !== drag.original ||
        sizing?.document !== this.#document ||
        sizing?.policy !== this.#policy)
    ) {
      this.#clear(drag);
    }
    this.#document = sizing?.document;
    this.#policy = sizing?.policy;
  }

  #clear(drag: Drag) {
    this.#drag = undefined;
    if (drag.handle.hasPointerCapture(drag.pointer)) {
      drag.handle.releasePointerCapture(drag.pointer);
    }
  }

  width(id: string, original: number) {
    return this.#drag?.column === id ? this.#drag.width : original;
  }

  #start(event: PointerEvent, id: string, original: number) {
    const handle = event.currentTarget;
    if (
      !(handle instanceof HTMLElement) ||
      event.button !== 0 ||
      !event.isPrimary ||
      !event.isTrusted
    ) {
      return;
    }
    event.preventDefault();
    if (this.#drag) {
      this.#clear(this.#drag);
    }
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    this.#drag = {
      pointer: event.pointerId,
      handle,
      column: id,
      start: event.clientX,
      original,
      width: original,
      direction: getComputedStyle(handle).direction === "rtl" ? -1 : 1
    };
    this.#refresh();
  }

  #finish(event: PointerEvent, id: string, change: (width: number) => void) {
    const drag = this.#drag;
    if (drag?.pointer !== event.pointerId || drag.column !== id) {
      return;
    }
    this.#clear(drag);
    this.#refresh();
    const width = dragWidth(event, drag);
    if (width !== drag.original) {
      change(width);
    }
  }

  readonly #cancel = (event: PointerEvent) => {
    if (
      this.#drag?.pointer === event.pointerId &&
      this.#drag.handle === event.currentTarget
    ) {
      this.#clear(this.#drag);
      this.#refresh();
    }
  };

  #keyboard(
    event: KeyboardEvent,
    original: number,
    change: (width: number) => void
  ) {
    const handle = event.currentTarget;
    if (
      !(handle instanceof HTMLElement) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    if (this.#drag) {
      if (event.key === "Escape" && this.#drag.handle === handle) {
        event.preventDefault();
        this.#clear(this.#drag);
        this.#refresh();
      }
      return;
    }
    const direction = getComputedStyle(handle).direction === "rtl" ? -1 : 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": {
        next = original - increment * direction;
        break;
      }
      case "ArrowRight": {
        next = original + increment * direction;
        break;
      }
      case "Home": {
        next = minimum;
        break;
      }
      case "End": {
        next = maximum;
        break;
      }
      default: {
        return;
      }
    }
    event.preventDefault();
    const width = clamp(next);
    if (width !== original) {
      change(width);
      handle.ownerDocument.defaultView?.requestAnimationFrame(() => {
        if (handle.matches(":focus")) {
          handle.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
    }
  }

  handle(
    column: Column,
    original: number | undefined,
    { messages, number }: TableView["locale"],
    change: ((width: number) => void) | undefined
  ) {
    if (original === undefined || !change) {
      return nothing;
    }
    const width = this.width(column.id, original);
    return html`<span
      class="stage-data-resize"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label=${messages.resizeColumn(column.label)}
      aria-valuemin=${minimum}
      aria-valuemax=${maximum}
      aria-valuenow=${width}
      aria-valuetext=${messages.columnPixels(number(width))}
      @pointerdown=${(event: PointerEvent) => {
        this.#start(event, column.id, original);
      }}
      @pointermove=${(event: PointerEvent) => {
        const drag = this.#drag;
        if (drag?.pointer === event.pointerId && drag.column === column.id) {
          const next = dragWidth(event, drag);
          if (next !== drag.width) {
            drag.width = next;
            this.#refresh();
          }
        }
      }}
      @pointerup=${(event: PointerEvent) => {
        this.#finish(event, column.id, change);
      }}
      @pointercancel=${this.#cancel}
      @lostpointercapture=${this.#cancel}
      @keydown=${(event: KeyboardEvent) => {
        this.#keyboard(event, original, change);
      }}
    ></span>`;
  }
}

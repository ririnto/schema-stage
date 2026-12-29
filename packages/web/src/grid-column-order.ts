import type { StageDocument } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import type { TableView } from "./presentation.js";

export interface GridColumnOrderChange {
  documentId: string;
  tableId: string;
  order: readonly string[];
}

export interface GridColumnOrdering {
  documentId: string;
  tables: ReadonlyMap<string, readonly string[]>;
  onChange: (change: GridColumnOrderChange) => void;
}

export interface GridColumnOrderingView extends GridColumnOrdering {
  document: StageDocument;
  policy: GridColumnOrdering;
}

interface Column {
  id: string;
  label: string;
}

interface OrderView {
  columns: readonly Column[];
  fixed?: string;
  ordering: GridColumnOrderingView;
  commit: (order: readonly string[]) => void;
}

interface Preview {
  source: string;
  target: number;
}

interface Pointer {
  id: number;
  source: string;
  start: number;
  capture?: HTMLElement;
}

const panelSelector = ".stage-data-columns";

const ids = ({ columns }: OrderView) => columns.map(({ id }) => id);

const orderHit = (panel: HTMLElement, event: PointerEvent) => {
  const list = panel.querySelector(".stage-column-order-list");
  const frame = list?.getBoundingClientRect();
  if (
    !list ||
    !frame ||
    event.clientX < frame.left ||
    event.clientX > frame.right ||
    event.clientY < frame.top ||
    event.clientY > frame.bottom
  ) {
    return undefined;
  }
  for (const item of list.querySelectorAll<HTMLElement>(
    "[data-order-column]"
  )) {
    const rect = item.getBoundingClientRect();
    if (event.clientY >= rect.top && event.clientY < rect.bottom) {
      return item.dataset.orderColumn;
    }
  }
  return undefined;
};

export class ColumnOrder {
  #view?: OrderView;
  #key = "";
  #preview?: Preview;
  #pointer?: Pointer;
  #ignoreClick = false;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  update(view?: OrderView) {
    const key = view ? JSON.stringify([view.fixed, ids(view)]) : "";
    if (
      view?.ordering.document !== this.#view?.ordering.document ||
      view?.ordering.policy !== this.#view?.ordering.policy ||
      key !== this.#key
    ) {
      this.#clear();
    }
    this.#view = view;
    this.#key = key;
  }

  #clear() {
    const pointer = this.#pointer;
    this.#pointer = undefined;
    this.#preview = undefined;
    if (pointer?.capture?.hasPointerCapture(pointer.id) === true) {
      pointer.capture.releasePointerCapture(pointer.id);
    }
  }

  cancel() {
    if (this.#preview || this.#pointer) {
      this.#clear();
      this.#refresh();
    }
  }

  #index(column: string) {
    return this.#view?.columns.findIndex(({ id }) => id === column) ?? -1;
  }

  #start(source: string) {
    this.#preview = { source, target: this.#index(source) };
    this.#refresh();
  }

  #move(target: number) {
    const view = this.#view;
    const preview = this.#preview;
    if (!view || !preview) {
      return;
    }
    const next = Math.min(
      view.columns.length - 1,
      Math.max(view.fixed === undefined ? 0 : 1, target)
    );
    if (next !== preview.target) {
      this.#preview = { ...preview, target: next };
      this.#refresh();
    }
  }

  #finish(panel: HTMLElement, apply: boolean) {
    const preview = this.#preview;
    const view = this.#view;
    if (!preview || !view) {
      return;
    }
    const index = this.#index(preview.source);
    this.#clear();
    panel
      .querySelector<HTMLElement>(
        `[data-order-move="${CSS.escape(preview.source)}"]`
      )
      ?.focus({ preventScroll: true });
    this.#refresh();
    if (apply && index !== preview.target && index !== -1) {
      const order = ids(view);
      order.splice(index, 1);
      order.splice(preview.target, 0, preview.source);
      view.commit(order);
    }
  }

  #activate(panel: HTMLElement, column: string) {
    if (this.#preview?.source === column) {
      this.#finish(panel, true);
    } else {
      this.#start(column);
    }
  }

  #click(event: MouseEvent, column: string) {
    // Touch grips handle taps on pointerup, before a synthesized click or
    // gesture recognizer can delay or suppress activation after a drag.
    if (event instanceof PointerEvent && event.pointerType === "touch") {
      return;
    }
    if (event.detail !== 0 && this.#ignoreClick) {
      this.#ignoreClick = false;
      return;
    }
    const panel =
      event.currentTarget instanceof HTMLElement
        ? event.currentTarget.closest<HTMLElement>(panelSelector)
        : null;
    if (panel) {
      this.#activate(panel, column);
    }
  }

  readonly keyDown = (event: KeyboardEvent) => {
    const { currentTarget, target } = event;
    const preview = this.#preview;
    if (
      !preview ||
      !(currentTarget instanceof HTMLElement) ||
      !(target instanceof HTMLElement)
    ) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.#finish(currentTarget, false);
      return;
    }
    if (
      target.dataset.orderMove !== preview.source ||
      this.#pointer?.capture ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    switch (event.key) {
      case "ArrowUp": {
        this.#move(preview.target - 1);
        break;
      }
      case "ArrowDown": {
        this.#move(preview.target + 1);
        break;
      }
      case "Home": {
        this.#move(0);
        break;
      }
      case "End": {
        this.#move(Number.POSITIVE_INFINITY);
        break;
      }
      default: {
        return;
      }
    }
    event.preventDefault();
  };

  #pointerDown(event: PointerEvent, source: string) {
    if (!event.isTrusted || !event.isPrimary || event.button !== 0) {
      return;
    }
    if (this.#pointer?.capture) {
      this.cancel();
    }
    this.#ignoreClick = false;
    this.#pointer = { id: event.pointerId, source, start: event.clientY };
  }

  readonly pointerMove = (event: PointerEvent) => {
    const pointer = this.#pointer;
    const panel = event.currentTarget;
    if (pointer?.id !== event.pointerId || !(panel instanceof HTMLElement)) {
      return;
    }
    if (!pointer.capture) {
      if (Math.abs(event.clientY - pointer.start) < 6) {
        return;
      }
      panel.setPointerCapture(event.pointerId);
      pointer.capture = panel;
      this.#ignoreClick = true;
      this.#start(pointer.source);
    }
    const target = orderHit(panel, event);
    if (target !== undefined) {
      this.#move(this.#index(target));
    }
  };

  readonly pointerUp = (event: PointerEvent) => {
    const pointer = this.#pointer;
    const panel = event.currentTarget;
    if (pointer?.id !== event.pointerId || !(panel instanceof HTMLElement)) {
      return;
    }
    const target = orderHit(panel, event);
    if (!pointer.capture) {
      this.#pointer = undefined;
      if (event.pointerType === "touch" && target === pointer.source) {
        this.#ignoreClick = true;
        this.#activate(panel, pointer.source);
      }
      return;
    }
    if (target !== undefined) {
      this.#move(this.#index(target));
    }
    this.#finish(panel, target !== undefined);
  };

  readonly pointerCancel = (event: PointerEvent) => {
    if (
      event.type === "lostpointercapture" &&
      event.target !== event.currentTarget
    ) {
      return;
    }
    if (this.#pointer?.id === event.pointerId) {
      this.cancel();
    }
  };

  item(column: Column, locale: TableView["locale"], help: string) {
    const view = this.#view;
    if (!view || view.fixed === column.id) {
      return nothing;
    }
    return html`<button
      type="button"
      class="stage-column-move"
      data-order-move=${column.id}
      aria-label=${locale.messages.moveColumn(column.label)}
      aria-describedby=${help}
      aria-pressed=${this.#preview?.source === column.id}
      @click=${(event: MouseEvent) => {
        this.#click(event, column.id);
      }}
      @pointerdown=${(event: PointerEvent) => {
        this.#pointerDown(event, column.id);
      }}
    >
      <span aria-hidden="true">↕</span>
    </button>`;
  }

  marker(column: string) {
    const preview = this.#preview;
    const index = this.#index(column);
    if (!preview || index !== preview.target) {
      return nothing;
    }
    const source = this.#index(preview.source);
    if (index === source) {
      return nothing;
    }
    return index > source ? "after" : "before";
  }

  controls({ messages, number }: TableView["locale"], help: string) {
    const preview = this.#preview;
    const view = this.#view;
    const status =
      preview && view
        ? messages.columnOrderPosition(
            view.columns[this.#index(preview.source)].label,
            number(preview.target + 1),
            number(view.columns.length)
          )
        : nothing;
    const apply = (event: Event, accepted: boolean) => {
      const panel =
        event.currentTarget instanceof HTMLElement
          ? event.currentTarget.closest<HTMLElement>(panelSelector)
          : null;
      if (panel) {
        this.#finish(panel, accepted);
      }
    };
    return html`<p id=${help} class="stage-column-order-help">
        ${messages.columnOrderHelp}
      </p>
      <p class="stage-column-order-status" role="status">${status}</p>
      ${
        preview && view
          ? html`<div class="stage-column-order-actions">
              <button
                type="button"
                aria-disabled=${preview.target <= (view.fixed === undefined ? 0 : 1)}
                @click=${() => {
                  this.#move(preview.target - 1);
                }}
              >
                ${messages.columnOrderEarlier}
              </button>
              <button
                type="button"
                aria-disabled=${preview.target >= view.columns.length - 1}
                @click=${() => {
                  this.#move(preview.target + 1);
                }}
              >
                ${messages.columnOrderLater}
              </button>
              <button
                type="button"
                @click=${(event: Event) => {
                  apply(event, true);
                }}
              >
                ${messages.columnOrderApply}
              </button>
              <button
                type="button"
                @click=${(event: Event) => {
                  apply(event, false);
                }}
              >
                ${messages.columnOrderCancel}
              </button>
            </div>`
          : nothing
      }`;
  }
}

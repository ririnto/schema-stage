import { html, nothing } from "lit-html";

import type { CellRange } from "./cell-range.js";
import { displayValue } from "./presentation.js";
import type { TableView } from "./presentation.js";

type Feedback =
  | "copyPending"
  | "copySucceeded"
  | "copyFailed"
  | "copyUnavailable";

const copyShortcut = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "c" &&
  event.ctrlKey !== event.metaKey &&
  !event.shiftKey &&
  !event.altKey &&
  !event.isComposing &&
  !event.defaultPrevented &&
  event.target instanceof HTMLElement &&
  event.target.matches("td[data-range-column], .stage-data-viewport");

export class GridClipboard {
  #feedback?: Feedback;
  #pending = false;
  #generation = 0;
  readonly #refresh: () => void;

  constructor(refresh: () => void) {
    this.#refresh = refresh;
  }

  #finish(result: Feedback, generation: number) {
    this.#pending = false;
    if (generation === this.#generation) {
      this.#feedback = result;
    }
    this.#refresh();
  }

  reset() {
    this.#feedback = undefined;
    this.#generation += 1;
  }

  async #copy(
    event: Event,
    id: string,
    range: CellRange,
    { draft, locale, canCopyGridRange }: TableView
  ) {
    if (
      !event.isTrusted ||
      this.#pending ||
      !(event.currentTarget instanceof HTMLElement) ||
      canCopyGridRange?.(id) !== true
    ) {
      return;
    }
    const { ownerDocument } = event.currentTarget;
    const generation = this.#generation;
    try {
      const text = range.text(({ value }) =>
        displayValue(draft, value, locale)
      );
      if (text === undefined) {
        return;
      }
      event.preventDefault();
      const clipboard = ownerDocument.defaultView?.navigator.clipboard;
      if (typeof clipboard?.writeText !== "function") {
        this.#finish("copyUnavailable", generation);
        return;
      }
      this.#pending = true;
      this.#feedback = "copyPending";
      // Start the platform write in the original user gesture.
      const write = clipboard.writeText(text);
      this.#refresh();
      await write;
      this.#finish("copySucceeded", generation);
    } catch {
      this.#finish("copyFailed", generation);
    }
  }

  render(
    id: string,
    range: CellRange | undefined,
    selected: boolean,
    view: TableView
  ) {
    if (!range || view.canCopyGridRange?.(id) !== true) {
      this.reset();
      return undefined;
    }
    const { messages } = view.locale;
    return {
      keyDown: async (event: KeyboardEvent) => {
        if (copyShortcut(event) && !event.repeat) {
          await this.#copy(event, id, range, view);
        }
      },
      controls: html`<div class="stage-data-copy">
        <button
          type="button"
          aria-disabled=${!selected || this.#pending}
          @click=${async (event: MouseEvent) => {
            await this.#copy(event, id, range, view);
          }}
        >
          ${messages.copySelection}
        </button>
        <span role="status"
          >${this.#feedback ? messages[this.#feedback] : nothing}</span
        >
      </div>`
    };
  }
}

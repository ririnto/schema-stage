import type { StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";

import type { TableView } from "./presentation.js";

export interface GridPage {
  index: number;
  pages: number;
  first: number;
  last: number;
  total: number;
}

export const sourcePageSize = ({
  dataGrid
}: Extract<StageNode, { type: "table" }>) =>
  typeof dataGrid === "object" && "pageSize" in dataGrid
    ? dataGrid.pageSize
    : undefined;

export const pageOffset = (page?: GridPage) =>
  Math.max(0, (page?.first ?? 1) - 1);

/** Preserve a stable projection for range selection and pending clipboard work. */
export class SourcePages<Entry> {
  #index = 0;
  #slice?: { source: Entry[]; size: number; index: number; rows: Entry[] };

  reset() {
    this.#index = 0;
    this.#slice = undefined;
  }

  select(index: number) {
    this.#index = index;
  }

  project(
    source: Entry[],
    size?: number
  ): { entries: Entry[]; page?: GridPage } {
    if (size === undefined) {
      this.reset();
      return { entries: source };
    }
    if (this.#slice?.size !== undefined && this.#slice.size !== size) {
      this.reset();
    }
    const pages = Math.max(1, Math.ceil(source.length / size));
    this.#index = Math.min(this.#index, pages - 1);
    const index = this.#index;
    const start = index * size;
    const previous = this.#slice;
    const entries =
      previous?.source === source &&
      previous.size === size &&
      previous.index === index
        ? previous.rows
        : source.slice(start, start + size);
    this.#slice = { source, size, index, rows: entries };
    return {
      entries,
      page: {
        index,
        pages,
        first: entries.length ? start + 1 : 0,
        last: start + entries.length,
        total: source.length
      }
    };
  }
}

export const gridPageControls = (
  page: GridPage | undefined,
  { messages, number }: TableView["locale"],
  change: (index: number) => void
) => {
  if (!page) {
    return nothing;
  }
  return html`<div class="stage-data-pages">
    <button
      type="button"
      aria-disabled=${page.index === 0}
      @click=${() => {
        if (page.index > 0) {
          change(page.index - 1);
        }
      }}
    >
      ${messages.gridPreviousPage}
    </button>
    <span role="status"
      >${messages.gridPage(number(page.index + 1), number(page.pages), number(page.first), number(page.last), number(page.total))}</span
    >
    <button
      type="button"
      aria-disabled=${page.index + 1 === page.pages}
      @click=${() => {
        if (page.index + 1 < page.pages) {
          change(page.index + 1);
        }
      }}
    >
      ${messages.gridNextPage}
    </button>
  </div>`;
};

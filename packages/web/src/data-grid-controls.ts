import { html, nothing } from "lit-html";
import type { TemplateResult } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { ref } from "lit-html/directives/ref.js";
import { styleMap } from "lit-html/directives/style-map.js";

import type { CellRange } from "./cell-range.js";
import type { DataGridState } from "./data-grid.js";
import { isGridDensity } from "./grid-view.js";
import type { SchemaStageMessages } from "./locale.js";
import type { TreeNavigation } from "./tree-navigation.js";

export const gridFilter = (
  state: DataGridState,
  label: string,
  afterInput?: () => void
) =>
  html`<label>
    ${label}
    <input
      type="search"
      .value=${live(state.query)}
      @input=${(event: InputEvent) => {
        if (event.currentTarget instanceof HTMLInputElement) {
          state.changeQuery(event.currentTarget.value);
          afterInput?.();
        }
      }}
    />
  </label>`;

export const gridDensityTool = (
  state: DataGridState,
  messages: SchemaStageMessages
) =>
  state.density === undefined
    ? nothing
    : html`<label class="stage-data-density">
        ${messages.gridDensity}
        <select
          .value=${live(state.density)}
          @change=${(event: Event) => {
            if (
              event.currentTarget instanceof HTMLSelectElement &&
              isGridDensity(event.currentTarget.value)
            ) {
              state.changeDensity(event.currentTarget.value);
            }
          }}
        >
          <option value="compact">${messages.gridDensityCompact}</option>
          <option value="comfortable">
            ${messages.gridDensityComfortable}
          </option>
          <option value="spacious">${messages.gridDensitySpacious}</option>
        </select>
      </label>`;

const gridKeyboard = (range?: CellRange, tree?: TreeNavigation) => {
  if (tree && range) {
    return (event: KeyboardEvent) => {
      tree.keyDown(event);
      range.keyDown(event);
    };
  }
  return tree?.keyDown ?? range?.keyDown;
};

export const gridViewport = (
  id: string,
  state: DataGridState | undefined,
  content: TemplateResult,
  grouped = false,
  range?: CellRange,
  hasTabStop = false,
  tree?: { id: string; navigation: TreeNavigation },
  pins?: { width: number; layout: string }
) =>
  html`<div
    class="stage-data-viewport"
    data-grid-pin-layout=${pins?.layout ?? nothing}
    style=${styleMap({ scrollPaddingInlineStart: pins ? `${pins.width}px` : undefined })}
    ?data-grouped=${grouped}
    data-tree-id=${tree?.id ?? nothing}
    role="region"
    aria-labelledby=${id}
    tabindex=${hasTabStop ? -1 : 0}
    ${ref(state?.attach)}
    @scroll=${state?.measure}
    @keydown=${gridKeyboard(range, tree?.navigation)}
    @focusin=${range?.focusIn}
    @pointerdown=${range?.pointerDown}
    @pointermove=${range?.pointerMove}
    @pointerup=${range?.pointerEnd}
    @pointercancel=${range?.pointerEnd}
    @lostpointercapture=${range?.pointerEnd}
    @click=${range?.click}
  >
    ${content}
  </div>`;

export const gridSpacer = (height: number, columns: number) =>
  height > 0
    ? html`<tr class="stage-data-spacer" aria-hidden="true">
        <td
          colspan=${columns}
          style=${styleMap({ height: `${height}px` })}
        ></td>
      </tr>`
    : nothing;

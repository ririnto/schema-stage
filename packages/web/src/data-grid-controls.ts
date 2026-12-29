import { html, nothing } from "lit-html";
import type { TemplateResult } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { ref } from "lit-html/directives/ref.js";
import { styleMap } from "lit-html/directives/style-map.js";

import type { DataGridState } from "./data-grid.js";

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
          state.query = event.currentTarget.value;
          afterInput?.();
          state.resetScroll();
        }
      }}
    />
  </label>`;

export const gridViewport = (
  id: string,
  state: DataGridState | undefined,
  content: TemplateResult,
  grouped = false
) =>
  html`<div
    class="stage-data-viewport"
    ?data-grouped=${grouped}
    role="region"
    aria-labelledby=${id}
    tabindex="0"
    ${ref(state?.attach)}
    @scroll=${state?.measure ?? nothing}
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

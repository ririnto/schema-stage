import type { StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { live } from "lit-html/directives/live.js";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import type { View } from "./view.js";

type Heatmap = Extract<StageNode, { type: "heatmap" }>;
type Cell = Heatmap["rows"][number]["cells"][number];

const directions = new Map([
  ["ArrowLeft", [0, -1]],
  ["ArrowRight", [0, 1]],
  ["ArrowUp", [-1, 0]],
  ["ArrowDown", [1, 0]]
]);

const focusCell = (button: HTMLButtonElement) => {
  for (const item of button
    .closest("table")
    ?.querySelectorAll<HTMLButtonElement>("button[data-heatmap-cell]") ?? []) {
    item.tabIndex = item === button ? 0 : -1;
  }
};

const moveFocus = (event: KeyboardEvent, current: () => boolean) => {
  if (
    !current() ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  ) {
    return;
  }
  const direction = directions.get(event.key);
  const button = event.currentTarget;
  if (!direction || !(button instanceof HTMLButtonElement)) {
    return;
  }
  const cell = button.closest("td");
  const row = cell?.closest("tr");
  const table = row?.closest("table");
  if (!cell || !row || !table) {
    return;
  }
  const [vertical, horizontal] = direction;
  let r = row.rowIndex + vertical;
  let c = cell.cellIndex + horizontal;
  while (r > 0 && r < table.rows.length && c > 0 && c < row.cells.length) {
    const next = table.rows[r]?.cells[c]?.querySelector<HTMLButtonElement>(
      "button[data-heatmap-cell]:enabled"
    );
    if (next) {
      event.preventDefault();
      next.focus();
      next.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    r += vertical;
    c += horizontal;
  }
};

const cellReading = (
  cell: Cell,
  node: Heatmap,
  { number, messages }: View["locale"]
) => ({
  state: messages.heatmapStates[cell.state],
  value: "value" in cell ? `${number(cell.value)} ${node.unit}` : undefined
});

const cellTint = (cell: Cell, { range }: Heatmap) =>
  cell.state === "measured"
    ? {
        "--heatmap-strength": `${((cell.value - range.minimum) / (range.maximum - range.minimum)) * 30}%`
      }
    : {};

export const heatmapView = (
  node: Heatmap,
  id: string,
  view: View,
  emit: (event: StageEvent) => void
) => {
  const { locale, current } = view;
  const eventName = node.event;
  const interactive = eventName !== undefined;
  const { number, messages } = locale;
  const columnLabels = new Map(
    node.columns.map(({ id: column, label }) => [column, label])
  );
  const rows = node.rows.map((row) => {
    const byColumn = new Map(row.cells.map((cell) => [cell.column, cell]));
    return {
      ...row,
      cells: node.columns.flatMap(({ id: column }) => {
        const cell = byColumn.get(column);
        return cell ? [cell] : [];
      })
    };
  });
  const allCells = rows.flatMap(({ cells }) => cells);
  const [selection] = rows.flatMap((row) =>
    row.cells
      .filter((cell) => cell.selected === true)
      .map((cell) => {
        const { value, state } = cellReading(cell, node, locale);
        return [row.label, columnLabels.get(cell.column), value, state]
          .filter(Boolean)
          .join(", ");
      })
  );
  const enabled = allCells.filter(({ disabled }) => disabled !== true);
  const tableId = `${id}:${view.draft.document.id}:heatmap`;
  const activeCell =
    view.active &&
    view.active instanceof HTMLElement &&
    view.active.closest("table")?.id === tableId
      ? view.active.dataset.heatmapCell
      : undefined;
  const tabstop =
    enabled.find((cell) => cell.id === activeCell) ??
    enabled.find((cell) => cell.selected === true) ??
    enabled[0];
  const renderCell = (cell: Cell, rowLabel: string, columnLabel: string) => {
    const { value, state } = cellReading(cell, node, locale);
    const content = html`<span>${value ?? "—"}</span><small>${state}</small>`;
    return html`<td
      role=${interactive ? "gridcell" : nothing}
      aria-selected=${interactive ? cell.selected === true : nothing}
      data-state=${cell.state}
      data-selected=${cell.selected === true ? "true" : nothing}
      style=${styleMap(cellTint(cell, node))}
    >
      ${
        interactive
          ? html`<button
              type="button"
              data-heatmap-cell=${cell.id}
              aria-label=${[rowLabel, columnLabel, value, state].filter(Boolean).join(", ")}
              tabindex=${live(tabstop?.id === cell.id ? "0" : "-1")}
              ?disabled=${cell.disabled === true}
              @focus=${(event: FocusEvent) => {
                if (
                  current() &&
                  event.currentTarget instanceof HTMLButtonElement
                ) {
                  focusCell(event.currentTarget);
                }
              }}
              @keydown=${(event: KeyboardEvent) => {
                moveFocus(event, current);
              }}
              @click=${() => {
                if (
                  current() &&
                  cell.disabled !== true &&
                  eventName !== undefined
                ) {
                  emit({
                    type: "select",
                    event: eventName,
                    cell: cell.id,
                    source: node.id
                  });
                }
              }}
            >
              ${content}
            </button>`
          : content
      }
    </td>`;
  };
  return html`<section class="stage-heatmap" aria-labelledby=${`${id}:title`}>
    <h2 id=${`${id}:title`}>${node.title}</h2>
    <p class="stage-heatmap-range">
      <span>${messages.heatmapRange}</span>
      <span>${number(node.range.minimum)}</span>
      <span class="stage-heatmap-scale" aria-hidden="true"></span>
      <span>${number(node.range.maximum)} ${node.unit}</span>
    </p>
    ${
      node.rows.length === 0
        ? html`<p>${messages.heatmapEmpty}</p>`
        : html`<div
            class="stage-heatmap-scroll"
            role="region"
            aria-labelledby=${`${id}:title`}
            tabindex=${tabstop !== undefined && interactive ? nothing : "0"}
          >
            <table
              id=${tableId}
              role=${interactive ? "grid" : nothing}
              aria-labelledby=${`${id}:title`}
              aria-describedby=${interactive ? `${id}:help` : nothing}
            >
              <thead>
                <tr>
                  <th scope="col">${messages.heatmapRows}</th>
                  ${repeat(
                    node.columns,
                    ({ id: column }) => column,
                    (column) => html`<th scope="col">${column.label}</th>`
                  )}
                </tr>
              </thead>
              <tbody>
                ${repeat(
                  rows,
                  ({ id: row }) => row,
                  (row) =>
                    html`<tr>
                      <th scope="row">${row.label}</th>
                      ${repeat(
                        row.cells,
                        (cell) => cell.id,
                        (cell) =>
                          renderCell(
                            cell,
                            row.label,
                            columnLabels.get(cell.column) ?? cell.column
                          )
                      )}
                    </tr>`
                )}
              </tbody>
            </table>
          </div>`
    }
    ${selection === undefined ? nothing : html`<p>${messages.heatmapSelection(selection)}</p>`}
    ${
      interactive && node.rows.length > 0
        ? html`<p id=${`${id}:help`}>${messages.heatmapHelp}</p>`
        : nothing
    }
  </section>`;
};

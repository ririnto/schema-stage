import { resolveValue } from "@schema-stage/core";
import type { StageDraft, StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";
import { styleMap } from "lit-html/directives/style-map.js";

import type { GridColumnOrderingView } from "./grid-column-order.js";
import type { GridColumnPinning } from "./grid-column-pin.js";
import type { GridColumnSizingView } from "./grid-column-resize.js";
import type { GridPasteView } from "./grid-paste.js";
import type { GridViewPolicy } from "./grid-view.js";
import type { StageLinks } from "./index.js";
import type { stageLocale } from "./locale.js";

type NodeOf<Type> = Extract<StageNode, { type: Type }>;
type Emit = (event: StageEvent) => void;

type Locale = ReturnType<typeof stageLocale>;
type TableNode = NodeOf<"table">;
type RowAction = NonNullable<TableNode["rows"][number]["actions"]>[number];

const attribute = (value: string | boolean | undefined) => value ?? nothing;

export const displayValue = (
  draft: StageDraft,
  value: Parameters<typeof resolveValue>[1],
  locale: Locale
) => {
  const resolved = resolveValue(draft, value);
  return typeof resolved === "number"
    ? locale.number(resolved)
    : String(resolved ?? "");
};

const parseDestination = (href: string, origin: string) => {
  if (href.startsWith("/")) {
    if (origin === "null" || href.startsWith("//")) {
      return null;
    }
    const url = new URL(href, origin);
    return url.origin === origin ? url : null;
  }
  return /^https?:\/\/[^/?#]/iu.test(href) ? new URL(href) : null;
};

const resolveLink = (
  links: StageLinks | undefined,
  destination: string,
  origin: string
) => {
  try {
    const entry = links?.get(destination);
    if (!entry) {
      return null;
    }
    const { href, newTab = false } = entry;
    if (
      typeof href !== "string" ||
      typeof newTab !== "boolean" ||
      /[\s\\\p{Cc}]/u.test(href)
    ) {
      return null;
    }
    const url = parseDestination(href, origin);
    if (!url || url.username || url.password) {
      return null;
    }
    if (
      url.protocol !== "https:" &&
      (url.protocol !== "http:" || url.origin !== origin || newTab)
    ) {
      return null;
    }
    return { href: url.href, newTab };
  } catch {
    return null;
  }
};

export const link = (
  label: string,
  destination: string,
  links: StageLinks | undefined,
  origin: string
) => {
  const approved = resolveLink(links, destination, origin);
  return approved
    ? html`<a
        class="stage-link"
        href=${approved.href}
        target=${approved.newTab ? "_blank" : "_self"}
        rel=${approved.newTab ? "noopener noreferrer" : nothing}
        >${label}</a
      >`
    : html`<span>${label}</span>`;
};

export const text = (
  node: NodeOf<"text">,
  draft: StageDraft,
  locale: Locale
) => {
  const value = displayValue(draft, node.value, locale);
  return node.variant === "title"
    ? html`<h1 class="stage-text stage-title" data-tone=${attribute(node.tone)}>
        ${value}
      </h1>`
    : html`<p
        class=${`stage-text stage-${node.variant ?? "body"}`}
        data-tone=${attribute(node.tone)}
      >
        ${value}
      </p>`;
};

const liveRoles = { polite: "status", assertive: "alert" } as const;

export const status = (node: NodeOf<"status">) =>
  html`<span
    class="stage-status"
    role=${node.live ? liveRoles[node.live.mode] : nothing}
    aria-label=${attribute(node.live?.name)}
    data-tone=${attribute(node.tone)}
    >${node.label}</span
  >`;

export const progress = (
  node: NodeOf<"progress">,
  id: string,
  { messages, number }: Locale
) => {
  const control = `${id}:progress`;
  const description = `${id}:annotation`;
  return html`<div class="stage-progress" data-tone=${attribute(node.tone)}>
    <div class="stage-progress-label">
      <label for=${control}>${node.label}</label>
      <span aria-hidden="true"
        >${node.value === undefined ? messages.progressIndeterminate : messages.progressPercent(number(node.value))}</span
      >
    </div>
    <progress
      id=${control}
      max="100"
      value=${node.value ?? nothing}
      aria-describedby=${node.annotation === undefined ? nothing : description}
    ></progress>
    ${node.annotation === undefined ? nothing : html`<small id=${description}>${node.annotation}</small>`}
  </div>`;
};

export const metric = (
  node: NodeOf<"metric">,
  draft: StageDraft,
  locale: Locale
) =>
  html`<div class="stage-metric" data-tone=${attribute(node.tone)}>
    <span>${node.label}</span>
    <strong>${displayValue(draft, node.value, locale)}</strong>
    ${node.annotation === undefined ? nothing : html`<small>${node.annotation}</small>`}
  </div>`;

export const button = (node: NodeOf<"button">, emit: Emit) =>
  html`<button
    type="button"
    class="stage-button"
    data-tone=${attribute(node.tone)}
    ?disabled=${node.disabled}
    aria-pressed=${attribute(node.pressed)}
    @click=${() => {
      emit({ type: "action", event: node.event, source: node.id });
    }}
  >
    ${node.label}
  </button>`;

export const grid = (node: NodeOf<"grid">, title: string, emit: Emit) => {
  const column = (index: number) => `${title}-column-${index % node.columns}`;
  return html`<section class="stage-grid" aria-labelledby=${title}>
    <h2 id=${title}>${node.title}</h2>
    <div
      class="stage-grid-cells"
      style=${styleMap({ gridTemplateColumns: `repeat(${node.columns}, minmax(2rem, 1fr))` })}
    >
      ${node.headers?.map((header, index) => html`<span class="stage-grid-header" id=${column(index)}>${header}</span>`)}
      ${repeat(
        node.cells,
        (cell) => cell.id,
        (cell, index) =>
          html`<button
            type="button"
            ?disabled=${cell.disabled}
            aria-current=${attribute(cell.current)}
            aria-describedby=${node.headers ? column(index) : nothing}
            aria-label=${
              cell.labelContext === undefined
                ? nothing
                : [cell.label, cell.annotation, cell.labelContext]
                    .filter(Boolean)
                    .join(" ")
            }
            aria-pressed=${Boolean(cell.selected)}
            data-tone=${attribute(cell.tone)}
            @click=${() => {
              emit({
                type: "select",
                event: node.event,
                source: node.id,
                cell: cell.id
              });
            }}
          >
            <span>${cell.label}</span>
            ${cell.annotation === undefined ? nothing : html`<small>${cell.annotation}</small>`}
          </button>`
      )}
    </div>
  </section>`;
};

export const chart = (
  node: NodeOf<"chart">,
  title: string,
  locale: Locale,
  emit: Emit
) => {
  const { event } = node;
  let max = 0;
  for (const point of node.points) {
    max = Math.max(max, point.value);
  }
  return html`<section class="stage-chart" aria-labelledby=${title}>
    <h2 id=${title}>${node.title}</h2>
    <div class="stage-chart-points">
      ${repeat(
        node.points,
        (point) => point.id,
        (point) => {
          const content = html`
            <strong>${locale.number(point.value)}</strong>
            <span class="stage-chart-track" aria-hidden="true">
              <span
                style=${styleMap({ height: `${max ? (point.value / max) * 100 : 0}%` })}
              ></span>
            </span>
            <span>${point.label}</span>
            ${point.annotation === undefined ? nothing : html`<small>${point.annotation}</small>`}
          `;
          return event === undefined
            ? html`<div data-tone=${attribute(point.tone)}>${content}</div>`
            : html`<button
                type="button"
                ?disabled=${point.disabled}
                aria-pressed=${Boolean(point.selected)}
                data-tone=${attribute(point.tone)}
                @click=${() => {
                  emit({
                    type: "point",
                    event,
                    source: node.id,
                    point: point.id
                  });
                }}
              >
                ${content}
              </button>`;
        }
      )}
    </div>
  </section>`;
};

export const rowAction = (
  action: Omit<RowAction, "label">,
  label: string,
  source: string,
  row: string,
  emit: Emit
) =>
  html`<button
    type="button"
    ?disabled=${action.disabled}
    aria-pressed=${attribute(action.pressed)}
    data-tone=${attribute(action.tone)}
    @click=${() => {
      emit({ type: "row", event: action.event, source, row });
    }}
  >
    ${label}
  </button>`;

export interface TableView {
  canCopyGridRange?: (tableId: string) => boolean;
  canExportGrid?: (tableId: string) => boolean;
  canExportGridCsv?: (tableId: string) => boolean;
  gridPaste?: GridPasteView;
  columnSizing?: GridColumnSizingView;
  columnPinning?: GridColumnPinning;
  columnOrdering?: GridColumnOrderingView;
  gridView?: GridViewPolicy;
  gridBlocks?: import("./grid-blocks.js").GridBlockPolicyView;
  draft: StageDraft;
  locale: Locale;
  links: StageLinks | undefined;
  origin: string;
  emit: Emit;
}

export const tableCell = (
  cell: TableNode["rows"][number]["cells"][number],
  row: string,
  source: string,
  { draft, locale, links, origin, emit }: TableView
) => {
  if ("event" in cell) {
    return rowAction(cell, String(cell.value), source, row, emit);
  }
  if ("dateTime" in cell) {
    return html`<time datetime=${cell.dateTime} lang=${attribute(cell.lang)}
      >${cell.value}</time
    >`;
  }
  if ("destination" in cell) {
    return link(cell.value, cell.destination, links, origin);
  }
  return html`<span>${displayValue(draft, cell.value, locale)}</span>`;
};

interface TableSection {
  id: string;
  label: string;
  rows: TableNode["rows"];
}

const tableRows = (node: TableNode, view: TableView, rows: TableNode["rows"]) =>
  repeat(
    rows,
    (row) => row.id,
    (row) =>
      html`<tr>
        ${repeat(
          row.cells,
          (_, index) => node.columns[index].id,
          (cell, index) =>
            html`<td
              data-label=${node.columns[index].label}
              data-tone=${attribute(cell.tone)}
            >
              ${tableCell(cell, row.id, node.id, view)}
            </td>`
        )}
        ${
          node.actionsLabel === undefined
            ? nothing
            : html`<td data-label=${node.actionsLabel}>
                ${repeat(
                  row.actions ?? [],
                  (action) => action.event,
                  (action) =>
                    rowAction(action, action.label, node.id, row.id, view.emit)
                )}
              </td>`
        }
      </tr>`
  );

export const table = (
  node: TableNode,
  view: TableView,
  sections?: TableSection[]
) =>
  html`<section class="stage-table">
    <table>
      <caption>
        ${node.title}
      </caption>
      <thead>
        <tr>
          ${repeat(
            node.columns,
            (column) => column.id,
            (column) => html`<th scope="col">${column.label}</th>`
          )}
          ${node.actionsLabel === undefined ? nothing : html`<th scope="col">${node.actionsLabel}</th>`}
        </tr>
      </thead>
      ${
        sections
          ? repeat(
              sections,
              (section) => section.id,
              (section) =>
                html`<tbody>
                  <tr>
                    <th
                      scope="rowgroup"
                      colspan=${node.columns.length + Number(node.actionsLabel !== undefined)}
                    >
                      ${section.label}
                    </th>
                  </tr>
                  ${tableRows(node, view, section.rows)}
                </tbody>`
            )
          : html`<tbody>
              ${tableRows(node, view, node.rows)}
            </tbody>`
      }
    </table>
    ${node.rows.length || node.empty === undefined ? nothing : html`<output>${node.empty}</output>`}
  </section>`;

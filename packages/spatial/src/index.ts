import type { StageEvent } from "@schema-stage/core";

import { spatialMessages } from "./locale.js";
import type { SpatialPlotMessages } from "./locale.js";
import { drawPlot } from "./plot.js";

export type { SpatialPlotMessages } from "./locale.js";

export interface SpatialPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface SpatialPlotOptions {
  title: string;
  locale?: string;
  messages?: Partial<SpatialPlotMessages>;
  axes: readonly [string, string, string];
  points: readonly SpatialPoint[];
  source: string;
  event: string;
  onPoint: (event: Extract<StageEvent, { type: "point" }>) => void;
}

const validate = (points: readonly SpatialPoint[], message: string) => {
  if (
    points.length === 0 ||
    points.length > 512 ||
    new Set(points.map(({ id }) => id)).size !== points.length ||
    points.some(
      ({ id, label, x, y, z }) =>
        !id || !label || ![x, y, z].every(Number.isFinite)
    )
  ) {
    throw new TypeError(message);
  }
};

/** Mount a trusted spatial widget in a document-scoped Schema Stage slot. */
export const spatialPlot = ({
  title,
  locale,
  messages: overrides,
  axes,
  points: input,
  source,
  event,
  onPoint
}: SpatialPlotOptions) => {
  const points = input.map((point) => ({ ...point }));
  const messages = spatialMessages(locale, overrides);
  validate(points, messages.invalidPoints);

  return (container: HTMLElement) => {
    const { ownerDocument } = container;
    const section = ownerDocument.createElement("section");
    section.className = "stage-spatial";
    section.setAttribute("aria-label", title);
    const heading = ownerDocument.createElement("h3");
    heading.textContent = title;
    const viewport = ownerDocument.createElement("div");
    viewport.className = "stage-spatial-viewport";
    const help = ownerDocument.createElement("p");
    help.textContent = messages.description;
    const toolbar = ownerDocument.createElement("div");
    toolbar.className = "stage-spatial-toolbar";
    const table = ownerDocument.createElement("table");
    table.createCaption().textContent = messages.coordinates;
    const columns = table.createTHead().insertRow();
    for (const label of [messages.point, ...axes]) {
      const column = ownerDocument.createElement("th");
      column.scope = "col";
      column.textContent = label;
      columns.append(column);
    }
    const rows = table.createTBody();
    const listeners = new AbortController();
    const { signal } = listeners;
    let plot: ReturnType<typeof drawPlot> = null;
    let current: HTMLButtonElement | undefined;
    const select = (index: number) => {
      const point = points[index];
      const button = buttons[index];
      current?.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      current = button;
      plot?.highlight(index);
      onPoint({ type: "point", source, event, point: point.id });
    };
    const buttons = points.map(({ label, x, y, z }, index) => {
      const row = rows.insertRow();
      const name = ownerDocument.createElement("th");
      name.scope = "row";
      const button = ownerDocument.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener(
        "click",
        () => {
          select(index);
        },
        { signal }
      );
      name.append(button);
      row.append(name);
      for (const value of [x, y, z]) {
        row.insertCell().textContent = String(value);
      }
      return button;
    });
    const actions: [string, () => void][] = [
      [messages.zoomIn, () => plot?.zoom(1.25)],
      [messages.zoomOut, () => plot?.zoom(0.8)],
      [messages.reset, () => plot?.reset()]
    ];
    for (const [label, action] of actions) {
      const button = ownerDocument.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", action, { signal });
      toolbar.append(button);
    }
    section.append(heading, viewport, toolbar, help, table);
    container.append(section);
    const unavailable = () => {
      plot = null;
      viewport.hidden = true;
      toolbar.hidden = true;
      help.textContent = messages.unavailable;
    };
    plot = drawPlot(viewport, points, select, unavailable);
    if (!plot) {
      unavailable();
    }
    return () => {
      listeners.abort();
      plot?.dispose();
      section.remove();
    };
  };
};

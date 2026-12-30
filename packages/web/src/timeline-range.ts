import type { StageNode } from "@schema-stage/core";
import { html, nothing, svg } from "lit-html";
import { live } from "lit-html/directives/live.js";

import type { stageLocale } from "./locale.js";

type TimelineNode = Extract<StageNode, { type: "timeline" }>;
type Locale = ReturnType<typeof stageLocale>;

export type TimelineRange = { start: string; end: string } | null;

export interface TimelineRangeChange {
  documentId: string;
  timelineId: string;
  range: TimelineRange;
}

export interface TimelineRangePolicy {
  documentId: string;
  ranges: ReadonlyMap<string, TimelineRange>;
  onChange: (change: TimelineRangeChange) => void;
}

export const timelineRangeIndices = (
  points: readonly { at: string }[],
  range: TimelineRange
): { start: number; end: number } | null => {
  if (range === null) {
    return null;
  }
  const start = points.findIndex(({ at }) => at === range.start);
  const end = points.findIndex(({ at }) => at === range.end);
  return start !== -1 && end >= start ? { start, end } : null;
};

const displayTime = (at: string, locale: Locale) =>
  `${locale.date?.format(Date.parse(at)) ?? at.slice(0, 10)} · ${locale.clock?.format(Date.parse(at)) ?? at.slice(11, 19)} UTC`;

export const timelineRangeView = (
  node: TimelineNode,
  policy: TimelineRangePolicy | undefined,
  locale: Locale,
  refresh: () => void
) => {
  const supplied = policy?.ranges.get(node.id);
  if (!policy || supplied === undefined) {
    return { controls: () => nothing, band: (_: readonly number[]) => nothing };
  }
  const { points } = node;
  const last = points.length - 1;
  const indices = timelineRangeIndices(points, supplied);
  const { messages } = locale;
  const request = (range: TimelineRange) => {
    if (
      policy.ranges.get(node.id) === supplied &&
      (range === null || timelineRangeIndices(points, range) !== null)
    ) {
      policy.onChange({
        documentId: policy.documentId,
        timelineId: node.id,
        range
      });
    }
    // Reconcile a native slider after the host accepts or declines the request.
    refresh();
  };

  const slider = (endpoint: "start" | "end") => {
    if (!indices) {
      return nothing;
    }
    const index = indices[endpoint];
    const label =
      endpoint === "start"
        ? messages.timelineRangeStart
        : messages.timelineRangeEnd;
    const timestamp = points[index].at;
    return html`<label>
      <span>${label}</span>
      <time datetime=${timestamp}>${displayTime(timestamp, locale)}</time>
      <input
        type="range"
        aria-label=${label}
        aria-valuetext=${displayTime(timestamp, locale)}
        min=${endpoint === "start" ? 0 : indices.start}
        max=${endpoint === "start" ? indices.end : last}
        step="1"
        .value=${live(String(index))}
        ?disabled=${last === 0}
        @change=${(event: Event) => {
          if (!(event.currentTarget instanceof HTMLInputElement)) {
            return;
          }
          const next = event.currentTarget.valueAsNumber;
          if (!Number.isInteger(next) || next < 0 || next > last) {
            return;
          }
          const point = points[next];
          request({
            start: endpoint === "start" ? point.at : points[indices.start].at,
            end: endpoint === "end" ? point.at : points[indices.end].at
          });
        }}
      />
    </label>`;
  };

  const controls = () =>
    html` <section
      class="stage-time-range"
      aria-label=${messages.timelineRange}
    >
      ${
        indices
          ? html`<div class="stage-time-range-sliders">
              ${slider("start")}${slider("end")}
            </div>`
          : html`<p role="status">
              ${supplied === null ? messages.timelineRangeEmpty : messages.timelineRangeUnavailable}
            </p>`
      }
      <div class="stage-time-range-actions">
        <button
          type="button"
          aria-disabled=${String(indices?.start === 0 && indices.end === last)}
          @click=${() => {
            if (indices?.start !== 0 || indices.end !== last) {
              request({ start: points[0].at, end: points[last].at });
            }
          }}
        >
          ${messages.timelineRangeSelect}
        </button>
        <button
          type="button"
          aria-disabled=${String(supplied === null)}
          @click=${() => {
            if (supplied !== null) {
              request(null);
            }
          }}
        >
          ${messages.timelineRangeClear}
        </button>
      </div>
    </section>`;

  const band = (x: readonly number[]) => {
    if (!indices) {
      return nothing;
    }
    const start = x[indices.start];
    const end = x[indices.end];
    return start === end
      ? svg`<line data-timeline-range="" x1=${`${start}%`} x2=${`${end}%`} y2="100%" stroke="var(--stage-accent)" stroke-width="3" stroke-dasharray="2 4"/>`
      : svg`<rect data-timeline-range="" x=${`${start}%`} width=${`${end - start}%`} y="0" height="100%" fill="var(--stage-fill)"/>`;
  };

  return { controls, band };
};

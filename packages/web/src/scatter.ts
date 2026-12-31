import type { StageEvent, StageNode } from "@schema-stage/core";
import { html, nothing, svg } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";

import type { View } from "./view.js";

export type Scatter = Extract<StageNode, { type: "scatter" }>;
type Point = Scatter["points"][number];

export const left = 30;
export const right = 450;
export const top = 30;
export const bottom = 250;

export const scatterRatio = (value: number, axis: Scatter["xAxis"]) =>
  (value - axis.minimum) / (axis.maximum - axis.minimum);

export const scatterTicks = ({ minimum, maximum }: Scatter["xAxis"]) => {
  const midpoint = minimum + (maximum - minimum) / 2;
  return midpoint > minimum && midpoint < maximum
    ? [minimum, midpoint, maximum]
    : [minimum, maximum];
};

const observations = (node: Scatter) =>
  node.points.map((point) => ({
    point,
    x: left + scatterRatio(point.x, node.xAxis) * (right - left),
    y: bottom - scatterRatio(point.y, node.yAxis) * (bottom - top)
  }));

export type Observation = ReturnType<typeof observations>[number];

const overlapGroups = (points: Observation[]) => {
  const pending = new Set(points);
  const groups: Observation[][] = [];
  for (const first of points) {
    if (pending.delete(first)) {
      const group = [first];
      for (const point of group) {
        for (const candidate of pending) {
          if (Math.hypot(point.x - candidate.x, point.y - candidate.y) < 46) {
            pending.delete(candidate);
            group.push(candidate);
          }
        }
      }
      groups.push(group);
    }
  }
  return groups;
};

export const scatterAxisLabel = (axis: Scatter["xAxis"]) =>
  axis.unit === undefined ? axis.label : `${axis.label} (${axis.unit})`;

export const scatterView = (
  node: Scatter,
  id: string,
  view: View,
  emit: (event: StageEvent) => void
) => {
  const {
    locale: { messages, number },
    current
  } = view;
  const { event } = node;
  const groups = overlapGroups(observations(node));
  const overlaps = new Map(
    groups.flatMap((group) =>
      group.map(({ point }) => [point.id, group.length] as const)
    )
  );
  const request = (point: Point) => {
    if (current() && event !== undefined && point.disabled !== true) {
      emit({ type: "point", event, source: node.id, point: point.id });
    }
  };
  const cellId = (point: Point) => `${id}:point:${point.id}`;
  const inspect = (group: Observation[], section: Element | null) => {
    if (!current() || event === undefined) {
      return;
    }
    const first = group.find(({ point }) => point.disabled !== true);
    if (first === undefined) {
      return;
    }
    if (group.length === 1) {
      emit({ type: "point", event, source: node.id, point: first.point.id });
      return;
    }
    const rowButton = [
      ...(section?.querySelectorAll<HTMLButtonElement>("button") ?? [])
    ].find((button) => button.id === cellId(first.point));
    const target =
      rowButton ??
      section?.querySelector<HTMLElement>(".stage-scatter-coordinates");
    target?.focus();
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const reading = (point: Point) =>
    `${point.label}, ${scatterAxisLabel(node.xAxis)}: ${number(point.x)}, ${scatterAxisLabel(node.yAxis)}: ${number(point.y)}`;
  const native = html`<figure class="stage-scatter-figure">
    <figcaption>${scatterAxisLabel(node.yAxis)}</figcaption>
    <div
      class="stage-scatter-scroll"
      role="region"
      aria-labelledby=${`${id}:title`}
      aria-describedby=${`${id}:help`}
      tabindex="0"
    >
      <div class="stage-scatter-plot">
        <div class="stage-scatter-y-ticks" aria-hidden="true">
          ${scatterTicks(node.yAxis).map(
            (value) =>
              html`<span
                style=${`translate: 0 ${(0.5 - scatterRatio(value, node.yAxis)) * (bottom - top)}px`}
                >${number(value)}</span
              >`
          )}
        </div>
        <svg
          width="480"
          height="280"
          viewBox="0 0 480 280"
          aria-hidden="true"
          focusable="false"
        >
          ${[0, 0.25, 0.5, 0.75, 1].map((ratio) => svg`<path class="stage-scatter-gridline" d=${`M${left} ${top + ratio * (bottom - top)}H${right} M${left + ratio * (right - left)} ${top}V${bottom}`}></path>`)}
          <path
            class="stage-scatter-axis"
            d=${`M${left} ${top}V${bottom}H${right}`}
          ></path>
          ${repeat(
            groups,
            ([{ point }]) => point.id,
            (group) => {
              const [first] = group;
              const selected = group.some(
                ({ point }) => point.selected === true
              );
              const actionable =
                event !== undefined &&
                group.some(({ point }) => point.disabled !== true);
              return svg`<g data-scatter-marker=${first.point.id}
                  data-selected=${selected ? "true" : nothing}
                  data-actionable=${actionable ? "true" : nothing}
                  data-overlap=${group.length > 1 ? "true" : nothing}
                  data-disabled=${group.every(({ point }) => point.disabled === true) ? "true" : nothing}
                  @click=${(mouse: MouseEvent) => {
                    if (actionable) {
                      inspect(
                        group,
                        mouse.currentTarget instanceof SVGElement
                          ? mouse.currentTarget.closest("section")
                          : null
                      );
                    }
                  }}>
                  ${group.map(({ point, x, y }) => svg`<circle class="stage-scatter-dot" data-observation=${point.id} data-disabled=${point.disabled === true ? "true" : nothing} cx=${x} cy=${y} r="5"></circle>`)}
                  <circle class="stage-scatter-marker" cx=${first.x} cy=${first.y} r=${group.length > 1 ? 15 : 10}></circle>
                  ${group.length > 1 ? svg`<text class="stage-scatter-count" x=${first.x} y=${first.y} dominant-baseline="central" text-anchor="middle">${number(group.length)}</text>` : nothing}
                  <circle class="stage-scatter-hit" cx=${first.x} cy=${first.y} r="22"></circle>
                </g>`;
            }
          )}
        </svg>
        <div class="stage-scatter-x-ticks" aria-hidden="true">
          ${scatterTicks(node.xAxis).map((value) => html`<span style=${`translate: ${(scatterRatio(value, node.xAxis) - 0.5) * (right - left)}px`}>${number(value)}</span>`)}
        </div>
      </div>
    </div>
    <p class="stage-scatter-axis-label">${scatterAxisLabel(node.xAxis)}</p>
  </figure>`;
  return html`<section class="stage-scatter" aria-labelledby=${`${id}:title`}>
    <h2 id=${`${id}:title`}>${node.title}</h2>
    ${
      node.points.length === 0
        ? html`<p>${messages.scatterEmpty}</p>`
        : html` <p id=${`${id}:help`}>
              ${event === undefined ? messages.scatterReadHelp : messages.scatterHelp}
            </p>
            ${
              node.accelerated === true && view.scatterState !== undefined
                ? view.scatterState(node.id)(
                    { node, groups, inspect, number },
                    native,
                    view.locale.lang
                  )
                : native
            }
            <div
              class="stage-scatter-coordinates"
              role="region"
              aria-label=${messages.scatterReadings}
              tabindex="0"
            >
              <table>
                <caption>
                  ${messages.scatterReadings}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">${messages.scatterPoint}</th>
                    <th scope="col">${scatterAxisLabel(node.xAxis)}</th>
                    <th scope="col">${scatterAxisLabel(node.yAxis)}</th>
                    ${event === undefined ? nothing : html`<th scope="col">${messages.scatterAction}</th>`}
                  </tr>
                </thead>
                <tbody>
                  ${repeat(
                    node.points,
                    (point) => point.id,
                    (point) =>
                      html` <tr
                        data-selected=${point.selected === true ? "true" : nothing}
                      >
                        <th scope="row">
                          ${point.label}${event === undefined && point.selected === true ? html`<small>${messages.scatterSelected}</small>` : nothing}${point.disabled === true ? html`<small>${messages.scatterDisabled}</small>` : nothing}${(overlaps.get(point.id) ?? 0) > 1 ? html`<small>${messages.scatterOverlap(number(overlaps.get(point.id) ?? 0))}</small>` : nothing}
                        </th>
                        <td>${number(point.x)}</td>
                        <td>${number(point.y)}</td>
                        ${
                          event === undefined
                            ? nothing
                            : html`<td>
                                <button
                                  type="button"
                                  id=${cellId(point)}
                                  aria-label=${messages.scatterSelect(reading(point))}
                                  aria-pressed=${point.selected === true}
                                  ?disabled=${point.disabled === true}
                                  @click=${() => {
                                    request(point);
                                  }}
                                >
                                  ${messages.scatterChoose}
                                </button>
                              </td>`
                        }
                      </tr>`
                  )}
                </tbody>
              </table>
            </div>`
    }
  </section>`;
};

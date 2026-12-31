import type { ProjectedTopologyEdge } from "@schema-stage/core";
import { html, nothing, svg } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";

import type { stageLocale } from "./locale.js";
import type { AcceleratedPreview } from "./topology-accelerated.js";
import { svgPath, nodeHeight, nodeWidth } from "./topology-geometry.js";
import type { GraphLayout } from "./topology-geometry.js";
import type { TopologyTableMessages } from "./topology-locale.js";
import type { TopologySelectionIdentity } from "./topology-table.js";

export interface TopologyGraphContext {
  markerId: string;
  fit: boolean;
  toggleFit: () => void;
  connection: (edge: ProjectedTopologyEdge) => string;
  number: ReturnType<typeof stageLocale>["number"];
  messages: TopologyTableMessages;
  label: (id: string) => string;
  identity?: TopologySelectionIdentity;
  change: (identity: TopologySelectionIdentity) => void;
}

let graphs = 0;
export const topologyGraphMarker = () => {
  graphs += 1;
  return `stage-topology-arrow-${graphs}`;
};

export const shortLabel = (value: string, limit = 16) => {
  const characters = Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value),
    ({ segment }) => segment
  );
  let width = 0;
  let preview = "";
  for (const character of characters) {
    width += /^[\u0020-\u007E]$/u.test(character) ? 1 : 2;
    if (width > limit) {
      return `${preview}…`;
    }
    preview += character;
  }
  return preview;
};

export const topologyGraphPreview = (
  layout: GraphLayout | undefined,
  context: TopologyGraphContext,
  accelerated?: AcceleratedPreview,
  gpu?: GraphLayout
) => {
  const { markerId, number, messages, label, identity, change } = context;
  if (!layout && !gpu) {
    return html`<p role="status">${messages.graphLimit}</p>`;
  }
  const isSelected = (type: TopologySelectionIdentity["type"], id: string) =>
    identity?.type === type && identity.id === id;
  const native = layout
    ? html`<div class="stage-topology-tools">
          <button
            type="button"
            aria-pressed=${String(context.fit)}
            @click=${context.toggleFit}
          >
            ${messages.fit}
          </button>
        </div>
        ${svg`
      <svg
        data-fit=${context.fit ? "" : nothing}
        width=${layout.width}
        height=${layout.height}
        viewBox=${`0 0 ${layout.width} ${layout.height}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          ${["configured", "observed", "selected"].map(
            (kind) => svg`
            <marker id=${`${markerId}-${kind}`} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse" viewBox="0 0 9 9">
              <path d="M0 0 L9 4.5 L0 9 Z" class="stage-topology-arrow" data-kind=${kind}></path>
            </marker>
          `
          )}
        </defs>
        ${repeat(
          layout.edges,
          ({ edge }) => edge.id,
          ({ edge, path }) => svg`
          <g class="stage-topology-edge" data-kind=${edge.kind}
            data-selected=${isSelected("edge", edge.id) ? "true" : nothing}>
            <title>${context.connection(edge)}</title>
            <path class="stage-topology-edge-line" d=${svgPath(path)}
              marker-end=${`url(#${markerId}-${isSelected("edge", edge.id) ? "selected" : edge.kind})`}></path>
            <path class="stage-topology-edge-hit" data-graph-edge=${edge.id} d=${svgPath(path)}
              @click=${() => {
                change({ type: "edge", id: edge.id });
              }}></path>
          </g>
        `
        )}
        ${repeat(
          layout.nodes,
          ({ node }) => node.id,
          ({ node, x, y }) => svg`
          <g class="stage-topology-graph-node" data-graph-node=${node.id}
            data-selected=${isSelected("node", node.id) ? "true" : nothing}
            transform=${`translate(${x}, ${y})`}
            @click=${() => {
              change({ type: "node", id: node.id });
            }}>
            <title>${label(node.id)} · ${messages.members}: ${number(node.members.length)}</title>
            <rect x=${-nodeWidth / 2} y=${-nodeHeight / 2} width=${nodeWidth} height=${nodeHeight} rx="8"></rect>
            ${context.fit ? svg`<text class="stage-topology-brief" text-anchor="middle" y="7">${shortLabel(label(node.id), 9)}</text>` : nothing}
            <text text-anchor="middle" y="-4">${shortLabel(label(node.id))}</text>
            <text text-anchor="middle" y="14" class="stage-topology-node-members">${number(node.members.length)} · ${messages.members}</text>
          </g>
        `
        )}
      </svg>`}`
    : html`<p role="status">${messages.graphLimit}</p>`;
  return html`<figure class="stage-topology-graph">
    <figcaption>
      <span>${messages.graph}</span>
      <span class="stage-topology-legend">
        <span data-kind="configured">${messages.configured}</span>
        <span data-kind="observed">${messages.observed}</span>
      </span>
      <small id=${`${markerId}-help`}
        >${accelerated ? messages.acceleratedHelp : messages.graphHelp}</small
      >
    </figcaption>
    <div
      class="stage-topology-graph-scroll"
      role="region"
      aria-label=${messages.graph}
      aria-describedby=${`${markerId}-help`}
      tabindex="0"
    >
      ${accelerated && gpu ? accelerated(gpu, context, native) : native}
    </div>
  </figure>`;
};

import { projectTopology } from "@schema-stage/core";
import type {
  ProjectedTopologyEdge,
  ProjectedTopologyNode,
  TopologyData,
  TopologyProjection
} from "@schema-stage/core";
import { html, nothing, render } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";

import { stageLocale } from "./locale.js";
import type { StageSlotMount } from "./slot.js";
import { topologyMessages } from "./topology-locale.js";
import type { TopologyTableMessages } from "./topology-locale.js";

export interface TopologySelectionIdentity {
  type: "node" | "edge";
  id: string;
}

export type TopologySelection =
  | { type: "node"; node: ProjectedTopologyNode }
  | { type: "edge"; edge: ProjectedTopologyEdge };

export interface TopologyViewChange {
  depth: number;
  selection: TopologySelection | null;
}

export interface TopologyTableOptions {
  title: string;
  locale?: string;
  messages?: Partial<TopologyTableMessages>;
  state:
    | { status: "loading" | "error" }
    | { status: "ready"; data: TopologyData };
  initialDepth?: number;
  initialSelection?: TopologySelectionIdentity;
  onChange?: (change: TopologyViewChange) => void;
}

const selected = (
  projection: TopologyProjection,
  identity?: TopologySelectionIdentity
): TopologySelection | null => {
  if (identity?.type === "node") {
    const node = projection.nodes.find(({ id }) => id === identity.id);
    return node ? { type: "node", node } : null;
  }
  if (identity?.type === "edge") {
    const edge = projection.edges.find(({ id }) => id === identity.id);
    return edge ? { type: "edge", edge } : null;
  }
  return null;
};

const evidenceIds = (selection: TopologySelection) =>
  selection.type === "node" ? selection.node.members : selection.edge.members;

const copySelection = (
  selection: TopologySelection | null
): TopologySelection | null => {
  if (selection?.type === "node") {
    return {
      type: "node",
      node: { ...selection.node, members: [...selection.node.members] }
    };
  }
  if (selection?.type === "edge") {
    return {
      type: "edge",
      edge: { ...selection.edge, members: [...selection.edge.members] }
    };
  }
  return null;
};

/** Mount an accessible view of the same host topology projection used by graph renderers. */
export const topologyTable = ({
  title,
  locale,
  messages: overrides,
  state,
  initialDepth = 0,
  initialSelection,
  onChange
}: TopologyTableOptions): StageSlotMount => {
  const graph =
    state.status === "ready"
      ? {
          nodes: state.data.nodes.map(({ id, label, parent }) => ({
            id,
            label,
            parent
          })),
          edges: state.data.edges.map(({ id, source, target, kind }) => ({
            id,
            source,
            target,
            kind
          }))
        }
      : undefined;
  const initial = graph ? projectTopology(graph, initialDepth) : undefined;

  return (container) => {
    const language = stageLocale(
      locale ?? container.ownerDocument.defaultView?.navigator.language
    );
    const messages = topologyMessages(language.lang, overrides);
    const { number } = language;
    let projection = initial;
    let identity = initialSelection;

    const change = (next?: TopologySelectionIdentity) => {
      identity = next;
      show();
      if (projection) {
        onChange?.({
          depth: projection.depth,
          selection: copySelection(selected(projection, identity))
        });
      }
    };

    const depth = (step: number) => {
      if (!graph || !projection) {
        return;
      }
      const next = projection.depth + step;
      if (next < 0 || next > projection.maxDepth) {
        return;
      }
      projection = projectTopology(graph, next);
      change(selected(projection, identity) ? identity : undefined);
    };

    const pressed = (type: TopologySelectionIdentity["type"], id: string) =>
      identity?.type === type && identity.id === id ? "true" : "false";

    const table = (current: TopologyProjection) => {
      const labels = new Map(current.nodes.map(({ id, label }) => [id, label]));
      const counts = new Map<string, number>();
      for (const name of labels.values()) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const label = (id: string) => {
        const name = labels.get(id) ?? id;
        return (counts.get(name) ?? 0) > 1 ? `${name} · ${id}` : name;
      };
      const connection = (edge: ProjectedTopologyEdge) =>
        messages.connection(
          label(edge.source),
          label(edge.target),
          messages[edge.kind]
        );
      const selection = selected(current, identity);

      return html`
        <div class="stage-topology-tools">
          <button
            type="button"
            aria-disabled=${String(current.depth === 0)}
            @click=${() => {
              depth(-1);
            }}
          >
            ${messages.less}
          </button>
          <p role="status">
            ${messages.depth(number(current.depth), number(current.maxDepth))}
          </p>
          <button
            type="button"
            aria-disabled=${String(current.depth === current.maxDepth)}
            @click=${() => {
              depth(1);
            }}
          >
            ${messages.more}
          </button>
        </div>
        <div
          class="stage-topology-table"
          role="region"
          aria-label=${messages.nodes}
          tabindex="0"
        >
          <table>
            <caption>
              ${messages.nodes}
            </caption>
            <thead>
              <tr>
                <th scope="col">${messages.node}</th>
                <th scope="col">${messages.parent}</th>
                <th scope="col">${messages.members}</th>
              </tr>
            </thead>
            <tbody>
              ${repeat(
                current.nodes,
                ({ id }) => id,
                (node) => html`
                  <tr>
                    <th scope="row">
                      <button
                        type="button"
                        aria-pressed=${pressed("node", node.id)}
                        @click=${() => {
                          change({ type: "node", id: node.id });
                        }}
                      >
                        ${label(node.id)}
                      </button>
                    </th>
                    <td>
                      ${node.parent === undefined ? messages.root : label(node.parent)}
                    </td>
                    <td>${number(node.members.length)}</td>
                  </tr>
                `
              )}
            </tbody>
          </table>
        </div>
        ${
          current.edges.length === 0
            ? html`<p role="status">${messages.noEdges}</p>`
            : html`
                <div
                  class="stage-topology-table"
                  role="region"
                  aria-label=${messages.connections}
                  tabindex="0"
                >
                  <table>
                    <caption>
                      ${messages.connections}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">${messages.source}</th>
                        <th scope="col">${messages.target}</th>
                        <th scope="col">${messages.kind}</th>
                        <th scope="col">${messages.members}</th>
                        <th scope="col">${messages.inspect}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${repeat(
                        current.edges,
                        ({ id }) => id,
                        (edge) => html`
                          <tr>
                            <td>${label(edge.source)}</td>
                            <td>${label(edge.target)}</td>
                            <td>${messages[edge.kind]}</td>
                            <td>${number(edge.members.length)}</td>
                            <td>
                              <button
                                type="button"
                                aria-label=${connection(edge)}
                                aria-pressed=${pressed("edge", edge.id)}
                                @click=${() => {
                                  change({ type: "edge", id: edge.id });
                                }}
                              >
                                ${messages.inspect}
                              </button>
                            </td>
                          </tr>
                        `
                      )}
                    </tbody>
                  </table>
                </div>
              `
        }
        <section
          class="stage-topology-evidence"
          aria-label=${messages.selection}
        >
          <h3>${messages.selection}</h3>
          ${
            selection
              ? html`
                  <p>
                    ${selection.type === "node" ? label(selection.node.id) : connection(selection.edge)}
                  </p>
                  <ul>
                    ${evidenceIds(selection).map((id) => html`<li>${id}</li>`)}
                  </ul>
                `
              : html`<p>${messages.noSelection}</p>`
          }
        </section>
      `;
    };

    const content = () => {
      if (state.status === "loading") {
        return html`<p role="status">${messages.loading}</p>`;
      }
      if (state.status === "error") {
        return html`<p role="alert">${messages.error}</p>`;
      }
      return projection && projection.nodes.length > 0
        ? table(projection)
        : html`<p role="status">${messages.empty}</p>`;
    };

    const show = () => {
      render(
        html`
          <section
            class="stage-topology"
            aria-label=${title}
            aria-busy=${state.status === "loading" ? "true" : nothing}
          >
            <h2>${title}</h2>
            ${content()}
          </section>
        `,
        container
      );
    };

    if (projection && !selected(projection, identity)) {
      identity = undefined;
    }
    show();
    return () => {
      render(nothing, container);
    };
  };
};

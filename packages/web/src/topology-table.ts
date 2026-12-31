import { prepareTopology } from "@schema-stage/core";
import type {
  ProjectedTopologyEdge,
  ProjectedTopologyNode,
  TopologyData,
  TopologyProjection
} from "@schema-stage/core";
import { html, nothing, render } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";

import { stageLocale } from "./locale.js";
import { slot } from "./slot.js";
import type { StageSlotMount } from "./slot.js";
import { createAcceleratedPreview } from "./topology-accelerated.js";
import { layoutTopologyGraph } from "./topology-geometry.js";
import { topologyGraphMarker, topologyGraphPreview } from "./topology-graph.js";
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
  relationLabel?: (edge: ProjectedTopologyEdge) => string;
  mountInspection?: (
    container: HTMLElement,
    selection: TopologySelection
  ) => ReturnType<StageSlotMount>;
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

const mountTopology =
  (
    {
      title,
      locale,
      messages: overrides,
      state: initialState,
      initialDepth = 0,
      initialSelection,
      relationLabel,
      mountInspection,
      onChange
    }: TopologyTableOptions,
    graphPreview: boolean,
    initialAccelerated = false,
    compact = false
  ) =>
  (container: HTMLElement): TopologyController => {
    let accelerated = initialAccelerated;
    let fit = compact;
    let state = initialState;
    let project =
      state.status === "ready" ? prepareTopology(state.data) : undefined;
    let projection = project?.(initialDepth);
    let currentDepth = projection?.depth ?? initialDepth;
    const language = stageLocale(
      locale ?? container.ownerDocument.defaultView?.navigator.language
    );
    const messages = topologyMessages(language.lang, overrides);
    const { number } = language;
    const layoutFor = (current: TopologyProjection) => {
      const native = layoutTopologyGraph(current);
      return {
        native,
        gpu: accelerated
          ? (native ?? layoutTopologyGraph(current, true))
          : undefined
      };
    };
    let layout = graphPreview && projection ? layoutFor(projection) : undefined;
    let preview = accelerated ? createAcceleratedPreview() : undefined;
    let identity = initialSelection;
    let connected = true;
    const markerId = topologyGraphMarker();

    const change = (next?: TopologySelectionIdentity) => {
      if (!connected) {
        return;
      }
      const current = projection ? selected(projection, next) : null;
      identity = current === null ? undefined : next;
      show();
      onChange?.({ depth: currentDepth, selection: copySelection(current) });
    };

    const depth = (step: number) => {
      if (!connected || !project || !projection) {
        return;
      }
      const next = projection.depth + step;
      if (next < 0 || next > projection.maxDepth) {
        return;
      }
      projection = project(next);
      currentDepth = projection.depth;
      layout = graphPreview ? layoutFor(projection) : undefined;
      change(identity);
    };

    const pressed = (type: TopologySelectionIdentity["type"], id: string) =>
      identity?.type === type && identity.id === id ? "true" : "false";

    const externalInspection = compact && !mountInspection;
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
      const relation = (edge: ProjectedTopologyEdge) =>
        relationLabel?.({ ...edge, members: [...edge.members] }) ??
        messages[edge.kind];
      const connection = (edge: ProjectedTopologyEdge) =>
        messages.connection(
          label(edge.source),
          label(edge.target),
          relation(edge)
        );
      const selection = selected(current, identity);
      const inspection =
        mountInspection === undefined ? null : copySelection(selection);

      const evidence = html`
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
                  ${
                    inspection !== null && mountInspection !== undefined
                      ? html`<div class="stage-topology-host-inspection">
                          ${slot((element) => {
                            const release = mountInspection(
                              element,
                              inspection
                            );
                            return () => {
                              release?.();
                              element.replaceChildren();
                            };
                          })}
                        </div>`
                      : nothing
                  }
                  <ul>
                    ${evidenceIds(selection).map((id) => html`<li>${id}</li>`)}
                  </ul>
                `
              : html`<p>${messages.noSelection}</p>`
          }
        </section>
      `;

      const tables = html`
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
                            <td>${relation(edge)}</td>
                            <td>${number(edge.members.length)}</td>
                            <td>
                              <button
                                type="button"
                                aria-label=${`${messages.inspect}: ${connection(edge)}`}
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
      `;
      const controls = () =>
        !compact || current.maxDepth > 0
          ? html`<div class="stage-topology-tools">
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
            </div>`
          : nothing;
      return html`
        ${controls()}
        ${
          graphPreview
            ? html`<div
                class="stage-topology-visual"
                data-external=${externalInspection ? "" : nothing}
              >
                ${topologyGraphPreview(
                  layout?.native,
                  {
                    markerId,
                    number,
                    messages,
                    label,
                    identity,
                    change,
                    connection,
                    fit,
                    toggleFit: () => {
                      fit = !fit;
                      show();
                    }
                  },
                  preview,
                  layout?.gpu
                )}
                ${externalInspection ? nothing : evidence}
              </div>`
            : nothing
        }
        ${
          compact && layout?.native
            ? html`<details class="stage-topology-disclosure">
                <summary>${messages.tables}</summary>
                ${tables}
              </details>`
            : tables
        }
        ${graphPreview ? nothing : evidence}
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
      const owner = container.ownerDocument;
      const focused = owner.activeElement;
      const wasInspectionFocused =
        mountInspection !== undefined &&
        focused !== null &&
        container.contains(focused) &&
        focused.closest(".stage-topology-host-inspection") !== null;
      render(
        html`
          <section
            class="stage-topology"
            aria-label=${title}
            tabindex=${mountInspection ? "-1" : nothing}
            aria-busy=${state.status === "loading" ? "true" : nothing}
          >
            <h2>${title}</h2>
            ${content()}
          </section>
        `,
        container
      );
      if (
        wasInspectionFocused &&
        !focused.isConnected &&
        owner.activeElement === owner.body
      ) {
        const target =
          container.querySelector<HTMLElement>(
            ':scope > .stage-topology > .stage-topology-table button[aria-pressed="true"]'
          ) ?? container.querySelector<HTMLElement>(":scope > .stage-topology");
        target?.focus();
      }
    };

    if (projection && !selected(projection, identity)) {
      identity = undefined;
    }
    show();
    return {
      update: (next) => {
        if (!connected) {
          return;
        }
        state = next;
        project = undefined;
        projection = undefined;
        layout = undefined;
        try {
          if (state.status === "ready") {
            project = prepareTopology(state.data);
            projection = project(currentDepth);
            currentDepth = projection.depth;
            layout = graphPreview ? layoutFor(projection) : undefined;
          }
        } catch (error) {
          state = { status: "error" };
          project = undefined;
          projection = undefined;
          layout = undefined;
          change();
          throw error;
        }
        change(identity);
      },
      setSelection: (next) => {
        if (!connected) {
          return;
        }
        const resolved =
          next && projection && selected(projection, next) ? next : undefined;
        if (
          identity?.id !== resolved?.id ||
          identity?.type !== resolved?.type
        ) {
          identity = resolved && { ...resolved };
          show();
        }
      },
      setAccelerated: (enabled) => {
        if (!connected || enabled === accelerated) {
          return;
        }
        accelerated = enabled;
        preview = enabled ? createAcceleratedPreview() : undefined;
        layout = projection ? layoutFor(projection) : undefined;
        show();
      },
      dispose: () => {
        connected = false;
        render(nothing, container);
      }
    };
  };

export interface TopologyController {
  update: (state: TopologyTableOptions["state"]) => void;
  setSelection: (identity: TopologySelectionIdentity | null) => void;
  setAccelerated: (enabled: boolean) => void;
  dispose: () => void;
}

export const topologyTable =
  (options: TopologyTableOptions): StageSlotMount =>
  (container) =>
    mountTopology(options, false)(container).dispose;

export interface TopologyGraphOptions extends TopologyTableOptions {
  accelerated?: boolean;
  compact?: boolean;
}

export const mountTopologyGraph = (
  container: HTMLElement,
  options: TopologyGraphOptions
): TopologyController =>
  mountTopology(options, true, options.accelerated, options.compact)(container);

export const topologyGraph =
  (options: TopologyGraphOptions): StageSlotMount =>
  (container) =>
    mountTopologyGraph(container, options).dispose;

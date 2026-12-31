import type { StageDocument, TopologyData } from "@schema-stage/core";
import {
  mountTopologyGraph,
  topologyGraph,
  topologyTable
} from "@schema-stage/web";
import type {
  SchemaStageOptions,
  TopologyController,
  TopologyGraphOptions,
  TopologyTableOptions,
  TopologyViewChange
} from "@schema-stage/web";

import { locale, messages } from "./locale.ts";

const graph: TopologyData = {
  nodes: [
    { id: "north", label: messages.northSite },
    { id: "south", label: messages.south },
    { id: "sensors", label: messages.sensors, parent: "north" },
    { id: "collectors", label: messages.collectors, parent: "south" },
    { id: "sensor-a", label: messages.sensorA, parent: "sensors" },
    { id: "sensor-b", label: messages.sensorB, parent: "sensors" },
    { id: "collector", label: messages.collector, parent: "collectors" }
  ],
  edges: [
    {
      id: "sample-a",
      source: "sensor-a",
      target: "collector",
      kind: "observed"
    },
    {
      id: "sample-b",
      source: "sensor-b",
      target: "collector",
      kind: "observed"
    },
    {
      id: "route-a",
      source: "sensor-a",
      target: "collector",
      kind: "configured"
    },
    {
      id: "acknowledgement",
      source: "collector",
      target: "sensor-a",
      kind: "observed"
    },
    {
      id: "local-sample",
      source: "sensor-a",
      target: "sensor-b",
      kind: "observed"
    }
  ]
};

const denseSites = Array.from({ length: 4 }, (_, index) => ({
  id: `site-${index + 1}`,
  label: `${messages.northSite} ${index + 1}`
}));
const denseNodes = denseSites.flatMap((site, group) =>
  Array.from({ length: 6 }, (_, index) => ({
    id: `sensor-${group * 6 + index + 1}`,
    label: `${messages.sensors} ${group * 6 + index + 1}`,
    parent: site.id
  }))
);
const denseGraph: TopologyData = {
  nodes: [...denseSites, ...denseNodes],
  edges: denseNodes.flatMap((node) => [
    {
      id: `route-${node.id}`,
      source: node.parent,
      target: node.id,
      kind: "configured" as const
    },
    {
      id: `sample-${node.id}`,
      source: node.parent,
      target: node.id,
      kind: "observed" as const
    }
  ])
};

const states: readonly [
  string,
  TopologyTableOptions["state"],
  boolean,
  boolean?,
  boolean?
][] = [
  [messages.relationships, { status: "ready", data: graph }, true],
  [messages.topologyTableOnly, { status: "ready", data: graph }, false],
  [
    messages.topologyLayered,
    {
      status: "ready",
      data: {
        nodes: [
          { id: "root", label: messages.northSite },
          { id: "group", label: messages.sensors, parent: "root" },
          { id: "sensor", label: messages.sensorA, parent: "group" }
        ],
        edges: [
          {
            id: "root-group",
            source: "root",
            target: "group",
            kind: "configured"
          },
          {
            id: "root-sensor",
            source: "root",
            target: "sensor",
            kind: "configured"
          },
          {
            id: "group-sensor",
            source: "group",
            target: "sensor",
            kind: "configured"
          }
        ]
      }
    },
    true
  ],
  [
    messages.topologyDense,
    {
      status: "ready",
      data: {
        nodes: Array.from({ length: 25 }, (_, index) => ({
          id: `sensor-${index + 1}`,
          label: `${messages.sensors} ${index + 1}`
        })),
        edges: []
      }
    },
    true
  ],
  [messages.empty, { status: "ready", data: { nodes: [], edges: [] } }, true],
  [messages.loading, { status: "loading" }, true],
  [messages.failed, { status: "error" }, true],
  [messages.topologyAccelerated, { status: "ready", data: graph }, true, true],
  [
    messages.topologyRefreshable,
    { status: "ready", data: graph },
    true,
    true,
    true
  ],
  [
    messages.topologyAcceleratedDense,
    { status: "ready", data: denseGraph },
    true,
    true
  ]
];

const slot = "relationships";
const documents = states.map(
  (
    [label, state, preview, accelerated, refreshable],
    index
  ): [
    string,
    StageDocument,
    TopologyTableOptions["state"],
    boolean,
    boolean?,
    boolean?
  ] => [
    label,
    {
      id: `topology-${index}`,
      version: 1,
      events: [],
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        additionalProperties: false,
        properties: {}
      },
      data: {},
      layout: [{ type: "slot", id: slot, fallback: messages.relationships }]
    },
    state,
    preview,
    accelerated,
    refreshable
  ]
);

export const topologyVariants: [
  [string, StageDocument],
  ...[string, StageDocument][]
] = [
  [documents[0][0], documents[0][1]],
  ...documents
    .slice(1)
    .map(([label, document]): [string, StageDocument] => [label, document])
];

export const topologySlots = (
  document: StageDocument,
  onChange: (change: TopologyViewChange) => void
): NonNullable<SchemaStageOptions["slots"]> | undefined => {
  const specimen = documents.find(([, candidate]) => candidate === document);
  if (!specimen) {
    return undefined;
  }
  const options: TopologyGraphOptions = {
    title: messages.relationships,
    locale,
    state: specimen[2],
    accelerated: specimen[4],
    onChange
  };
  let mount = specimen[3] ? topologyGraph(options) : topologyTable(options);
  if (specimen[5] === true) {
    mount = (container: HTMLElement) => {
      const owner = container.ownerDocument;
      const controls = owner.createElement("div");
      controls.className = "topology-sample-controls";
      const surface = owner.createElement("div");
      container.append(controls, surface);
      const refreshed = {
        status: "ready" as const,
        data: {
          ...graph,
          edges: graph.edges.filter(({ id }) => id !== "sample-b")
        }
      };
      const refresh = () => {
        controller.update(refreshed);
      };
      const controller: TopologyController = mountTopologyGraph(surface, {
        ...options,
        mountInspection: (element, selection) => {
          const rates = new Map([
            ["sample-a", 42],
            ["sample-b", 18]
          ]);
          const facts = owner.createElement("dl");
          facts.className = "topology-sample-facts";
          const term = owner.createElement("dt");
          term.textContent = messages.topologySampleRate;
          const value = owner.createElement("dd");
          const samples =
            selection.type === "edge"
              ? selection.edge.members.flatMap((id) => {
                  const rate = rates.get(id);
                  return rate === undefined ? [] : [rate];
                })
              : [];
          value.textContent =
            selection.type === "edge" &&
            samples.length === selection.edge.members.length &&
            samples.length > 0
              ? new Intl.NumberFormat(locale).format(
                  samples.reduce((sum, rate) => sum + rate, 0)
                )
              : messages.topologyNoSampleRate;
          facts.append(term, value);
          const action = owner.createElement("button");
          action.type = "button";
          action.className = "stage-button";
          action.textContent = messages.topologyInspectRefresh;
          action.addEventListener("click", refresh);
          element.append(facts, action);
          return () => {
            action.removeEventListener("click", refresh);
          };
        }
      });
      const button = (label: string, action: () => void) => {
        const element = owner.createElement("button");
        element.type = "button";
        element.textContent = label;
        element.addEventListener("click", action);
        controls.append(element);
      };
      const toggle = owner.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = options.accelerated === true;
      toggle.addEventListener("change", () => {
        controller.setAccelerated(toggle.checked);
      });
      const label = owner.createElement("label");
      label.append(toggle, messages.hardwareAcceleration);
      controls.append(label);
      button(messages.topologyRefresh, refresh);
      button(messages.topologyEndScope, () => {
        controller.update({ status: "error" });
      });
      button(messages.topologyRestore, () => {
        controller.update({ status: "ready", data: graph });
      });
      return () => {
        controller.dispose();
        controls.remove();
        surface.remove();
      };
    };
  }
  return {
    documentId: document.id,
    content: new Map([[slot, mount]])
  };
};

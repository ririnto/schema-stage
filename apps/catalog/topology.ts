import type { StageDocument, TopologyData } from "@schema-stage/core";
import { topologyTable } from "@schema-stage/web";
import type {
  SchemaStageOptions,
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

const states: readonly [string, TopologyTableOptions["state"]][] = [
  [messages.relationships, { status: "ready", data: graph }],
  [messages.empty, { status: "ready", data: { nodes: [], edges: [] } }],
  [messages.loading, { status: "loading" }],
  [messages.failed, { status: "error" }]
];

const slot = "relationships";
const documents = states.map(
  (
    [label, state],
    index
  ): [string, StageDocument, TopologyTableOptions["state"]] => [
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
    state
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
  return {
    documentId: document.id,
    content: new Map([
      [
        slot,
        topologyTable({
          title: messages.relationships,
          locale,
          state: specimen[2],
          onChange
        })
      ]
    ])
  };
};

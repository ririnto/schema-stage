import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent, StageNode } from "@schema-stage/core";

import { messages } from "./locale.ts";

type Scatter = Extract<StageNode, { type: "scatter" }>;

const scatter: Scatter = {
  type: "scatter",
  id: "deviations",
  title: messages.scatterTitle,
  event: "inspect-observation",
  xAxis: { label: messages.scatterX, unit: "°C", minimum: -10, maximum: 10 },
  yAxis: { label: messages.scatterY, unit: "kPa", minimum: -20, maximum: 20 },
  points: [
    {
      id: "reference",
      label: messages.scatterPoints[0],
      x: 0,
      y: 0,
      selected: true
    },
    { id: "negative", label: messages.scatterPoints[1], x: -7, y: -12 },
    { id: "sample-a", label: messages.scatterPoints[2], x: 4, y: 9 },
    { id: "sample-b", label: messages.scatterPoints[3], x: 4, y: 9 },
    { id: "nearby", label: messages.scatterPoints[4], x: 5, y: 10 },
    {
      id: "unavailable",
      label: messages.scatterPoints[5],
      x: 8,
      y: -12,
      disabled: true
    }
  ]
};
export const scatterDocument: StageDocument = parseStageDocument({
  version: 1,
  id: "scatter-observations",
  events: ["inspect-observation"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [scatter]
});

export const acceleratedScatterDocument: StageDocument = parseStageDocument({
  ...scatterDocument,
  id: "scatter-accelerated",
  layout: [{ ...scatter, accelerated: true }]
});

export const denseScatterDocument: StageDocument = parseStageDocument({
  ...scatterDocument,
  id: "scatter-dense",
  layout: [
    {
      ...scatter,
      accelerated: true,
      points: Array.from({ length: 160 }, (_, index) => ({
        id: `reading-${index + 1}`,
        label: `${messages.scatterReading} ${index + 1}`,
        x: -8 + (Math.floor(index / 8) % 5) * 4 + (index % 4) * 0.12,
        y: -15 + Math.floor(index / 40) * 10 + (index % 8) * 0.1,
        ...(index === 0 ? { selected: true } : {})
      }))
    }
  ]
});

const { event: _event, ...readonlyScatter } = scatter;
export const staticScatterDocument: StageDocument = {
  ...scatterDocument,
  id: "scatter-static",
  events: [],
  layout: [readonlyScatter]
};
export const emptyScatterDocument: StageDocument = {
  ...staticScatterDocument,
  id: "scatter-empty",
  layout: [{ ...readonlyScatter, points: [] }]
};

export const selectScatter = (
  input: unknown,
  event: StageEvent
): StageDocument | undefined => {
  if (event.type !== "point" || event.event !== "inspect-observation") {
    return undefined;
  }
  const document = parseStageDocument(input);
  const [node] = document.layout;
  if (
    ![
      scatterDocument.id,
      acceleratedScatterDocument.id,
      denseScatterDocument.id
    ].includes(document.id) ||
    node?.type !== "scatter" ||
    node.id !== event.source ||
    !node.points.some(
      (point) => point.id === event.point && point.disabled !== true
    )
  ) {
    return undefined;
  }
  return {
    ...document,
    layout: [
      {
        ...node,
        points: node.points.map((point) => ({
          ...point,
          selected: point.id === event.point
        }))
      }
    ]
  };
};

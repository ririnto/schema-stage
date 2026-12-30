import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent, StageNode } from "@schema-stage/core";

import { messages } from "./locale.ts";

type Heatmap = Extract<StageNode, { type: "heatmap" }>;
type Cell = Heatmap["rows"][number]["cells"][number];
const columns = Array.from({ length: 5 }, (_, index) => ({
  id: `interval-${index}`,
  label: `${String(index + 8).padStart(2, "0")}:00`
}));
const row = (
  id: string,
  label: string,
  readings: readonly (
    | Omit<Extract<Cell, { value: number }>, "id" | "column">
    | Omit<Exclude<Cell, { value: number }>, "id" | "column">
  )[]
) => ({
  id,
  label,
  cells: readings.map((reading, index) => ({
    ...reading,
    id: `${id}-${index}`,
    column: columns[index].id
  }))
});
const matrix: Heatmap = {
  type: "heatmap",
  id: "availability",
  title: messages.heatmapTitle,
  event: "inspect-reading",
  unit: "%",
  range: { minimum: 0, maximum: 100 },
  columns,
  rows: [
    row("north", messages.heatmapNorth, [
      { state: "measured", value: 0, selected: true },
      { state: "measured", value: 38 },
      { state: "stale", value: 72 },
      { state: "missing", disabled: true },
      { state: "measured", value: 100 }
    ]),
    row("central", messages.heatmapCentral, [
      { state: "measured", value: 91 },
      { state: "paused" },
      { state: "error" },
      { state: "measured", value: 46 },
      { state: "measured", value: 65 }
    ]),
    row("south", messages.heatmapSouth, [
      { state: "measured", value: 20 },
      { state: "measured", value: 54 },
      { state: "measured", value: 81 },
      { state: "stale", value: 93 },
      { state: "measured", value: 100 }
    ])
  ]
};

export const heatmapDocument: StageDocument = parseStageDocument({
  version: 1,
  id: "availability-matrix",
  events: ["inspect-reading"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [matrix]
});
const { event: _event, ...readonlyMatrix } = matrix;
export const staticHeatmapDocument: StageDocument = {
  ...heatmapDocument,
  id: "availability-static",
  events: [],
  layout: [
    {
      ...readonlyMatrix,
      rows: matrix.rows.map((item) => ({
        ...item,
        cells: item.cells.map(
          ({ selected: _selected, disabled: _disabled, ...cell }) => cell
        )
      }))
    }
  ]
};
export const emptyHeatmapDocument: StageDocument = {
  ...staticHeatmapDocument,
  id: "availability-empty",
  layout: [{ ...readonlyMatrix, rows: [] }]
};

export const selectHeatmap = (
  input: unknown,
  event: StageEvent
): StageDocument | undefined => {
  if (event.type !== "select" || event.event !== "inspect-reading") {
    return undefined;
  }
  const document = parseStageDocument(input);
  const [node] = document.layout;
  if (
    document.id !== heatmapDocument.id ||
    node?.type !== "heatmap" ||
    node.id !== event.source
  ) {
    return undefined;
  }
  const cell = node.rows
    .flatMap(({ cells }) => cells)
    .find(({ id }) => id === event.cell);
  if (!cell || cell.disabled === true) {
    return undefined;
  }
  return {
    ...document,
    layout: [
      {
        ...node,
        rows: node.rows.map((item) => ({
          ...item,
          cells: item.cells.map((reading) => ({
            ...reading,
            selected: reading.id === event.cell
          }))
        }))
      }
    ]
  };
};

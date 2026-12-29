import type { StageDocument, StageEvent } from "@schema-stage/core";
import type { SchemaStageOptions } from "@schema-stage/web";

import { locale, messages } from "./locale.ts";

const slotId = "terrain-plot";

export const spatialDocument: StageDocument = {
  id: "terrain",
  version: 1,
  events: ["inspect"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [{ type: "slot", id: slotId, fallback: messages.loadingSpatial }]
};

export const loadSpatialSlots = async (
  onPoint: (event: StageEvent) => void
): Promise<NonNullable<SchemaStageOptions["slots"]>> => {
  const { spatialPlot } = await import("@schema-stage/spatial");
  const mount = spatialPlot({
    source: slotId,
    event: "inspect",
    title: messages.terrain,
    locale,
    axes: [messages.east, messages.north, messages.up],
    points: [
      { id: "bench", label: messages.bench, x: 0, y: 0, z: 0 },
      { id: "crest", label: messages.crest, x: 6, y: 5, z: 4 },
      { id: "bank", label: messages.bank, x: -6, y: -5, z: -4 },
      { id: "slope", label: messages.slope, x: -2, y: 3, z: -2 }
    ],
    onPoint
  });
  return {
    documentId: spatialDocument.id,
    content: new Map([[slotId, mount]])
  };
};

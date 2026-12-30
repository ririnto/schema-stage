import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageNode } from "@schema-stage/core";

import choices from "../../examples/choices.json" with { type: "json" };
import compact from "../../examples/compact.json" with { type: "json" };
import controls from "../../examples/controls.json" with { type: "json" };
import filtered from "../../examples/filtered.json" with { type: "json" };
import matrix from "../../examples/matrix.json" with { type: "json" };
import notes from "../../examples/notes.json" with { type: "json" };
import schedule from "../../examples/schedule.json" with { type: "json" };
import {
  shipmentDocument,
  shipmentHierarchyDocument,
  shipmentPivotDocument
} from "../../examples/shipments.ts";
import steps from "../../examples/steps.json" with { type: "json" };
import timeline from "../../examples/timeline.json" with { type: "json" };
import { formGallery, formMessages } from "./form-specimens.ts";
import {
  heatmapDocument,
  staticHeatmapDocument,
  emptyHeatmapDocument
} from "./heatmap.ts";
import { locale, messages } from "./locale.ts";
import { spatialDocument } from "./spatial.ts";
import { topologyVariants } from "./topology.ts";

const [atlas, records, progress] = [matrix, filtered, steps].map(
  parseStageDocument
);

const find = (
  nodes: StageNode[],
  type: StageNode["type"]
): StageNode | undefined => {
  for (const node of nodes) {
    if (node.type === type) {
      return node;
    }
    if (node.type === "group") {
      const nested = find(node.children, type);
      if (nested) {
        return nested;
      }
    }
  }
  return undefined;
};

const example = (
  document: StageDocument,
  type: StageNode["type"],
  id: string
): StageDocument => {
  const node = find(document.layout, type);
  if (!node) {
    throw new Error(`Missing example for ${type}.`);
  }
  return { ...document, id, layout: [node] };
};

const view = (
  id: string,
  events: string[],
  ...layout: StageNode[]
): StageDocument => ({
  version: 1,
  id,
  events,
  schema: atlas.schema,
  data: atlas.data,
  layout
});

const link = view("navigation", [], {
  id: "guide",
  type: "link",
  label: messages.guide,
  destination: "guide"
});
const table = example(records, "table", "with-rows");

const shipments = shipmentDocument(locale);
const shipmentRange = shipmentDocument(locale, { cellRange: true });
const shipmentHierarchy = shipmentHierarchyDocument(locale);
const paginatedShipments: StageDocument = {
  ...shipmentRange,
  id: "shipments-page",
  layout: shipmentRange.layout.map((node) =>
    node.type === "table"
      ? { ...node, dataGrid: { pageSize: 20, cellRange: true } }
      : node
  )
};
export const blockShipments: StageDocument = {
  ...paginatedShipments,
  id: "shipments-blocks",
  layout: paginatedShipments.layout.map((node) =>
    node.type === "table" ? { ...node, rows: [] } : node
  )
};
export const savedViewShipments: StageDocument = {
  ...paginatedShipments,
  id: "shipments-view"
};
export const clipboardSpecimens = new Set([
  shipmentRange,
  shipmentHierarchy,
  paginatedShipments
]);
export const prioritizedShipments: StageDocument = {
  ...shipments,
  layout: shipments.layout.map((node) =>
    node.type === "table"
      ? {
          ...node,
          dataGrid: {
            columns: [
              { id: "shipment" },
              { id: "destination", minWidth: 228 },
              { id: "cartons", minWidth: 96 }
            ]
          }
        }
      : node
  )
};

export const controlledTimeline = {
  ...parseStageDocument(timeline),
  id: "controlled-timeline"
};
export const controlledCompactTimeline = {
  ...parseStageDocument(compact),
  id: "controlled-compact-timeline"
};

const slot = view("host-slot", [], {
  type: "slot",
  id: "preview",
  fallback: messages.slotFallback
});

export type ComponentFamily = keyof typeof messages.families;

interface CatalogSpecimen {
  family: ComponentFamily;
  id: string;
  label: string;
  variants: [[string, StageDocument], ...[string, StageDocument][]];
}

export const specimens: CatalogSpecimen[] = [
  {
    id: "text",
    family: "layout",
    label: messages.text,
    variants: [
      [messages.heading, example(atlas, "text", "heading")],
      [
        messages.caption,
        view("caption", [], {
          id: "caption",
          type: "text",
          variant: "caption",
          value: messages.captionText
        })
      ]
    ]
  },
  {
    id: "group",
    family: "layout",
    label: messages.group,
    variants: [
      [messages.columns, example(atlas, "group", "columns")],
      [
        messages.disclosure,
        view("disclosure", [], {
          id: "group",
          type: "group",
          disclosure: { label: messages.criteria },
          children: [
            {
              id: "criteria",
              type: "text",
              value: messages.criteriaText
            }
          ]
        })
      ],
      [
        messages.popover,
        view(
          "popover-group",
          ["open-popover", "close-popover", "inspect-evidence", "other-action"],
          {
            type: "group",
            id: "popover-details",
            title: messages.popoverTitle,
            description: messages.popoverDescription,
            popover: {
              open: false,
              trigger: {
                label: messages.popoverTrigger,
                event: "open-popover"
              },
              close: { label: messages.popoverClose, event: "close-popover" }
            },
            children: [
              {
                type: "text",
                id: "popover-reading",
                value: messages.modalContent
              },
              {
                type: "button",
                id: "inspect-evidence",
                label: messages.popoverInspect,
                event: "inspect-evidence"
              }
            ]
          },
          {
            type: "button",
            id: "other-action",
            label: messages.popoverOutside,
            event: "other-action"
          }
        )
      ],
      [
        messages.modal,
        view(
          "modal-group",
          ["open-details", "close-details"],
          {
            type: "button",
            id: "open-details",
            label: messages.modalOpen,
            event: "open-details"
          },
          {
            type: "group",
            id: "details",
            title: messages.modalTitle,
            description: messages.modalDescription,
            dialog: {
              open: false,
              close: { label: messages.modalClose, event: "close-details" }
            },
            children: [
              { type: "text", id: "reading", value: messages.modalContent }
            ]
          }
        )
      ]
    ]
  },
  {
    id: "metric",
    family: "feedback",
    label: messages.metric,
    variants: [[messages.bound, example(atlas, "metric", "metric")]]
  },
  {
    id: "status",
    family: "feedback",
    label: messages.status,
    variants: [
      [
        messages.polite,
        view("ready", [], {
          id: "status",
          type: "status",
          label: messages.ready,
          tone: "positive",
          live: { mode: "polite", name: messages.progress }
        })
      ],
      [
        messages.alert,
        view("failed", [], {
          id: "status",
          type: "status",
          label: messages.expired,
          tone: "negative",
          live: { mode: "assertive", name: messages.problem }
        })
      ]
    ]
  },
  {
    id: "progress",
    family: "feedback",
    label: messages.progress,
    variants: [
      [
        messages.progressDeterminate,
        view("progress", [], {
          type: "progress",
          id: "upload",
          label: messages.progressUpload,
          value: 42,
          annotation: messages.progressBytes
        })
      ],
      [
        messages.progressIndeterminate,
        view("progress", [], {
          type: "progress",
          id: "upload",
          label: messages.progressUpload,
          annotation: messages.progressWaiting
        })
      ],
      [
        messages.progressBounds,
        view(
          "progress-bounds",
          [],
          {
            type: "progress",
            id: "start",
            label: messages.progressStarting,
            value: 0
          },
          {
            type: "progress",
            id: "done",
            label: messages.progressComplete,
            value: 100,
            tone: "positive"
          }
        )
      ]
    ]
  },
  {
    id: "link",
    family: "actions",
    label: messages.link,
    variants: [
      [messages.approved, link],
      [messages.unavailable, { ...link, id: "no-link" }]
    ]
  },
  {
    id: "theme",
    family: "layout",
    label: messages.theme,
    variants: [[messages.themeModes, example(atlas, "theme", "theme")]]
  },
  {
    id: "button",
    family: "actions",
    label: messages.button,
    variants: [
      [messages.action, example(atlas, "button", "action")],
      [
        messages.pressed,
        view("pressed", ["inspect"], {
          id: "inspect",
          type: "button",
          label: messages.keepSelection,
          event: "inspect",
          pressed: true,
          disabled: true
        })
      ]
    ]
  },
  {
    id: "grid",
    family: "data",
    label: messages.grid,
    variants: [
      [messages.matrix, example(atlas, "grid", "matrix-grid")],
      [messages.currentStep, progress]
    ]
  },
  {
    id: "table",
    family: "data",
    label: messages.table,
    variants: [
      [messages.rows, table],
      [
        messages.empty,
        {
          ...table,
          id: "empty-table",
          layout: table.layout.map((node) =>
            node.type === "table" ? { ...node, rows: [] } : node
          )
        }
      ]
    ]
  },
  {
    id: "data-grid",
    family: "data",
    label: messages.dataGrid,
    variants: [
      [messages.shipments, shipments],
      [messages.groupedShipments, shipmentDocument(locale, { grouped: true })],
      [messages.shipmentHierarchy, shipmentHierarchy],
      [messages.shipmentRange, shipmentRange],
      [messages.paginatedShipments, paginatedShipments],
      [messages.blockShipments, blockShipments],
      [messages.savedViewShipments, savedViewShipments],
      [messages.pivotedShipments, shipmentPivotDocument(locale)],
      [messages.priorityColumns, prioritizedShipments],
      [messages.empty, shipmentDocument(locale, { rows: [] })]
    ]
  },
  {
    id: "heatmap",
    family: "visualization",
    label: messages.heatmap,
    variants: [
      [messages.heatmapReadings, heatmapDocument],
      [messages.heatmapStatic, staticHeatmapDocument],
      [messages.empty, emptyHeatmapDocument]
    ]
  },
  {
    id: "chart",
    family: "visualization",
    label: messages.chart,
    variants: [[messages.selectable, example(atlas, "chart", "columns-chart")]]
  },
  {
    id: "timeline",
    family: "visualization",
    label: messages.timeline,
    variants: [
      [messages.full, parseStageDocument(timeline)],
      [messages.compact, parseStageDocument(compact)],
      [messages.timelineInterval, controlledTimeline],
      [messages.compactTimelineInterval, controlledCompactTimeline]
    ]
  },
  {
    id: "form",
    family: "actions",
    label: messages.form,
    variants: [
      [formMessages.gallery, formGallery],
      [messages.scalar, parseStageDocument(controls)],
      [messages.choices, parseStageDocument(choices)],
      [messages.notes, parseStageDocument(notes)],
      [messages.localTime, parseStageDocument(schedule)]
    ]
  },
  {
    id: "slot",
    family: "integration",
    label: messages.slot,
    variants: [[messages.fallback, slot]]
  },
  {
    id: "topology",
    family: "visualization",
    label: messages.topology,
    variants: topologyVariants
  },
  {
    id: "spatial",
    family: "visualization",
    label: messages.spatial,
    variants: [[messages.terrain, spatialDocument]]
  }
];

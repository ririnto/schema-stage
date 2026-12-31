import { createDraft, parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import { SchemaStage as ReactStage } from "@schema-stage/react";
import { SchemaStage as VueStage } from "@schema-stage/vue";
import {
  defineSchemaStage,
  mountTopologyGraph,
  topologyGraph
} from "@schema-stage/web";
import type {
  GridBlockSource,
  GridViewChange,
  GridViewState,
  TimelineRange,
  TimelineRangeChange
} from "@schema-stage/web";
import { createElement, Fragment, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { createApp, h, onMounted, onUnmounted, shallowRef } from "vue";

import "@schema-stage/web/style.css";
import "@schema-stage/react/style.css";
import "@schema-stage/vue/style.css";

const stageDocument = parseStageDocument({
  id: "record",
  version: 1,
  events: ["save"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: { subject: { type: "string", title: "Subject" } },
    required: ["subject"]
  },
  data: { subject: "Initial record" },
  layout: [
    {
      type: "form",
      id: "entry",
      title: "Record",
      fields: [{ ref: "#/properties/subject" }],
      submit: "Save",
      event: "save"
    },
    { type: "slot", id: "inspector", fallback: "No inspector" }
  ]
});

const blocksDocument = parseStageDocument({
  ...stageDocument,
  id: "block-records",
  events: [],
  layout: [
    {
      type: "table",
      id: "counts",
      title: "Block stock",
      dataGrid: { pageSize: 1 },
      columns: [{ id: "name", label: "Name" }],
      rows: []
    }
  ]
});
const blockSource: GridBlockSource = {
  version: "v1",
  totalRows: 3,
  load: async ({ version, offset, limit, signal }) => {
    await Promise.resolve();
    signal.throwIfAborted();
    return {
      version,
      offset,
      rows: ["Alpha", "Beta", "Gamma"]
        .slice(offset, offset + limit)
        .map((value) => ({ id: value.toLowerCase(), cells: [{ value }] }))
    };
  }
};
const stockBlocks = {
  documentId: blocksDocument.id,
  tables: new Map([["counts", blockSource]])
};

const timelineDocument = parseStageDocument({
  ...stageDocument,
  id: "controlled-time",
  events: [],
  layout: [
    {
      type: "timeline",
      id: "observations",
      title: "Sample readings",
      points: [
        { id: "a", at: "2026-02-12T06:00:00Z" },
        { id: "b", at: "2026-02-12T09:00:00Z" },
        { id: "c", at: "2026-02-12T12:00:00Z" }
      ],
      series: [
        {
          id: "sample",
          label: "Sample",
          unit: "m",
          samples: [
            { point: "a", value: 1 },
            { point: "b", value: 2 },
            { point: "c", value: 3 }
          ]
        }
      ]
    }
  ]
});

const initialRange: TimelineRange = {
  start: "2026-02-12T06:00:00Z",
  end: "2026-02-12T12:00:00Z"
};

const timeRange = (
  range: TimelineRange,
  acknowledge: (next: TimelineRange) => void,
  output: HTMLOutputElement
) => ({
  documentId: timelineDocument.id,
  ranges: new Map([["observations", range]]),
  onChange: (change: TimelineRangeChange) => {
    output.value = JSON.stringify(change);
    acknowledge(change.range);
  }
});

const heatmapDocument = parseStageDocument({
  ...stageDocument,
  id: "measurement-matrix",
  events: ["inspect-reading"],
  layout: [
    {
      type: "heatmap",
      id: "availability",
      title: "Availability",
      event: "inspect-reading",
      unit: "%",
      range: { minimum: 0, maximum: 100 },
      columns: [
        { id: "first", label: "First" },
        { id: "second", label: "Second" }
      ],
      rows: [
        {
          id: "north",
          label: "North",
          cells: [
            {
              id: "zero",
              column: "first",
              state: "measured",
              value: 0,
              selected: true
            },
            { id: "missing", column: "second", state: "missing" }
          ]
        }
      ]
    }
  ]
});
const acceptHeatmap = (document: StageDocument, event: StageEvent) => {
  if (
    document.id !== heatmapDocument.id ||
    event.type !== "select" ||
    event.event !== "inspect-reading"
  ) {
    return document;
  }
  return {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "heatmap" && node.id === event.source
        ? {
            ...node,
            rows: node.rows.map((row) => ({
              ...row,
              cells: row.cells.map((cell) => ({
                ...cell,
                selected: cell.id === event.cell
              }))
            }))
          }
        : node
    )
  };
};

const scatterDocument = parseStageDocument({
  ...stageDocument,
  id: "scatter-records",
  events: ["inspect-point"],
  layout: [
    {
      type: "scatter",
      id: "readings",
      accelerated: true,
      title: "Deviation",
      event: "inspect-point",
      xAxis: { label: "X", minimum: -10, maximum: 10 },
      yAxis: { label: "Y", minimum: -10, maximum: 10 },
      points: [
        { id: "origin", label: "Origin", x: 0, y: 0, selected: true },
        { id: "negative", label: "Negative", x: -4, y: -5 }
      ]
    }
  ]
});
const acceptScatter = (document: StageDocument, event: StageEvent) => {
  if (
    document.id !== scatterDocument.id ||
    event.type !== "point" ||
    event.event !== "inspect-point"
  ) {
    return document;
  }
  return {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "scatter" && node.id === event.source
        ? {
            ...node,
            points: node.points.map((point) => ({
              ...point,
              selected: point.id === event.point
            }))
          }
        : node
    )
  };
};

const topologyDocument = parseStageDocument({
  ...stageDocument,
  id: "topology-records",
  events: [],
  layout: [{ type: "slot", id: "network", fallback: "Network unavailable" }]
});

const topologyMount = (output: HTMLOutputElement, accelerated = false) =>
  topologyGraph({
    accelerated,
    title: "Stock relationships",
    locale: "en",
    state: {
      status: "ready",
      data: {
        nodes: [
          { id: "warehouse", label: "Warehouse" },
          { id: "stock", label: "Stock", parent: "warehouse" },
          { id: "delivery", label: "Delivery" }
        ],
        edges: [
          {
            id: "route",
            source: "stock",
            target: "delivery",
            kind: "configured"
          },
          {
            id: "movement",
            source: "stock",
            target: "delivery",
            kind: "observed"
          }
        ]
      }
    },
    initialDepth: 1,
    initialSelection: { type: "node", id: "stock" },
    mountInspection: (element, selection) => {
      const button = element.ownerDocument.createElement("button");
      button.type = "button";
      const members =
        selection.type === "node"
          ? selection.node.members
          : selection.edge.members;
      button.textContent = "Review selection";
      button.className = "stage-button";
      const review = () => {
        button.textContent = `Reviewed ${members.join(", ")}`;
      };
      button.addEventListener("click", review);
      element.append(button);
      return () => {
        button.removeEventListener("click", review);
        output.dataset.inspectionReleased = String(
          Number(output.dataset.inspectionReleased ?? 0) + 1
        );
      };
    },
    onChange: (change) => {
      output.value = JSON.stringify(change);
    }
  });

const mount = (id: string) => {
  const container = document.querySelector(`#${id}`);
  const output = container?.querySelector("output");
  const target = container?.querySelector("div");
  if (!output || !target) {
    throw new Error(`Missing Stage consumer ${id}.`);
  }
  return { output, target };
};

const report = (output: HTMLOutputElement, event: StageEvent) => {
  if (event.type === "submit") {
    output.value = JSON.stringify(event.values);
  }
};

defineSchemaStage();
const dom = mount("dom");
const element = document.createElement("schema-stage");
element.options = { document: stageDocument, locale: "ko" };
element.addEventListener("stage-event", (event) => {
  report(dom.output, event.detail);
  if (event.detail.type === "point" && event.detail.event === "inspect-point") {
    dom.output.value = JSON.stringify(event.detail);
    element.options = {
      ...element.options,
      document: acceptScatter(
        parseStageDocument(element.options.document),
        event.detail
      )
    };
  }
});
dom.target.append(element);
document.querySelector("#dom-scatter")?.addEventListener("click", () => {
  element.options = { document: scatterDocument, locale: "en" };
});
document.querySelector("#dom-topology")?.addEventListener("click", () => {
  element.options = {
    document: topologyDocument,
    slots: {
      documentId: topologyDocument.id,
      content: new Map([["network", topologyMount(dom.output)]])
    }
  };
});

document
  .querySelector("#dom-accelerated-topology")
  ?.addEventListener("click", () => {
    element.options = {
      document: topologyDocument,
      slots: {
        documentId: topologyDocument.id,
        content: new Map([["network", topologyMount(dom.output, true)]])
      }
    };
  });

const copyStock = (documentId: string, tableId: string) =>
  documentId === "range-records" && tableId === "counts";

const stockSizing = (
  widths: ReadonlyMap<string, number>,
  acknowledge: (next: ReadonlyMap<string, number>) => void,
  output: HTMLOutputElement
) => ({
  documentId: "range-records",
  tables: new Map([["counts", widths]]),
  onChange: ({ columnId, width }: { columnId: string; width: number }) => {
    output.value = JSON.stringify({ columnId, width });
    acknowledge(new Map([...widths, [columnId, width]]));
  }
});

const stockOrdering = (
  order: readonly string[],
  acknowledge: (next: readonly string[]) => void,
  output: HTMLOutputElement
) => ({
  documentId: "range-records",
  tables: new Map([["counts", order]]),
  onChange: (change: { order: readonly string[] }) => {
    output.value = JSON.stringify(change.order);
    acknowledge(change.order);
  }
});

const stockView = (
  view: GridViewState,
  acknowledge: (next: GridViewState) => void,
  output: HTMLOutputElement
) => ({
  documentId: "range-records",
  tables: new Map([["counts", view]]),
  onChange: (change: GridViewChange) => {
    output.value = JSON.stringify(change);
    acknowledge(change.view);
  }
});

const stockPaste = (output: HTMLOutputElement) => ({
  documentId: "range-records",
  tables: new Map([["counts", new Set(["qty"])]]),
  onApply: (batch: import("@schema-stage/web").GridPasteBatch) => {
    output.value = JSON.stringify(batch);
    return true;
  }
});

const stockPinning = (
  pinned: readonly string[],
  acknowledge: (next: readonly string[]) => void,
  output: HTMLOutputElement
) => ({
  documentId: "range-records",
  tables: new Map([["counts", pinned]]),
  onChange: (change: { pinned: readonly string[] }) => {
    output.value = JSON.stringify(change.pinned);
    acknowledge(change.pinned);
  }
});

const react = mount("react");
const ReactTopology = () => {
  const attach = useCallback(
    (node: HTMLDivElement | null) =>
      node ? topologyMount(react.output)(node) : undefined,
    []
  );
  return createElement("div", { ref: attach });
};

const CompactTopology = () => {
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      return;
    }
    const controller = mountTopologyGraph(node, {
      compact: true,
      title: "Stock movements",
      state: {
        status: "ready",
        data: {
          nodes: [
            { id: "a", label: "Intake" },
            { id: "b", label: "Storage" },
            { id: "c", label: "Dispatch" }
          ],
          edges: [
            { id: "stock", source: "a", target: "b", kind: "configured" },
            { id: "sample", source: "a", target: "b", kind: "observed" }
          ]
        }
      },
      relationLabel: ({ members }) =>
        members.includes("stock") ? "Route" : "Movement",
      onChange: ({ selection }) => {
        if (selection?.type === "edge") {
          react.output.value = selection.edge.members.join(",");
          controller.setSelection({ type: "node", id: selection.edge.target });
        } else {
          react.output.value = "node";
        }
      }
    });
    return controller.dispose;
  }, []);
  return createElement("div", { ref: attach });
};

const ReactConsumer = () => {
  const [compact, setCompact] = useState(false);
  const [document, setDocument] = useState(stageDocument);
  const [hardwareAcceleration, setHardwareAcceleration] = useState<boolean>();
  const [interval, setInterval] = useState<TimelineRange>(initialRange);
  const [view, setView] = useState<GridViewState>({
    query: "",
    hidden: [],
    density: "comfortable"
  });
  const [pins, setPins] = useState<readonly string[]>([]);
  const [columnOrder, setColumnOrder] = useState<readonly string[]>([]);
  const [columnWidths, setColumnWidths] = useState<ReadonlyMap<string, number>>(
    () => new Map()
  );
  const [draft, setDraft] = useState(() => createDraft(stageDocument));
  return createElement(
    Fragment,
    null,
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(rangeDocument);
        }
      },
      "Select React stock ranges"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(treeDocument);
        }
      },
      "Show React stock hierarchy"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setCompact(false);
          setDocument(topologyDocument);
        }
      },
      "Select React topology"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setCompact(true);
          setDocument(topologyDocument);
        }
      },
      "Show compact graph"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(timelineDocument);
        }
      },
      "Select React timeline interval"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(blocksDocument);
        }
      },
      "Select React source blocks"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(heatmapDocument);
        }
      },
      "Select React heatmap"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setDocument(scatterDocument);
        }
      },
      "Select React scatter"
    ),
    createElement(
      "button",
      {
        type: "button",
        onClick: () => {
          setHardwareAcceleration((previous) => previous === false);
        }
      },
      "Toggle React hardware acceleration"
    ),
    createElement(ReactStage, {
      hardwareAcceleration,
      gridBlocks: stockBlocks,
      timelineRange: timeRange(interval, setInterval, react.output),
      slots:
        document.id === topologyDocument.id
          ? {
              documentId: topologyDocument.id,
              content: new Map([
                [
                  "network",
                  createElement(compact ? CompactTopology : ReactTopology)
                ]
              ])
            }
          : undefined,
      document,
      canCopyGridRange: copyStock,
      canExportGrid: copyStock,
      canExportGridCsv: copyStock,
      gridPaste: stockPaste(react.output),
      gridView: stockView(view, setView, react.output),
      columnPinning: stockPinning(pins, setPins, react.output),
      columnSizing: stockSizing(columnWidths, setColumnWidths, react.output),
      columnOrdering: stockOrdering(columnOrder, setColumnOrder, react.output),
      draft,
      onDraftChange: setDraft,
      onEvent: (event: StageEvent) => {
        report(react.output, event);
        if (event.type === "point" && event.event === "inspect-point") {
          react.output.value = JSON.stringify(event);
          setDocument((previous) => acceptScatter(previous, event));
        }
        if (event.type === "select" && event.event === "inspect-reading") {
          react.output.value = JSON.stringify(event);
          setDocument((previous) => acceptHeatmap(previous, event));
        }
      }
    })
  );
};
createRoot(react.target).render(createElement(ReactConsumer));

const vue = mount("vue");
const draft = shallowRef(createDraft(stageDocument));
const vueDocument = shallowRef(stageDocument);
const vueHardwareAcceleration = shallowRef<boolean>();
const vueInterval = shallowRef<TimelineRange>(initialRange);
const vueView = shallowRef<GridViewState>({
  query: "",
  hidden: [],
  density: "comfortable"
});
const vuePins = shallowRef<readonly string[]>([]);
const vueOrder = shallowRef<readonly string[]>([]);
const vueWidths = shallowRef<ReadonlyMap<string, number>>(new Map());
let widgetReleases = 0;
const Widget = {
  setup() {
    const label = shallowRef("Inspect");
    onUnmounted(() => {
      widgetReleases += 1;
      vue.output.dataset.widget = String(widgetReleases);
    });
    return () =>
      h(
        "button",
        {
          type: "button",
          onClick: () => {
            label.value = "Inspected";
          }
        },
        label.value
      );
  }
};
const VueTopology = {
  setup() {
    const target = shallowRef<HTMLElement>();
    let release: (() => void) | undefined;
    onMounted(() => {
      if (target.value) {
        release = topologyMount(vue.output)(target.value);
      }
    });
    onUnmounted(() => {
      release?.();
    });
    return () => h("div", { ref: target });
  }
};

const app = createApp({
  render: () =>
    h(
      VueStage,
      {
        document: vueDocument.value,
        hardwareAcceleration: vueHardwareAcceleration.value,
        canCopyGridRange: copyStock,
        canExportGrid: copyStock,
        canExportGridCsv: copyStock,
        gridPaste: stockPaste(vue.output),
        gridBlocks: stockBlocks,
        timelineRange: timeRange(
          vueInterval.value,
          (next) => {
            vueInterval.value = next;
          },
          vue.output
        ),
        gridView: stockView(
          vueView.value,
          (next) => {
            vueView.value = next;
          },
          vue.output
        ),
        columnPinning: stockPinning(
          vuePins.value,
          (next) => {
            vuePins.value = next;
          },
          vue.output
        ),
        columnOrdering: stockOrdering(
          vueOrder.value,
          (next) => {
            vueOrder.value = next;
          },
          vue.output
        ),
        columnSizing: stockSizing(
          vueWidths.value,
          (next) => {
            vueWidths.value = next;
          },
          vue.output
        ),
        draft: draft.value,
        onDraftChange: (next) => {
          draft.value = next;
        },
        onStageEvent: (event) => {
          report(vue.output, event.detail);
          if (
            event.detail.type === "point" &&
            event.detail.event === "inspect-point"
          ) {
            vue.output.value = JSON.stringify(event.detail);
            vueDocument.value = acceptScatter(vueDocument.value, event.detail);
          }
          if (
            event.detail.type === "select" &&
            event.detail.event === "inspect-reading"
          ) {
            vue.output.value = JSON.stringify(event.detail);
            vueDocument.value = acceptHeatmap(vueDocument.value, event.detail);
          }
        },
        slotDocumentId:
          vueDocument.value.id === topologyDocument.id
            ? topologyDocument.id
            : "record"
      },
      vueDocument.value.id === topologyDocument.id
        ? { network: () => h(VueTopology) }
        : { inspector: () => h(Widget) }
    )
});
app.mount(vue.target);
document.querySelector("#vue-acceleration")?.addEventListener("click", () => {
  vueHardwareAcceleration.value = vueHardwareAcceleration.value === false;
});
document.querySelector("#vue-scatter")?.addEventListener("click", () => {
  vueDocument.value = scatterDocument;
});
document.querySelector("#vue-heatmap")?.addEventListener("click", () => {
  vueDocument.value = heatmapDocument;
});
document.querySelector("#vue-blocks")?.addEventListener("click", () => {
  vueDocument.value = blocksDocument;
});
document.querySelector("#vue-timeline")?.addEventListener("click", () => {
  vueDocument.value = timelineDocument;
});
document.querySelector("#vue-topology")?.addEventListener("click", () => {
  vueDocument.value = topologyDocument;
});
document.querySelector("#switch")?.addEventListener("click", () => {
  vueDocument.value = { ...stageDocument, id: "next-record" };
});
document.querySelector("#restore")?.addEventListener("click", () => {
  vueDocument.value = stageDocument;
});
document.querySelector("#unmount")?.addEventListener("click", () => {
  app.unmount();
});

const stockDocument = {
  ...stageDocument,
  id: "grouped-records",
  layout: [
    {
      type: "table",
      id: "counts",
      title: "Grouped stock",
      columns: [
        { id: "status", label: "Status" },
        { id: "qty", label: "Quantity" }
      ],
      rows: [
        { id: "a", cells: [{ value: "Ready" }, { value: 4 }] },
        { id: "b", cells: [{ value: "Ready" }, { value: 8 }] },
        { id: "c", cells: [{ value: "Held" }, { value: 3 }] }
      ],
      dataGrid: {
        groupBy: {
          column: "status",
          summaries: [{ type: "count" }, { type: "sum", column: "qty" }]
        }
      }
    }
  ]
};

document.querySelector("#group-grid")?.addEventListener("click", () => {
  vueDocument.value = parseStageDocument(stockDocument);
});
document.querySelector("#pivot-grid")?.addEventListener("click", () => {
  vueDocument.value = parseStageDocument({
    ...stockDocument,
    id: "pivoted-records",
    layout: stockDocument.layout.map((node) => ({
      ...node,
      title: "Pivoted stock",
      dataGrid: {
        pivot: {
          row: "status",
          column: "qty",
          summary: { type: "sum", column: "qty" }
        }
      }
    }))
  });
});

const rangeDocument = parseStageDocument({
  ...stockDocument,
  id: "range-records",
  layout: stockDocument.layout.map((node) => ({
    ...node,
    title: "Stock range",
    dataGrid: { cellRange: true }
  }))
});

document.querySelector("#range-grid")?.addEventListener("click", () => {
  vueDocument.value = rangeDocument;
});

const treeDocument = parseStageDocument({
  ...stockDocument,
  id: "stock-hierarchy",
  layout: stockDocument.layout.map((node) => ({
    ...node,
    title: "Stock hierarchy",
    dataGrid: { tree: { column: "status" } },
    rows: node.rows.map((row) =>
      row.id === "a" ? row : { ...row, parent: "a" }
    )
  }))
});

document.querySelector("#tree-grid")?.addEventListener("click", () => {
  vueDocument.value = treeDocument;
});

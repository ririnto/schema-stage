import { createDraft, parseStageDocument } from "@schema-stage/core";
import type { StageEvent } from "@schema-stage/core";
import { SchemaStage as ReactStage } from "@schema-stage/react";
import { SchemaStage as VueStage } from "@schema-stage/vue";
import { defineSchemaStage } from "@schema-stage/web";
import type { GridViewChange, GridViewState } from "@schema-stage/web";
import { createElement, Fragment, useState } from "react";
import { createRoot } from "react-dom/client";
import { createApp, h, onUnmounted, shallowRef } from "vue";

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
});
dom.target.append(element);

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
const ReactConsumer = () => {
  const [document, setDocument] = useState(stageDocument);
  const [view, setView] = useState<GridViewState>({ query: "", hidden: [] });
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
    createElement(ReactStage, {
      document,
      canCopyGridRange: copyStock,
      gridPaste: stockPaste(react.output),
      gridView: stockView(view, setView, react.output),
      columnPinning: stockPinning(pins, setPins, react.output),
      columnSizing: stockSizing(columnWidths, setColumnWidths, react.output),
      columnOrdering: stockOrdering(columnOrder, setColumnOrder, react.output),
      draft,
      onDraftChange: setDraft,
      onEvent: (event: StageEvent) => {
        report(react.output, event);
      }
    })
  );
};
createRoot(react.target).render(createElement(ReactConsumer));

const vue = mount("vue");
const draft = shallowRef(createDraft(stageDocument));
const vueDocument = shallowRef(stageDocument);
const vueView = shallowRef<GridViewState>({ query: "", hidden: [] });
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
const app = createApp({
  render: () =>
    h(
      VueStage,
      {
        document: vueDocument.value,
        canCopyGridRange: copyStock,
        gridPaste: stockPaste(vue.output),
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
        },
        slotDocumentId: "record"
      },
      {
        inspector: () => h(Widget)
      }
    )
});
app.mount(vue.target);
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

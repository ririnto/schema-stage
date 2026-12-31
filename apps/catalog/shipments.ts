import { parseStageDocument } from "@schema-stage/core";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import type {
  GridBlockSource,
  GridViewState,
  SchemaStageOptions
} from "@schema-stage/web";

import {
  initialShipments,
  shipmentDocument,
  shipmentHierarchyDocument,
  shipmentPivotDocument
} from "../../examples/shipments.ts";
import type { Shipment } from "../../examples/shipments.ts";
import { locale, messages } from "./locale.ts";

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
const blockShipments: StageDocument = {
  ...paginatedShipments,
  id: "shipments-blocks",
  layout: paginatedShipments.layout.map((node) =>
    node.type === "table" ? { ...node, rows: [] } : node
  )
};
const savedViewShipments: StageDocument = {
  ...paginatedShipments,
  id: "shipments-view"
};
const clipboardSpecimens = new Set([
  shipmentRange,
  shipmentHierarchy,
  paginatedShipments
]);
const prioritizedShipments: StageDocument = {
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

export const shipmentVariants: [
  [string, StageDocument],
  ...[string, StageDocument][]
] = [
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
];

let pasteShipments: Shipment[] = initialShipments;

const shipmentWidths = new Map<string, number>();
const shipmentRows = shipments.layout.flatMap((node) =>
  node.type === "table" ? node.rows : []
);
const shipmentBlocks: GridBlockSource = {
  version: "catalog-1",
  totalRows: shipmentRows.length,
  load: async ({ version, offset, limit, signal }) => {
    await Promise.resolve();
    signal.throwIfAborted();
    return {
      version,
      offset,
      rows: shipmentRows.slice(offset, offset + limit)
    };
  }
};
let shipmentView: GridViewState = {
  density: "comfortable",
  query: "",
  sort: { column: "cartons", direction: "descending" },
  hidden: ["hub"]
};
const shipmentPins = new Map<StageDocument, Map<string, readonly string[]>>();
const shipmentOrders = new Map<StageDocument, Map<string, readonly string[]>>();

export const shipmentOptions = (
  document: StageDocument,
  update: (patch: Partial<SchemaStageOptions>) => void
): Partial<SchemaStageOptions> => {
  const authorize = (documentId: string, tableId: string) =>
    documentId === document.id && tableId === "outbound";
  const options: Partial<SchemaStageOptions> = {
    canExportGrid: authorize,
    canExportGridCsv: authorize
  };
  const clipboardEnabled = clipboardSpecimens.has(document);
  if (document === blockShipments) {
    options.gridBlocks = {
      documentId: document.id,
      tables: new Map([["outbound", shipmentBlocks]])
    };
  }
  if (document === savedViewShipments) {
    const policy = () => ({
      documentId: document.id,
      tables: new Map([["outbound", shipmentView]]),
      onChange: ({ view }: { view: GridViewState }) => {
        shipmentView = view;
        update({ gridView: policy() });
      }
    });
    options.gridView = policy();
  }
  if (document === prioritizedShipments) {
    options.columnSizing = {
      documentId: document.id,
      tables: new Map([["outbound", shipmentWidths]]),
      onChange: ({ columnId, width }) => {
        shipmentWidths.set(columnId, width);
        update({});
      }
    };
  }
  if (clipboardEnabled) {
    if (document.id === "shipments") {
      options.document = shipmentDocument(locale, {
        rows: pasteShipments,
        cellRange: true
      });
      options.gridPaste = {
        documentId: document.id,
        tables: new Map([["outbound", new Set(["cartons"])]]),
        onApply: ({ cells }) => {
          const byId = new Map(pasteShipments.map((row) => [row.id, row]));
          const updates = new Map<string, number>();
          for (const { rowId, columnId, text } of cells) {
            const value = Number(text);
            if (
              columnId !== "cartons" ||
              !byId.has(rowId) ||
              !/^\d+$/u.test(text) ||
              !Number.isSafeInteger(value)
            ) {
              return false;
            }
            updates.set(rowId, value);
          }
          pasteShipments = pasteShipments.map((row) => ({
            ...row,
            cartons: updates.get(row.id) ?? row.cartons
          }));
          const next = shipmentDocument(locale, {
            rows: pasteShipments,
            cellRange: true
          });
          update({ document: next });
          return true;
        }
      };
    }
    options.canCopyGridRange = authorize;
  }
  if (document === prioritizedShipments || clipboardEnabled) {
    const tables =
      shipmentOrders.get(document) ??
      new Map<string, readonly string[]>([["outbound", []]]);
    shipmentOrders.set(document, tables);
    const pins =
      shipmentPins.get(document) ??
      new Map<string, readonly string[]>([["outbound", []]]);
    shipmentPins.set(document, pins);
    options.columnPinning = {
      documentId: document.id,
      tables: pins,
      onChange: ({ tableId, pinned }) => {
        pins.set(tableId, pinned);
        update({});
      }
    };
    options.columnOrdering = {
      documentId: document.id,
      tables,
      onChange: ({ tableId, order }) => {
        tables.set(tableId, order);
        update({});
      }
    };
  }
  return options;
};

export const selectShipment = (
  input: unknown,
  detail: StageEvent
): StageDocument | undefined => {
  if (detail.type !== "row" || detail.event !== "inspect-shipment") {
    return undefined;
  }
  const document = parseStageDocument(input);
  if (document.id === blockShipments.id) {
    return undefined;
  }
  return {
    ...document,
    layout: document.layout.map((node) =>
      node.type === "table" && node.id === detail.source
        ? {
            ...node,
            rows: node.rows.map((row) => ({
              ...row,
              actions: row.actions?.map((action) => ({
                ...action,
                pressed: row.id === detail.row
              }))
            }))
          }
        : node
    )
  };
};

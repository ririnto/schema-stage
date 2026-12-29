import type { StageDocument, StageNode } from "@schema-stage/core";

type Table = Extract<StageNode, { type: "table" }>;
type Status = "dispatched" | "waiting" | "hold";

export interface Shipment {
  id: string;
  status: Status;
  hub: number;
  destination: number;
  cartons: number;
}

const labels = {
  en: {
    title: "Outbound shipments",
    pivotTitle: "Shipment carton totals",
    shipment: "Shipment",
    status: "Status",
    destination: "Destination",
    hub: "Distribution centre",
    cartons: "Cartons",
    hubs: ["Gimpo fulfilment", "Incheon fulfilment", "Busan fulfilment"],
    destinations: ["Seoul", "Daejeon", "Daegu", "Gwangju", "Busan", "Ulsan"],
    statuses: {
      dispatched: "Dispatched",
      waiting: "Awaiting pickup",
      hold: "On hold"
    },
    actions: "Actions",
    inspect: "Inspect",
    edit: "Edit",
    empty: "No shipments match your filters."
  },
  ko: {
    title: "출고 배송",
    pivotTitle: "출고 상자 합계",
    shipment: "배송 번호",
    status: "상태",
    destination: "배송지",
    hub: "물류 센터",
    cartons: "상자 수",
    hubs: ["김포 물류 센터", "인천 물류 센터", "부산 물류 센터"],
    destinations: ["서울", "대전", "대구", "광주", "부산", "울산"],
    statuses: { dispatched: "출고 완료", waiting: "수거 대기", hold: "보류" },
    actions: "동작",
    inspect: "상세 보기",
    edit: "수정",
    empty: "필터와 일치하는 배송이 없습니다."
  }
};

const columnIds = [
  "shipment",
  "status",
  "destination",
  "hub",
  "cartons"
] as const;
const tones = {
  dispatched: "positive",
  waiting: "neutral",
  hold: "warning"
} as const;

export const initialShipments = Array.from(
  { length: 640 },
  (_, index): Shipment => {
    let status: Status = "dispatched";
    if (index % 13 === 5) {
      status = "hold";
    } else if (index % 5 === 2) {
      status = "waiting";
    }
    return {
      id: `SH-${51_001 + index}`,
      status,
      hub: Math.floor(index / 7) % 3,
      destination: index % 6,
      cartons: ((index * 17 + 3) % 79) + 2
    };
  }
);

export const canEditShipment = (row: Shipment) => row.status === "waiting";

export const shipmentDocument = (
  locale: keyof typeof labels,
  {
    selected = null,
    rows = initialShipments,
    editing = false,
    grouped = false,
    cellRange = false
  }: {
    selected?: string | null;
    rows?: Shipment[];
    editing?: boolean;
    grouped?: boolean;
    cellRange?: boolean;
  } = {}
): StageDocument => {
  const copy = labels[locale];
  const range = cellRange ? { cellRange: true as const } : true;
  return {
    version: 1,
    id: rows.length ? "shipments" : "shipments-empty",
    events: editing
      ? ["inspect-shipment", "edit-shipment"]
      : ["inspect-shipment"],
    schema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      additionalProperties: false,
      properties: {}
    },
    data: {},
    layout: [
      {
        type: "table",
        dataGrid: grouped
          ? {
              ...(cellRange ? { cellRange: true as const } : {}),
              groupBy: {
                column: "status",
                summaries: [
                  { type: "count" },
                  { type: "sum", column: "cartons" }
                ]
              }
            }
          : range,
        id: "outbound",
        title: copy.title,
        columns: columnIds.map((id) => ({ id, label: copy[id] })),
        actionsLabel: copy.actions,
        empty: copy.empty,
        rows: rows.map(({ id, status, hub, destination, cartons }, index) => {
          const actions: NonNullable<Table["rows"][number]["actions"]> = [];
          if (status !== "hold") {
            actions.push({
              event: "inspect-shipment",
              label: copy.inspect,
              pressed: selected === id
            });
          }
          if (editing && canEditShipment(rows[index])) {
            actions.push({ event: "edit-shipment", label: copy.edit });
          }
          return {
            id,
            cells: [
              { value: id },
              { value: copy.statuses[status], tone: tones[status] },
              { value: copy.destinations[destination] },
              { value: copy.hubs[hub] },
              { value: cartons }
            ],
            actions
          };
        })
      }
    ]
  };
};

export const shipmentPivotDocument = (
  locale: keyof typeof labels,
  rows = initialShipments
): StageDocument => {
  const source = shipmentDocument(locale, { rows });
  return {
    ...source,
    id: "shipment-pivot",
    events: [],
    layout: source.layout.map((node) =>
      node.type === "table"
        ? {
            type: "table",
            id: node.id,
            columns: node.columns,
            title: labels[locale].pivotTitle,
            dataGrid: {
              pivot: {
                row: "status",
                column: "hub",
                summary: { type: "sum", column: "cartons" }
              }
            },
            empty: labels[locale].empty,
            rows: node.rows.map(({ id, cells }) => ({ id, cells }))
          }
        : node
    )
  };
};

const hierarchyLabels = {
  en: {
    title: "Fulfilment routes",
    empty: "No fulfilment routes are available.",
    path: "Centre, route or shipment",
    route: (name: string) => `Route to ${name}`
  },
  ko: {
    title: "물류 센터별 배송 경로",
    empty: "표시할 배송 경로가 없습니다.",
    path: "센터, 경로 또는 배송",
    route: (name: string) => `${name}행 경로`
  }
};

const shipmentTreeRows = (
  node: Table,
  rows: Shipment[],
  scope: keyof typeof labels
): Table["rows"] => {
  const copy = labels[scope];
  const groups = new Map<
    string,
    { title: string; parent?: string; cartons: number }
  >();
  const branch = (
    id: string,
    title: string,
    cartons: number,
    parent?: string
  ) => {
    const existing = groups.get(id);
    if (existing) {
      existing.cartons += cartons;
    } else {
      groups.set(id, { title, cartons, parent });
    }
  };
  const shipments = node.rows.map((row, index) => {
    const { hub, destination, cartons } = rows[index];
    const centre = `centre-${hub}`;
    const route = `route-${hub}-${destination}`;
    branch(centre, copy.hubs[hub], cartons);
    branch(
      route,
      hierarchyLabels[scope].route(copy.destinations[destination]),
      cartons,
      centre
    );
    return {
      ...row,
      parent: route,
      cells: [row.cells[0], row.cells[1], row.cells[4]]
    };
  });
  const branches = [...groups.entries()].map(
    ([id, { title, cartons, parent }]) => ({
      id,
      ...(parent === undefined ? {} : { parent }),
      cells: [{ value: title }, { value: "" }, { value: cartons }]
    })
  );
  return [...branches, ...shipments];
};

export const shipmentHierarchyDocument = (
  locale: keyof typeof labels,
  rows = initialShipments
): StageDocument => {
  const source = shipmentDocument(locale, { rows });
  const copy = hierarchyLabels[locale];
  return {
    ...source,
    id: "shipment-hierarchy",
    layout: source.layout.map((node) =>
      node.type === "table"
        ? {
            ...node,
            title: copy.title,
            empty: rows.length === 0 ? copy.empty : node.empty,
            columns: [
              { id: "shipment", label: copy.path },
              { id: "status", label: labels[locale].status },
              { id: "cartons", label: labels[locale].cartons }
            ],
            dataGrid: {
              tree: { column: "shipment" },
              columns: [
                { id: "shipment", minWidth: 248 },
                { id: "status", minWidth: 150 },
                { id: "cartons", minWidth: 96 }
              ],
              cellRange: true
            },
            rows: shipmentTreeRows(node, rows, locale)
          }
        : node
    )
  };
};

import type { StageDocument, StageNode } from "@schema-stage/core";

type Table = Extract<StageNode, { type: "table" }>;

const labels = {
  en: {
    title: "Outbound shipments",
    columns: [
      "Shipment",
      "Status",
      "Destination",
      "Distribution centre",
      "Cartons"
    ],
    hubs: ["Gimpo fulfilment", "Incheon fulfilment", "Busan fulfilment"],
    destinations: ["Seoul", "Daejeon", "Daegu", "Gwangju", "Busan", "Ulsan"],
    statuses: ["Dispatched", "Awaiting pickup", "On hold"],
    actions: "Actions",
    inspect: "Inspect",
    empty: "No shipments match your filters."
  },
  ko: {
    title: "출고 배송",
    columns: ["배송 번호", "상태", "배송지", "물류 센터", "상자 수"],
    hubs: ["김포 물류 센터", "인천 물류 센터", "부산 물류 센터"],
    destinations: ["서울", "대전", "대구", "광주", "부산", "울산"],
    statuses: ["출고 완료", "수거 대기", "보류"],
    actions: "동작",
    inspect: "상세 보기",
    empty: "필터와 일치하는 배송이 없습니다."
  }
};

const columnIds = ["shipment", "status", "destination", "hub", "cartons"];
const tones = ["positive", "neutral", "warning"] as const;

export const shipmentDocument = (
  locale: keyof typeof labels,
  selected: string | null = null,
  count = 640
): StageDocument => {
  const copy = labels[locale];
  const rows = Array.from(
    { length: count },
    (_, index): Table["rows"][number] => {
      const id = `SH-${51_001 + index}`;
      const status = index % 13 === 5 ? 2 : Number(index % 5 === 2);
      return {
        id,
        cells: [
          { value: id },
          { value: copy.statuses[status], tone: tones[status] },
          { value: copy.destinations[index % copy.destinations.length] },
          { value: copy.hubs[Math.floor(index / 7) % copy.hubs.length] },
          { value: ((index * 17 + 3) % 79) + 2 }
        ],
        actions:
          index % 13 === 5
            ? []
            : [
                {
                  event: "inspect-shipment",
                  label: copy.inspect,
                  pressed: selected === id
                }
              ]
      };
    }
  );
  return {
    version: 1,
    id: count ? "shipments" : "shipments-empty",
    events: ["inspect-shipment"],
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
        dataGrid: true,
        id: "outbound",
        title: copy.title,
        columns: columnIds.map((id, index) => ({
          id,
          label: copy.columns[index]
        })),
        actionsLabel: copy.actions,
        empty: copy.empty,
        rows
      }
    ]
  };
};

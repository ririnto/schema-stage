import { Button } from "@astryxdesign/core/Button";
import type { StageDocument, StageEvent } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  canEditShipment,
  shipmentDocument,
  shipmentPivotDocument
} from "../../examples/shipments.ts";
import type { Shipment } from "../../examples/shipments.ts";
import type { Locale } from "./locales.ts";

const english = {
  heading: "Edit shipment",
  group: "Group by status",
  range: "Select cell ranges",
  pivot: "Carton totals by status and centre",
  cartons: "Cartons",
  help: "Enter a whole number from 1 to 500.",
  save: "Save cartons",
  cancel: "Cancel",
  saved: (id: string) => `Updated carton count for ${id}.`
};

const korean: typeof english = {
  heading: "배송 수정",
  group: "상태별 그룹",
  range: "셀 범위 선택",
  pivot: "상태 및 물류 센터별 상자 합계",
  cartons: "상자 수",
  help: "1에서 500 사이의 정수를 입력하세요.",
  save: "상자 수 저장",
  cancel: "취소",
  saved: (id) => `${id}의 상자 수를 변경했습니다.`
};

const limits = { minimum: 1, maximum: 500 };

const editDocument = (row: Shipment, copy: typeof english): StageDocument => ({
  version: 1,
  id: `edit-${row.id}`,
  events: ["save-cartons"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {
      cartons: {
        type: "integer",
        title: copy.cartons,
        description: copy.help,
        ...limits
      }
    },
    required: ["cartons"]
  },
  data: { cartons: row.cartons },
  layout: [
    {
      type: "form",
      id: "carton-editor",
      title: `${copy.heading} · ${row.id}`,
      fields: [{ ref: "#/properties/cartons" }],
      submit: copy.save,
      event: "save-cartons"
    }
  ]
});

export const ShipmentWorkspace = ({
  locale,
  rows,
  onRowsChange
}: {
  locale: Locale;
  rows: Shipment[];
  onRowsChange: (rows: Shipment[]) => void;
}) => {
  const copy = locale === "ko" ? korean : english;
  const [grouped, setGrouped] = useState(false);
  const [cellRange, setCellRange] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const row = rows.find(({ id }) => id === editing);
  const mayEdit = row !== undefined && canEditShipment(row);
  const document = useMemo(
    () =>
      shipmentDocument(locale, {
        selected,
        rows,
        editing: true,
        grouped,
        cellRange
      }),
    [locale, selected, rows, grouped, cellRange]
  );
  const pivot = useMemo(
    () => shipmentPivotDocument(locale, rows),
    [locale, rows]
  );
  const editor = useMemo(
    () => (row && mayEdit ? editDocument(row, copy) : null),
    [row, mayEdit, copy]
  );

  useEffect(() => {
    const element = dialog.current;
    if (editor && element?.open === false) {
      element.showModal();
    }
    if (!editor && element?.open === true) {
      element.close();
    }
  }, [editor]);

  const handleRow = (event: StageEvent) => {
    if (event.type !== "row" || event.source !== "outbound") {
      return;
    }
    const shipment = rows.find(({ id }) => id === event.row);
    if (!shipment || shipment.status === "hold") {
      return;
    }
    if (event.event === "inspect-shipment") {
      setSelected(shipment.id);
    }
    if (event.event === "edit-shipment" && canEditShipment(shipment)) {
      setSaved(null);
      setEditing(shipment.id);
    }
  };

  const save = (event: StageEvent) => {
    if (
      event.type !== "submit" ||
      event.event !== "save-cartons" ||
      event.source !== "carton-editor"
    ) {
      return;
    }
    const { cartons } = event.values;
    if (
      !row ||
      !mayEdit ||
      typeof cartons !== "number" ||
      !Number.isInteger(cartons) ||
      cartons < limits.minimum ||
      cartons > limits.maximum
    ) {
      throw new Error("Shipment update rejected.");
    }
    onRowsChange(
      rows.map((shipment) =>
        shipment.id === row.id ? { ...shipment, cartons } : shipment
      )
    );
    setSaved(row.id);
    dialog.current?.close();
    setEditing(null);
  };

  return (
    <div className="demo-shipments" ref={workspace}>
      <label className="demo-shipment-group">
        <input
          type="checkbox"
          checked={grouped}
          onChange={(event) => {
            setGrouped(event.currentTarget.checked);
          }}
        />
        {copy.group}
      </label>
      <label className="demo-shipment-group">
        <input
          type="checkbox"
          checked={cellRange}
          onChange={(event) => {
            setCellRange(event.currentTarget.checked);
          }}
        />
        {copy.range}
      </label>
      <SchemaStage document={document} locale={locale} onEvent={handleRow} />
      <output className="demo-shipment-feedback">
        {saved === null ? null : copy.saved(saved)}
      </output>
      <details className="demo-shipment-pivot">
        <summary>{copy.pivot}</summary>
        <SchemaStage
          document={pivot}
          locale={locale}
          onEvent={() => undefined}
        />
      </details>
      <dialog
        aria-label={row ? `${copy.heading} · ${row.id}` : copy.heading}
        ref={dialog}
        onClose={() => {
          setEditing(null);
          const container = workspace.current;
          if (
            container?.ownerDocument.activeElement ===
            container?.ownerDocument.body
          ) {
            container
              ?.querySelector<HTMLElement>(".stage-data-viewport")
              ?.focus();
          }
        }}
      >
        {editor ? (
          <SchemaStage document={editor} locale={locale} onEvent={save} />
        ) : null}
        <Button
          label={copy.cancel}
          variant="ghost"
          onClick={() => dialog.current?.close()}
        />
      </dialog>
    </div>
  );
};

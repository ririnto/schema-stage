import type { TimelineCursor } from "@schema-stage/react";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";

import weather from "../examples/timeline.json" with { type: "json" };

const [{ previewWhilePinned, ...harbor }] = weather.layout;
const [air, wind] = harbor.series;
const other = { ...harbor, id: "other", title: "Other" };

export const Weather = () => {
  const [version, setVersion] = useState("initial");
  const [cursors, setCursors] = useState(
    new Map<string, TimelineCursor>([
      [harbor.id, null],
      [other.id, null]
    ])
  );
  const [changes, setChanges] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const points = harbor.points.map((point) =>
    version === "shift" && point.id === "t0900"
      ? { ...point, at: "2026-02-12T09:15:00Z" }
      : point
  );
  const node = {
    ...harbor,
    points,
    ...(version === "compact" && {
      compact: { sparklines: [air.id, wind.id] }
    }),
    ...(version !== "initial" &&
      version !== "compact" && { previewWhilePinned })
  };
  const layout =
    version === "reorder"
      ? [other, { ...node, title: "Updated", series: [wind, air] }]
      : [node, other];
  const document = {
    ...weather,
    id: version === "replace" ? "next" : weather.id,
    layout
  };
  const select = (id: string, next: TimelineCursor) => {
    setCursors((previous) => new Map(previous).set(id, next));
  };
  const cursor = cursors.get(node.id);
  return (
    <>
      <select
        aria-label="Instant"
        value={cursor?.at ?? ""}
        onChange={(e) => {
          const at = e.target.value;
          select(node.id, at ? { at, pinned: true } : null);
        }}
      >
        <option value="">Latest</option>
        {points.map((point) => (
          <option key={point.id}>{point.at}</option>
        ))}
      </select>
      <select
        aria-label="Document"
        onChange={(e) => {
          setVersion(e.target.value);
        }}
      >
        {["initial", "compact", "compare", "shift", "reorder", "replace"].map(
          (name) => (
            <option key={name}>{name}</option>
          )
        )}
      </select>
      <output>
        {cursor?.at} {cursor && (cursor.pinned ? "pin" : "preview")}
        {!cursor && "clear"} changes={changes} events={pins.join(",")}
      </output>
      <SchemaStage
        document={document}
        timeline={{
          documentId: weather.id,
          cursors,
          onChange: (id, next) => {
            setChanges((n) => n + 1);
            select(id, next);
          }
        }}
        onEvent={(event) => {
          if (event.type === "point") {
            setPins((previous) => [...previous, event.point]);
          }
        }}
      />
    </>
  );
};

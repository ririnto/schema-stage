import { parseStageDocument } from "@schema-stage/core";
import type { StageNode } from "@schema-stage/core";

import matrix from "./matrix.json" with { type: "json" };

export const atlas = parseStageDocument(matrix);

export const selectReading = (id: string) => {
  const signals = atlas.layout.find(
    (node) => node.type === "group" && node.id === "signals"
  );
  if (signals?.type !== "group") {
    return atlas;
  }
  const grid = signals.children.find((node) => node.type === "grid");
  const cell = grid?.cells.find((item) => item.id === id);
  if (cell?.annotation === undefined || cell.disabled === true) {
    return atlas;
  }
  const children = signals.children.map((node): StageNode => {
    if (node.type === "grid") {
      return {
        ...node,
        cells: node.cells.map((item) => ({
          ...item,
          selected: item.id === id
        }))
      };
    }
    if (node.type === "chart") {
      return {
        ...node,
        points: node.points.map((point) => ({
          ...point,
          selected: point.id === id
        }))
      };
    }
    return node;
  });
  return {
    ...atlas,
    data: { selection: cell.label, reading: cell.annotation },
    layout: atlas.layout.map((node) =>
      node === signals ? { ...signals, children } : node
    )
  };
};

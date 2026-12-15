import { parseStageDocument } from "@schema-stage/core";
import type { StageEvent, StageNode } from "@schema-stage/core";
import { SchemaStage } from "@schema-stage/react";
import { useState } from "react";
import { createRoot } from "react-dom/client";

import "@schema-stage/react/style.css";
import "./demo.css";
import filtered from "../../examples/filtered.json" with { type: "json" };
import matrix from "../../examples/matrix.json" with { type: "json" };
import renderer from "../../packages/react/package.json" with { type: "json" };

const atlas = parseStageDocument(matrix);
const records = parseStageDocument(filtered);

const selectReading = (id: string) => {
  const signals = atlas.layout.find(
    (node) => node.type === "group" && node.id === "signals"
  );
  if (signals?.type !== "group") {
    return atlas;
  }
  const grid = signals.children.find((node) => node.type === "grid");
  const cell = grid?.cells.find((item) => item.id === id);
  if (!cell?.annotation || cell.disabled) {
    return atlas;
  }
  const children = signals.children.map((node): StageNode => {
    if (node.type === "grid") {
      return {
        ...node,
        cells: node.cells.map((item) => ({
          ...item,
          selected: item.id === id,
        })),
      };
    }
    if (node.type === "chart") {
      return {
        ...node,
        points: node.points.map((point) => ({
          ...point,
          selected: point.id === id,
        })),
      };
    }
    return node;
  });
  return {
    ...atlas,
    data: { selection: cell.label, reading: cell.annotation },
    layout: atlas.layout.map((node) =>
      node === signals ? { ...signals, children } : node
    ),
  };
};

const filterRecords = ({ values }: Extract<StageEvent, { type: "submit" }>) => {
  const { category, query, limited, count } = values;
  if (
    typeof category !== "string" ||
    typeof query !== "string" ||
    (limited && typeof count !== "number")
  ) {
    return;
  }
  return {
    ...records,
    layout: records.layout.map((node) => {
      if (node.type !== "table") {
        return node;
      }
      const rows = node.rows.filter(
        (row) =>
          (category === "all" || row.cells[1].value === category) &&
          String(row.cells[0].value).toLowerCase().includes(query.toLowerCase())
      );
      return {
        ...node,
        rows:
          limited && typeof count === "number" ? rows.slice(0, count) : rows,
      };
    }),
  };
};

const App = () => {
  const [view, setView] = useState(atlas);
  const handle = (action: StageEvent) => {
    switch (action.type) {
      case "select": {
        setView(selectReading(action.cell));
        break;
      }
      case "point": {
        setView(selectReading(action.point));
        break;
      }
      case "action": {
        if (action.event === "reset") {
          setView(atlas);
        }
        break;
      }
      case "submit": {
        const result = filterRecords(action);
        if (result) {
          setView(result);
        }
        break;
      }
      case "row": {
        const row = view.layout
          .find((node) => node.type === "table")
          ?.rows.find((item) => item.id === action.row);
        if (row) {
          setView({
            ...view,
            layout: view.layout.map((node) =>
              node.type === "text" && node.id === "detail"
                ? {
                    ...node,
                    value: row.cells.map((cell) => cell.value).join("  ·  "),
                    tone: "accent",
                  }
                : node
            ),
          });
        }
        break;
      }
      default: {
        break;
      }
    }
  };
  return (
    <>
      <header className="demo-header">
        <div className="demo-shell">
          <div className="demo-brand">
            <svg aria-hidden="true" viewBox="0 0 36 36" width="34" height="34">
              <rect
                x="0"
                y="0"
                width="36"
                height="36"
                rx="10"
                fill="currentColor"
              />
              <path d="m7 13 11-6 11 6-11 6Z" fill="#acffae" />
              <path
                d="m7 18 11 6 11-6M7 23l11 6 11-6"
                fill="none"
                stroke="#acffae"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
            schema-stage
          </div>
          <nav aria-label="Examples">
            <button
              type="button"
              aria-current={view.id === atlas.id ? "page" : undefined}
              onClick={() => setView(atlas)}
            >
              Signal atlas
            </button>
            <button
              type="button"
              aria-current={view.id === records.id ? "page" : undefined}
              onClick={() => setView(records)}
            >
              Records
            </button>
          </nav>
          <span className="demo-version">v{renderer.version}</span>
        </div>
      </header>
      <main className="demo-shell">
        <SchemaStage document={view} onEvent={handle} />
      </main>
    </>
  );
};

const root = document.querySelector("#root");
if (root) {
  createRoot(root).render(<App />);
}

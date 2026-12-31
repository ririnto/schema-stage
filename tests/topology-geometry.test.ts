import { projectTopology } from "@schema-stage/core";
import type { TopologyData } from "@schema-stage/core";
import { expect, test } from "vitest";

import {
  layoutTopologyGraph,
  nodeHeight,
  nodeWidth,
  svgPath
} from "../packages/web/src/topology-geometry.js";

const graph: TopologyData = {
  nodes: [
    { id: "north", label: "North" },
    { id: "south", label: "South" },
    { id: "reader", label: "Reader", parent: "north" },
    { id: "collector", label: "Collector", parent: "south" }
  ],
  edges: [
    { id: "first", source: "reader", target: "collector", kind: "observed" },
    { id: "second", source: "reader", target: "collector", kind: "configured" },
    { id: "third", source: "collector", target: "reader", kind: "observed" },
    { id: "fourth", source: "collector", target: "reader", kind: "configured" },
    { id: "fifth", source: "reader", target: "reader", kind: "observed" },
    { id: "sixth", source: "reader", target: "reader", kind: "configured" },
    { id: "seventh", source: "north", target: "collector", kind: "configured" },
    { id: "eighth", source: "collector", target: "north", kind: "configured" }
  ]
};

test("lays out every projected directed connection with distinct path, stable identities and bounded cards", () => {
  const projection = projectTopology(graph, 1);
  const layout = layoutTopologyGraph(projection);
  const reverseNodes = [...graph.nodes];
  reverseNodes.reverse();
  const reverseEdges = [...graph.edges];
  reverseEdges.reverse();
  const reversed = layoutTopologyGraph(
    projectTopology(
      {
        nodes: reverseNodes,
        edges: reverseEdges
      },
      1
    )
  );
  expect(layout).toEqual(reversed);
  expect(layout?.nodes).toHaveLength(4);
  expect(layout?.edges).toHaveLength(8);
  expect(new Set(layout?.edges.map(({ path }) => svgPath(path))).size).toBe(8);
  if (!layout) {
    throw new Error("Expected bounded graph.");
  }
  for (const { x, y } of layout.nodes) {
    expect(x - nodeWidth / 2).toBeGreaterThan(0);
    expect(y - nodeHeight / 2).toBeGreaterThan(0);
    expect(x + nodeWidth / 2).toBeLessThan(layout.width);
    expect(y + nodeHeight / 2).toBeLessThan(layout.height);
  }
  const overview = layoutTopologyGraph(projectTopology(graph, 0));
  expect(overview?.nodes.map(({ node }) => node.members.length)).toEqual([
    2, 2
  ]);
  expect(overview?.edges.some(({ edge }) => edge.source === edge.target)).toBe(
    true
  );
  expect(overview?.edges.flatMap(({ edge }) => edge.members).length).toBe(
    graph.edges.length
  );
});

test("retains the complete projection beyond visual scope limits", () => {
  const dense = projectTopology(
    {
      nodes: Array.from({ length: 25 }, (_, index) => ({
        id: `node-${index}`,
        label: `Node ${index}`
      })),
      edges: []
    },
    0
  );
  expect(layoutTopologyGraph(dense)).toBeUndefined();
  expect(dense.nodes).toHaveLength(25);
});

test("falls back instead of drawing indistinguishable crowded connection ports", () => {
  const projection = projectTopology(
    {
      nodes: [
        { id: "root", label: "Root" },
        ...Array.from({ length: 5 }, (_, index) => ({
          id: `child-${index}`,
          label: `Child ${index}`,
          parent: "root"
        }))
      ],
      edges: Array.from({ length: 5 }, (_, index) => [
        {
          id: `configured-${index}`,
          source: "root",
          target: `child-${index}`,
          kind: "configured" as const
        },
        {
          id: `observed-${index}`,
          source: "root",
          target: `child-${index}`,
          kind: "observed" as const
        }
      ]).flat()
    },
    1
  );
  expect(projection.nodes).toHaveLength(6);
  expect(projection.edges).toHaveLength(10);
  expect(layoutTopologyGraph(projection)).toBeUndefined();
});

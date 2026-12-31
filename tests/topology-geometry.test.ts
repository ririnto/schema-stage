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

test("lays out a larger projected graph with distinct bounded ports while keeping the native preview limit", () => {
  const roots = Array.from({ length: 4 }, (_, index) => ({
    id: `site-${index}`,
    label: `Site ${index}`
  }));
  const children = roots.flatMap((root) =>
    Array.from({ length: 6 }, (_, index) => ({
      id: `${root.id}-sensor-${index}`,
      parent: root.id,
      label: `Sensor ${index}`
    }))
  );
  const projection = projectTopology(
    {
      nodes: [...roots, ...children],
      edges: children.flatMap((child) => [
        {
          id: `route-${child.id}`,
          source: child.parent,
          target: child.id,
          kind: "configured" as const
        },
        {
          id: `sample-${child.id}`,
          source: child.parent,
          target: child.id,
          kind: "observed" as const
        }
      ])
    },
    1
  );
  expect(layoutTopologyGraph(projection)).toBeUndefined();
  const layout = layoutTopologyGraph(projection, true);
  if (!layout) {
    throw new Error("Expected accelerated layout.");
  }
  expect(new Set(layout.nodes.map(({ node }) => node.id))).toEqual(
    new Set(projection.nodes.map(({ id }) => id))
  );
  expect(new Set(layout.edges.map(({ edge }) => edge.id))).toEqual(
    new Set(projection.edges.map(({ id }) => id))
  );
  const ports = layout.edges.filter(({ edge }) => edge.source === roots[0]?.id);
  const source = layout.nodes.find(({ node }) => node.id === roots[0]?.id);
  if (!source) {
    throw new Error("Expected source node.");
  }
  expect(new Set(ports.map(({ path }) => path.from.x)).size).toBe(ports.length);
  expect(
    ports.every(({ path }) => Math.abs(path.from.x - source.x) < nodeWidth / 2)
  ).toBe(true);
  expect(new Set(layout.edges.map(({ path }) => svgPath(path))).size).toBe(
    projection.edges.length
  );
});

import { projectTopology } from "@schema-stage/core";
import type { TopologyData } from "@schema-stage/core";
import { expect, test } from "vitest";

const graph: TopologyData = {
  nodes: [
    { id: "a", label: "Area A" },
    { id: "b", label: "Area B" },
    { id: "a1", label: "Group A1", parent: "a" },
    { id: "b1", label: "Group B1", parent: "b" },
    { id: "x", label: "X", parent: "a1" },
    { id: "y", label: "Y", parent: "a1" },
    { id: "z", label: "Z", parent: "b1" }
  ],
  edges: [
    { id: "flow-x", source: "x", target: "z", kind: "observed" },
    { id: "flow-y", source: "y", target: "z", kind: "observed" },
    { id: "route", source: "x", target: "z", kind: "configured" },
    { id: "reverse", source: "z", target: "x", kind: "observed" },
    { id: "internal", source: "x", target: "y", kind: "observed" }
  ]
};

test("projects a directed topology by explicit depth without mixing edge kinds", () => {
  const overview = projectTopology(graph, 0);
  expect(overview.depth).toBe(0);
  expect(overview.maxDepth).toBe(2);
  expect(overview.nodes.map(({ id, members }) => ({ id, members }))).toEqual([
    { id: "a", members: ["a", "a1", "x", "y"] },
    { id: "b", members: ["b", "b1", "z"] }
  ]);
  expect(
    overview.edges.map(({ source, target, kind, members }) => ({
      source,
      target,
      kind,
      members
    }))
  ).toEqual([
    {
      source: "a",
      target: "b",
      kind: "observed",
      members: ["flow-x", "flow-y"]
    },
    { source: "a", target: "b", kind: "configured", members: ["route"] },
    { source: "b", target: "a", kind: "observed", members: ["reverse"] },
    { source: "a", target: "a", kind: "observed", members: ["internal"] }
  ]);
  const groups = projectTopology(graph, 1);
  expect(groups.nodes.map(({ id }) => id)).toEqual(["a", "b", "a1", "b1"]);
  expect(groups.edges[0]).toMatchObject({
    source: "a1",
    target: "b1",
    members: ["flow-x", "flow-y"]
  });
  const details = projectTopology(graph, 2);
  expect(details.nodes.map(({ id }) => id)).toEqual([
    "a",
    "b",
    "a1",
    "b1",
    "x",
    "y",
    "z"
  ]);
  expect(details.edges.map(({ members }) => members)).toEqual(
    graph.edges.map(({ id }) => [id])
  );
  expect(details.edges[4]).toMatchObject({ source: "x", target: "y" });
});

test("keeps connection identity and membership stable when the input order changes", () => {
  const nodes = [...graph.nodes];
  const edges = [...graph.edges];
  nodes.reverse();
  edges.reverse();
  const reordered = projectTopology({ nodes, edges }, 0);
  const original = projectTopology(graph, 0);
  expect(new Map(reordered.edges.map((edge) => [edge.id, edge]))).toEqual(
    new Map(original.edges.map((edge) => [edge.id, edge]))
  );
  expect(projectTopology(graph, 99)).toEqual(projectTopology(graph, 2));
  expect(projectTopology({ nodes: [], edges: [] }, 0)).toEqual({
    depth: 0,
    maxDepth: 0,
    nodes: [],
    edges: []
  });
});

test("rejects duplicate, cyclic or dangling topology identities", () => {
  expect(() =>
    projectTopology({ ...graph, nodes: [...graph.nodes, graph.nodes[0]] }, 0)
  ).toThrow("unique IDs");
  expect(() =>
    projectTopology({ ...graph, edges: [...graph.edges, graph.edges[0]] }, 0)
  ).toThrow("invalid ID");
  expect(() =>
    projectTopology(
      { nodes: [{ id: "x", label: "X", parent: "missing" }], edges: [] },
      0
    )
  ).toThrow("unknown parent");
  expect(() =>
    projectTopology(
      {
        nodes: [
          { id: "x", label: "X", parent: "y" },
          { id: "y", label: "Y", parent: "x" }
        ],
        edges: []
      },
      0
    )
  ).toThrow("cycle");
  expect(() =>
    projectTopology(
      {
        ...graph,
        edges: [
          { id: "dangling", source: "x", target: "missing", kind: "observed" }
        ]
      },
      0
    )
  ).toThrow("invalid ID");
  expect(() => projectTopology(graph, -1)).toThrow("nonnegative integer");
});

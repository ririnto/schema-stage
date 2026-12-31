import { prepareTopology, projectTopology } from "@schema-stage/core";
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

test("keeps the prepared topology independent of host edits and returned projections", () => {
  const mutable = {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => ({ ...edge }))
  };
  const project = prepareTopology(mutable);
  const expected = [0, 1, 2].map((depth) => projectTopology(graph, depth));

  mutable.nodes.splice(0, 1);
  mutable.edges[0].target = "missing";
  const first = project(0);
  first.nodes[0].label = "Changed";
  first.edges[0].members = [];

  for (const depth of [0, 2, 1, 0]) {
    expect(project(depth)).toEqual(expected[depth]);
  }
  expect(() => prepareTopology(mutable)).toThrow(TypeError);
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

test("partitions every directed edge at every depth without delimiter or kind collisions", () => {
  const paths = [
    ["a,b"],
    ["a"],
    ["b,c"],
    ["c"],
    ["한글😀"],
    ['quote"\\\n'],
    ["a,b", "child,one", "leaf"],
    ["a", "child-two"],
    ["c", "child-three"]
  ];
  const nodes = paths
    .flatMap((path) =>
      path.map((id, index) => ({
        id,
        label: id,
        ...(index === 0 ? {} : { parent: path[index - 1] })
      }))
    )
    .filter(
      (node, index, all) => all.findIndex(({ id }) => id === node.id) === index
    );
  const identities = nodes.map(({ id }) => id);
  const kinds = ["configured", "observed"] as const;
  const edges: TopologyData["edges"] = identities.flatMap((source, i) =>
    identities.flatMap((target, j) =>
      kinds.map((kind, k) => ({
        id: `edge-${i}-${j}-${k}`,
        source,
        target,
        kind
      }))
    )
  );
  for (const depth of [0, 1, 2, 3]) {
    const representative = (identity: string) => {
      const path = paths.find((item) => item.includes(identity));
      if (!path) {
        throw new Error("Unknown fixture identity");
      }
      return path[Math.min(path.indexOf(identity), depth)];
    };
    const projection = projectTopology({ nodes, edges }, depth);
    const distinctRepresentatives = new Set(identities.map(representative))
      .size;
    expect(projection.edges).toHaveLength(
      kinds.length * distinctRepresentatives ** 2
    );
    const originals = projection.edges.flatMap(({ members }) => members);
    const originalIds = edges.map(({ id }) => id);
    originals.sort();
    originalIds.sort();
    expect(originals).toEqual(originalIds);
    for (const original of edges) {
      const matching = projection.edges.filter(({ members }) =>
        members.includes(original.id)
      );
      expect(matching).toHaveLength(1);
      expect(matching[0]).toMatchObject({
        source: representative(original.source),
        target: representative(original.target),
        kind: original.kind
      });
    }
    expect(new Set(projection.edges.map(({ id }) => id)).size).toBe(
      projection.edges.length
    );
    const reversedNodes = [...nodes];
    const reversedEdges = [...edges];
    reversedNodes.reverse();
    reversedEdges.reverse();
    expect(
      new Map(
        projectTopology(
          { nodes: reversedNodes, edges: reversedEdges },
          depth
        ).edges.map((edge) => [edge.id, edge])
      )
    ).toEqual(new Map(projection.edges.map((edge) => [edge.id, edge])));
  }
});

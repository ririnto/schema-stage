export interface TopologyNode {
  id: string;
  label: string;
  parent?: string;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  kind: "configured" | "observed";
}

export interface TopologyData {
  nodes: readonly TopologyNode[];
  edges: readonly TopologyEdge[];
}

export interface ProjectedTopologyNode extends TopologyNode {
  level: number;
  /** Each original node belongs to exactly one representative. */
  members: readonly string[];
}

export interface ProjectedTopologyEdge extends Omit<TopologyEdge, "id"> {
  /** Collision-free identity of the directed endpoint pair and kind. */
  id: string;
  /** Original connection identities, not a traffic measurement. */
  members: readonly string[];
}

export interface TopologyProjection {
  depth: number;
  maxDepth: number;
  nodes: readonly ProjectedTopologyNode[];
  edges: readonly ProjectedTopologyEdge[];
}

const sortedMembers = (members: string[]) => {
  members.sort();
  return members;
};

interface IndexedNode {
  node: TopologyNode;
  level: number;
  parentIndex: number;
}

interface IndexedEdge extends Omit<TopologyEdge, "source" | "target"> {
  source: number;
  target: number;
}

const indexNodes = (nodes: readonly TopologyNode[]) => {
  const ids = new Set<string>();
  const children = new Map<string | undefined, TopologyNode[]>();
  for (const { id, label, parent } of nodes) {
    if (
      typeof id !== "string" ||
      !id ||
      typeof label !== "string" ||
      !label ||
      ids.has(id)
    ) {
      throw new TypeError("Topology nodes need unique IDs and labels.");
    }
    ids.add(id);
    const node = { id, label, ...(parent === undefined ? {} : { parent }) };
    const siblings = children.get(parent);
    if (siblings) {
      siblings.push(node);
    } else {
      children.set(parent, [node]);
    }
  }
  for (const parent of children.keys()) {
    if (parent !== undefined && !ids.has(parent)) {
      throw new TypeError("Topology node has an unknown parent.");
    }
  }
  const ordered: IndexedNode[] = (children.get(undefined) ?? []).map(
    (node, parentIndex) => ({ node, level: 0, parentIndex })
  );
  const indices = new Map<string, number>();
  let maxDepth = 0;
  for (const [index, { node, level }] of ordered.entries()) {
    maxDepth = Math.max(maxDepth, level);
    indices.set(node.id, index);
    for (const child of children.get(node.id) ?? []) {
      ordered.push({ node: child, level: level + 1, parentIndex: index });
    }
  }
  if (ordered.length !== nodes.length) {
    throw new TypeError("Topology hierarchy contains a cycle.");
  }
  return { ordered, indices, maxDepth };
};

const indexEdges = (
  edges: readonly TopologyEdge[],
  indices: ReadonlyMap<string, number>
): IndexedEdge[] => {
  const ids = new Set<string>();
  return edges.map(({ id, source: sourceId, target: targetId, kind }) => {
    const source = indices.get(sourceId);
    const target = indices.get(targetId);
    if (
      typeof id !== "string" ||
      !id ||
      ids.has(id) ||
      source === undefined ||
      target === undefined ||
      (kind !== "configured" && kind !== "observed")
    ) {
      throw new TypeError("Topology edge has an invalid ID, endpoint or kind.");
    }
    ids.add(id);
    return { id, source, target, kind };
  });
};

const projectNodes = (ordered: readonly IndexedNode[], depth: number) => {
  const representatives: string[] = [];
  const projected = new Map<
    string,
    ProjectedTopologyNode & { members: string[] }
  >();
  for (const { node, level, parentIndex } of ordered) {
    const representative =
      level <= depth ? node.id : representatives[parentIndex];
    representatives.push(representative);
    const group = projected.get(representative);
    if (group) {
      group.members.push(node.id);
    } else {
      projected.set(representative, {
        ...node,
        level,
        members: [node.id]
      });
    }
  }
  return {
    representatives,
    nodes: [...projected.values()].map(({ members, ...node }) => ({
      ...node,
      members: sortedMembers(members)
    }))
  };
};

const projectEdges = (
  edges: readonly IndexedEdge[],
  representatives: readonly string[]
) => {
  const connections = new Map<
    string,
    ProjectedTopologyEdge & { members: string[] }
  >();
  for (const edge of edges) {
    const source = representatives[edge.source];
    const target = representatives[edge.target];
    const id = JSON.stringify([source, target, edge.kind]);
    const connection = connections.get(id);
    if (connection) {
      connection.members.push(edge.id);
    } else {
      connections.set(id, {
        id,
        source,
        target,
        kind: edge.kind,
        members: [edge.id]
      });
    }
  }

  return [...connections.values()].map(({ members, ...edge }) => ({
    ...edge,
    members: sortedMembers(members)
  }));
};

export const prepareTopology = (data: TopologyData) => {
  const { ordered, indices, maxDepth } = indexNodes(data.nodes);
  const edges = indexEdges(data.edges, indices);
  return (depth: number): TopologyProjection => {
    if (!Number.isSafeInteger(depth) || depth < 0) {
      throw new TypeError("Topology depth must be a nonnegative integer.");
    }
    const { representatives, nodes } = projectNodes(ordered, depth);
    return {
      depth: Math.min(depth, maxDepth),
      maxDepth,
      nodes,
      edges: projectEdges(edges, representatives)
    };
  };
};

export const projectTopology = (
  data: TopologyData,
  depth: number
): TopologyProjection => prepareTopology(data)(depth);

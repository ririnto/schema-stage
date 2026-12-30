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

const projectNodes = (nodes: readonly TopologyNode[], depth: number) => {
  const ids = new Set<string>();
  for (const { id, label } of nodes) {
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
  }

  const children = new Map<string | undefined, TopologyNode[]>();
  for (const node of nodes) {
    if (node.parent !== undefined && !ids.has(node.parent)) {
      throw new TypeError("Topology node has an unknown parent.");
    }
    const siblings = children.get(node.parent);
    if (siblings) {
      siblings.push(node);
    } else {
      children.set(node.parent, [node]);
    }
  }

  const queue = [...(children.get(undefined) ?? [])].map((node) => ({
    node,
    level: 0,
    representative: node.id
  }));
  const representatives = new Map<string, string>();
  const projected = new Map<
    string,
    ProjectedTopologyNode & { members: string[] }
  >();
  let maxDepth = 0;

  for (const { node, level, representative } of queue) {
    maxDepth = Math.max(maxDepth, level);
    representatives.set(node.id, representative);
    const group = projected.get(representative);
    if (group) {
      group.members.push(node.id);
    } else {
      projected.set(representative, {
        id: node.id,
        label: node.label,
        ...(node.parent === undefined ? {} : { parent: node.parent }),
        level,
        members: [node.id]
      });
    }
    for (const child of children.get(node.id) ?? []) {
      queue.push({
        node: child,
        level: level + 1,
        representative: level < depth ? child.id : representative
      });
    }
  }

  if (representatives.size !== nodes.length) {
    throw new TypeError("Topology hierarchy contains a cycle.");
  }

  return {
    maxDepth,
    representatives,
    nodes: [...projected.values()].map(({ members, ...node }) => ({
      ...node,
      members: sortedMembers(members)
    }))
  };
};

const projectEdges = (
  edges: readonly TopologyEdge[],
  representatives: ReadonlyMap<string, string>
) => {
  const edgeIds = new Set<string>();
  const connections = new Map<
    string,
    ProjectedTopologyEdge & { members: string[] }
  >();
  for (const edge of edges) {
    const source = representatives.get(edge.source);
    const target = representatives.get(edge.target);
    if (
      typeof edge.id !== "string" ||
      !edge.id ||
      edgeIds.has(edge.id) ||
      source === undefined ||
      target === undefined ||
      (edge.kind !== "configured" && edge.kind !== "observed")
    ) {
      throw new TypeError("Topology edge has an invalid ID, endpoint or kind.");
    }
    edgeIds.add(edge.id);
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

/** Project a host-supplied directed graph onto an explicit hierarchy depth. */
export const projectTopology = (
  data: TopologyData,
  depth: number
): TopologyProjection => {
  if (!Number.isSafeInteger(depth) || depth < 0) {
    throw new TypeError("Topology depth must be a nonnegative integer.");
  }
  const { maxDepth, representatives, nodes } = projectNodes(data.nodes, depth);
  return {
    depth: Math.min(depth, maxDepth),
    maxDepth,
    nodes,
    edges: projectEdges(data.edges, representatives)
  };
};

import type {
  ProjectedTopologyEdge,
  ProjectedTopologyNode,
  TopologyProjection
} from "@schema-stage/core";

export const nodeWidth = 156;
export const nodeHeight = 58;
const horizontalStep = 240;
const verticalStep = 190;
const margin = 100;

interface Point {
  x: number;
  y: number;
}

interface GraphNode extends Point {
  node: ProjectedTopologyNode;
}

interface GraphEdge {
  edge: ProjectedTopologyEdge;
  path: string;
}

interface GraphLayout {
  width: number;
  height: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

const compare = (left: string, right: string) => {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
};

const ancestry = (
  node: ProjectedTopologyNode,
  byId: ReadonlyMap<string, ProjectedTopologyNode>
) => {
  const ids = [node.id];
  let { parent } = node;
  while (parent !== undefined) {
    ids.unshift(parent);
    parent = byId.get(parent)?.parent;
  }
  return JSON.stringify(ids);
};

type Side = -1 | 1;
type Endpoint = "source" | "target";

interface RoutedEdge {
  edge: ProjectedTopologyEdge;
  start: GraphNode;
  end: GraphNode;
  sourceSide: Side;
  targetSide: Side;
}

const routedEdge = (
  edge: ProjectedTopologyEdge,
  start: GraphNode,
  end: GraphNode
): RoutedEdge => {
  if (edge.source === edge.target) {
    return { edge, start, end, sourceSide: -1, targetSide: -1 };
  }
  if (start.y === end.y) {
    const side = start.x < end.x ? 1 : -1;
    return { edge, start, end, sourceSide: side, targetSide: side };
  }
  const sourceSide = start.y < end.y ? 1 : -1;
  return {
    edge,
    start,
    end,
    sourceSide,
    targetSide: sourceSide === 1 ? -1 : 1
  };
};

const portKey = (route: RoutedEdge, endpoint: Endpoint) =>
  JSON.stringify([route.edge.id, endpoint]);

const portOffsets = (routes: RoutedEdge[]) => {
  const groups = new Map<string, string[]>();
  for (const route of routes) {
    for (const endpoint of ["source", "target"] as const) {
      const source = endpoint === "source";
      const key = JSON.stringify([
        source ? route.edge.source : route.edge.target,
        source ? route.sourceSide : route.targetSide
      ]);
      const group = groups.get(key) ?? [];
      group.push(portKey(route, endpoint));
      groups.set(key, group);
    }
  }
  const offsets = new Map<string, number>();
  for (const group of groups.values()) {
    if (group.length > 8) {
      return undefined;
    }
    for (const [index, key] of group.entries()) {
      offsets.set(key, (index - (group.length - 1) / 2) * 18);
    }
  }
  return offsets;
};

const portPoint = (
  node: GraphNode,
  side: Side,
  route: RoutedEdge,
  endpoint: Endpoint,
  offsets: ReadonlyMap<string, number>
): Point => {
  const offset = offsets.get(portKey(route, endpoint));
  if (offset === undefined) {
    throw new TypeError("Missing graph port.");
  }
  return { x: node.x + offset, y: node.y + (side * nodeHeight) / 2 };
};

const edgePath = (
  route: RoutedEdge,
  offsets: ReadonlyMap<string, number>,
  lane?: number
): string => {
  const { edge, start, end, sourceSide, targetSide } = route;
  const from = portPoint(start, sourceSide, route, "source", offsets);
  const to = portPoint(end, targetSide, route, "target", offsets);
  const fromY = from.y + sourceSide * 24;
  const toY = to.y + targetSide * 24;
  const begin = `M ${from.x} ${from.y} L ${from.x} ${fromY}`;
  const finish = `L ${to.x} ${to.y}`;
  if (lane !== undefined) {
    return `${begin} L ${lane} ${fromY} L ${lane} ${toY} L ${to.x} ${toY} ${finish}`;
  }
  if (edge.source === edge.target) {
    const high = edge.kind === "observed" ? 80 : 100;
    return `${begin} C ${from.x - 48} ${start.y - high} ${to.x + 48} ${start.y - high} ${to.x} ${toY} ${finish}`;
  }
  if (start.y === end.y) {
    const kindOffset = edge.kind === "observed" ? 16 : 32;
    const curveY = start.y + sourceSide * (60 + kindOffset);
    return `${begin} C ${from.x} ${curveY} ${to.x} ${curveY} ${to.x} ${toY} ${finish}`;
  }
  const middle = (fromY + toY) / 2;
  return `${begin} C ${from.x} ${middle} ${to.x} ${middle} ${to.x} ${toY} ${finish}`;
};

export const layoutTopologyGraph = (
  projection: TopologyProjection
): GraphLayout | undefined => {
  if (
    projection.nodes.length > 24 ||
    projection.edges.length > 48 ||
    projection.depth > 5
  ) {
    return undefined;
  }
  const byId = new Map(projection.nodes.map((node) => [node.id, node]));
  const keys = new Map(
    projection.nodes.map((node) => [node.id, ancestry(node, byId)])
  );
  const levels = Array.from({ length: projection.depth + 1 }, (_, level) => {
    const nodes = projection.nodes.filter((node) => node.level === level);
    nodes.sort((left, right) =>
      compare(keys.get(left.id) ?? left.id, keys.get(right.id) ?? right.id)
    );
    return nodes;
  });
  const maxWidth = Math.max(1, ...levels.map((nodes) => nodes.length));
  if (maxWidth > 8) {
    return undefined;
  }
  const nodeRegionWidth = Math.max(
    480,
    (maxWidth - 1) * horizontalStep + 2 * margin
  );
  const height = projection.depth * verticalStep + 2 * margin + nodeHeight;
  const nodes = levels.flatMap((items, level) =>
    items.map((node, index) => ({
      node,
      x:
        (nodeRegionWidth - (items.length - 1) * horizontalStep) / 2 +
        index * horizontalStep,
      y: margin + nodeHeight / 2 + level * verticalStep
    }))
  );
  const positions = new Map(nodes.map((node) => [node.node.id, node]));
  const routes = projection.edges.map((edge) => {
    const start = positions.get(edge.source);
    const end = positions.get(edge.target);
    if (!start || !end) {
      throw new TypeError("Missing projected graph endpoint.");
    }
    return routedEdge(edge, start, end);
  });
  routes.sort((left, right) => compare(left.edge.id, right.edge.id));
  const offsets = portOffsets(routes);
  if (!offsets) {
    return undefined;
  }
  let lanes = 0;
  const edges = routes.map((route) => {
    let lane: number | undefined;
    if (Math.abs(route.start.node.level - route.end.node.level) > 1) {
      lanes += 1;
      lane = nodeRegionWidth + lanes * 24;
    }
    return { edge: route.edge, path: edgePath(route, offsets, lane) };
  });
  const width = nodeRegionWidth + (lanes > 0 ? (lanes + 1) * 24 : 0);
  return { width, height, nodes, edges };
};

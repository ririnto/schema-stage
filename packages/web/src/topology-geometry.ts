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

export interface Point {
  x: number;
  y: number;
}

interface GraphNode extends Point {
  node: ProjectedTopologyNode;
}

export type PathSegment =
  | { type: "line"; to: Point }
  | { type: "cubic"; first: Point; second: Point; to: Point };

export interface GraphPath {
  from: Point;
  segments: PathSegment[];
}

interface GraphEdge {
  edge: ProjectedTopologyEdge;
  path: GraphPath;
}

export interface GraphLayout {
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
  const ids: [string, ...string[]] = [node.id];
  let { parent } = node;
  while (parent !== undefined) {
    ids.unshift(parent);
    parent = byId.get(parent)?.parent;
  }
  return ids;
};

type Side = -1 | 1;
type Endpoint = "source" | "target";

interface RoutedEdge {
  edge: ProjectedTopologyEdge;
  start: GraphNode;
  end: GraphNode;
  sourceSide: Side;
  targetSide: Side;
  sourceOffset: number;
  targetOffset: number;
}

const routedEdge = (
  edge: ProjectedTopologyEdge,
  start: GraphNode,
  end: GraphNode
): RoutedEdge => {
  if (edge.source === edge.target) {
    return {
      edge,
      start,
      end,
      sourceSide: -1,
      targetSide: -1,
      sourceOffset: 0,
      targetOffset: 0
    };
  }
  if (start.y === end.y) {
    const side = start.x < end.x ? 1 : -1;
    return {
      edge,
      start,
      end,
      sourceSide: side,
      targetSide: side,
      sourceOffset: 0,
      targetOffset: 0
    };
  }
  const sourceSide = start.y < end.y ? 1 : -1;
  return {
    edge,
    start,
    end,
    sourceSide,
    targetSide: sourceSide === 1 ? -1 : 1,
    sourceOffset: 0,
    targetOffset: 0
  };
};

const placePorts = (routes: RoutedEdge[], limit: number) => {
  const groups = new Map<string, { route: RoutedEdge; endpoint: Endpoint }[]>();
  for (const route of routes) {
    for (const endpoint of ["source", "target"] as const) {
      const source = endpoint === "source";
      const key = JSON.stringify([
        source ? route.edge.source : route.edge.target,
        source ? route.sourceSide : route.targetSide
      ]);
      const group = groups.get(key) ?? [];
      group.push({ route, endpoint });
      groups.set(key, group);
    }
  }
  for (const group of groups.values()) {
    if (group.length > limit) {
      return false;
    }
    const distance = Math.min(
      18,
      (nodeWidth - 30) / Math.max(1, group.length - 1)
    );
    for (const [index, { route, endpoint }] of group.entries()) {
      const offset = (index - (group.length - 1) / 2) * distance;
      if (endpoint === "source") {
        route.sourceOffset = offset;
      } else {
        route.targetOffset = offset;
      }
    }
  }
  return true;
};

const portPoint = (node: GraphNode, side: Side, offset: number): Point => ({
  x: node.x + offset,
  y: node.y + (side * nodeHeight) / 2
});

const line = (x: number, y: number): PathSegment => ({
  type: "line",
  to: { x, y }
});

const cubic = (first: Point, second: Point, to: Point): PathSegment => ({
  type: "cubic",
  first,
  second,
  to
});

const edgePath = (route: RoutedEdge, lane?: number): GraphPath => {
  const { edge, start, end, sourceSide, targetSide } = route;
  const from = portPoint(start, sourceSide, route.sourceOffset);
  const to = portPoint(end, targetSide, route.targetOffset);
  const fromY = from.y + sourceSide * 24;
  const toY = to.y + targetSide * 24;
  const segments = [line(from.x, fromY)];
  if (lane !== undefined) {
    segments.push(line(lane, fromY), line(lane, toY), line(to.x, toY));
  } else if (edge.source === edge.target) {
    const high = edge.kind === "observed" ? 80 : 100;
    segments.push(
      cubic(
        { x: from.x - 48, y: start.y - high },
        { x: to.x + 48, y: start.y - high },
        { x: to.x, y: toY }
      )
    );
  } else if (start.y === end.y) {
    const kindOffset = edge.kind === "observed" ? 16 : 32;
    const curveY = start.y + sourceSide * (60 + kindOffset);
    segments.push(
      cubic(
        { x: from.x, y: curveY },
        { x: to.x, y: curveY },
        { x: to.x, y: toY }
      )
    );
  } else {
    const middle = (fromY + toY) / 2;
    segments.push(
      cubic(
        { x: from.x, y: middle },
        { x: to.x, y: middle },
        { x: to.x, y: toY }
      )
    );
  }
  segments.push(line(to.x, to.y));
  return { from, segments };
};

const coordinates = ({ x, y }: Point) => `${x} ${y}`;

export const svgPath = ({ from, segments }: GraphPath) =>
  [
    `M ${coordinates(from)}`,
    ...segments.map((segment) =>
      segment.type === "line"
        ? `L ${coordinates(segment.to)}`
        : `C ${coordinates(segment.first)} ${coordinates(segment.second)} ${coordinates(segment.to)}`
    )
  ].join(" ");

interface GridPositions {
  nodes: GraphNode[];
  nodeRegionWidth: number;
  height: number;
  localLanes?: ReadonlyMap<string, { start: number; used: number }>;
}

const arrangeRows = (
  levels: ProjectedTopologyNode[][],
  accelerated: boolean
): GridPositions => {
  const rows = accelerated
    ? levels.flatMap((items) =>
        Array.from({ length: Math.ceil(items.length / 8) }, (_, index) =>
          items.slice(index * 8, (index + 1) * 8)
        )
      )
    : levels;
  const maxWidth = Math.max(1, ...rows.map((nodes) => nodes.length));
  const nodeRegionWidth = Math.max(
    480,
    (maxWidth - 1) * horizontalStep + 2 * margin
  );
  const height =
    Math.max(0, rows.length - 1) * verticalStep + 2 * margin + nodeHeight;
  const nodes = rows.flatMap((items, row) =>
    items.map((node, index) => ({
      node,
      x:
        (nodeRegionWidth - (items.length - 1) * horizontalStep) / 2 +
        index * horizontalStep,
      y: margin + nodeHeight / 2 + row * verticalStep
    }))
  );
  return { nodes, nodeRegionWidth, height };
};

const arrangeClusters = (
  levels: ProjectedTopologyNode[][],
  rootOf: ReadonlyMap<string, string>,
  edges: TopologyProjection["edges"]
): GridPositions => {
  const rootCount = levels[0].length;
  const columnsPerRoot = Math.floor(8 / rootCount);
  const localLanes = new Map<string, { start: number; used: number }>();
  let next = margin;
  const clusters = levels[0].map((root) => {
    const items = levels.map((level) =>
      level.filter((node) => rootOf.get(node.id) === root.id)
    );
    const columns = Math.min(
      columnsPerRoot,
      Math.max(1, ...items.map((level) => level.length))
    );
    const span = columns * horizontalStep;
    const left = next;
    const routes = edges.filter(
      (edge) =>
        rootOf.get(edge.source) === root.id &&
        rootOf.get(edge.target) === root.id
    ).length;
    localLanes.set(root.id, { start: left + span, used: 0 });
    next += span + (routes + 1) * 12 + 24;
    return { items, columns, span, left };
  });
  let row = 0;
  const nodes: GraphNode[] = [];
  for (let level = 0; level < levels.length; level += 1) {
    for (const cluster of clusters) {
      const { items, columns, span, left } = cluster;
      const levelNodes = items[level];
      for (const [index, node] of levelNodes.entries()) {
        const column = index % columns;
        const rowLength = Math.min(
          columns,
          levelNodes.length - (index - column)
        );
        nodes.push({
          node,
          x:
            left +
            (span - (rowLength - 1) * horizontalStep) / 2 +
            column * horizontalStep,
          y:
            margin +
            nodeHeight / 2 +
            (row + Math.floor(index / columns)) * verticalStep
        });
      }
    }
    row += Math.max(
      1,
      ...clusters.map(({ items, columns }) =>
        Math.ceil(items[level].length / columns)
      )
    );
  }
  return {
    nodes,
    nodeRegionWidth: next + margin,
    height: Math.max(0, row - 1) * verticalStep + 2 * margin + nodeHeight,
    localLanes
  };
};

export const layoutTopologyGraph = (
  projection: TopologyProjection,
  accelerated = false
): GraphLayout | undefined => {
  if (
    projection.nodes.length > (accelerated ? 64 : 24) ||
    projection.edges.length > (accelerated ? 128 : 48) ||
    projection.depth > (accelerated ? 8 : 5)
  ) {
    return undefined;
  }
  const byId = new Map(projection.nodes.map((node) => [node.id, node]));
  const lineages = projection.nodes.map((node) => ({
    id: node.id,
    ids: ancestry(node, byId)
  }));
  const keys = new Map(
    lineages.map(({ id, ids }) => [id, JSON.stringify(ids)])
  );
  const rootOf = new Map(lineages.map(({ id, ids }) => [id, ids[0]]));
  const levels = Array.from({ length: projection.depth + 1 }, (_, level) => {
    const nodes = projection.nodes.filter((node) => node.level === level);
    nodes.sort((left, right) =>
      compare(keys.get(left.id) ?? left.id, keys.get(right.id) ?? right.id)
    );
    return nodes;
  });
  const maxLevelWidth = Math.max(1, ...levels.map((nodes) => nodes.length));
  if (maxLevelWidth > (accelerated ? 24 : 8)) {
    return undefined;
  }
  const clustered =
    accelerated &&
    projection.depth > 0 &&
    levels[0].length >= 2 &&
    levels[0].length <= 8;
  const { nodes, nodeRegionWidth, height, localLanes } = clustered
    ? arrangeClusters(levels, rootOf, projection.edges)
    : arrangeRows(levels, accelerated);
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
  if (!placePorts(routes, accelerated ? 16 : 8)) {
    return undefined;
  }
  let lanes = 0;
  const laneStep = accelerated ? 12 : 24;
  const edges = routes.map((route) => {
    let lane: number | undefined;
    if (Math.abs(route.start.y - route.end.y) > verticalStep) {
      const root = rootOf.get(route.edge.source);
      const local =
        root !== undefined && root === rootOf.get(route.edge.target)
          ? localLanes?.get(root)
          : undefined;
      if (local) {
        local.used += 1;
        lane = local.start + local.used * laneStep;
      } else {
        lanes += 1;
        lane = nodeRegionWidth + lanes * laneStep;
      }
    }
    return { edge: route.edge, path: edgePath(route, lane) };
  });
  const width = nodeRegionWidth + (lanes > 0 ? (lanes + 1) * laneStep : 0);
  return { width, height, nodes, edges };
};

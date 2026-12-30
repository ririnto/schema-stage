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

const edgePath = (
  edge: ProjectedTopologyEdge,
  start: Point,
  end: Point
): string => {
  if (edge.source === edge.target) {
    const high = edge.kind === "observed" ? 80 : 100;
    return `M ${start.x - 26} ${start.y - nodeHeight / 2} C ${start.x - 78} ${start.y - high} ${start.x + 78} ${start.y - high} ${start.x + 26} ${start.y - nodeHeight / 2}`;
  }
  const kindOffset = edge.kind === "observed" ? 16 : 32;
  if (start.y === end.y) {
    const direction = start.x < end.x ? 1 : -1;
    const side = direction;
    const edgeY = start.y + (side * nodeHeight) / 2;
    const controlY = start.y + side * (60 + kindOffset);
    return `M ${start.x} ${edgeY} C ${start.x} ${controlY} ${end.x} ${controlY} ${end.x} ${edgeY}`;
  }
  const direction = start.y < end.y ? 1 : -1;
  const offset = direction * kindOffset;
  const sourceY = start.y + (direction * nodeHeight) / 2;
  const targetY = end.y - (direction * nodeHeight) / 2;
  const middle = (sourceY + targetY) / 2;
  return `M ${start.x + offset} ${sourceY} C ${start.x + offset} ${middle} ${end.x + offset} ${middle} ${end.x + offset} ${targetY}`;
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
  const width = Math.max(480, (maxWidth - 1) * horizontalStep + 2 * margin);
  const height = projection.depth * verticalStep + 2 * margin + nodeHeight;
  const nodes = levels.flatMap((items, level) =>
    items.map((node, index) => ({
      node,
      x:
        (width - (items.length - 1) * horizontalStep) / 2 +
        index * horizontalStep,
      y: margin + nodeHeight / 2 + level * verticalStep
    }))
  );
  const positions = new Map(nodes.map((node) => [node.node.id, node]));
  const edges = projection.edges.map((edge) => {
    const start = positions.get(edge.source);
    const end = positions.get(edge.target);
    if (!start || !end) {
      throw new TypeError("Missing projected graph endpoint.");
    }
    return { edge, path: edgePath(edge, start, end) };
  });
  edges.sort((left, right) => compare(left.edge.id, right.edge.id));
  return { width, height, nodes, edges };
};

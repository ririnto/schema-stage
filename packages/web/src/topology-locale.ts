const english = {
  graph: "Directed graph",
  fit: "Fit graph",
  tables: "Graph as tables",
  accelerationUnavailable:
    "Accelerated rendering is unavailable. Use the graph or complete tables.",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetView: "Reset view",
  focusSelection: "Focus selection",
  graphHelp:
    "Select a node or arrow, or use the equivalent tables below. Scroll the graph to see all nodes. Counts are represented IDs, not traffic.",
  acceleratedHelp:
    "Drag to pan or scroll and pinch to zoom when acceleration is available. Select a node or arrow or use the equivalent tables below. Counts are represented IDs, not traffic.",
  graphLimit:
    "This scope is too dense for the bounded graph preview. Use the complete tables or reduce the detail level.",
  nodes: "Topology nodes",
  connections: "Directed connections",
  node: "Node",
  parent: "Parent",
  root: "Root",
  source: "Source",
  target: "Target",
  kind: "Connection kind",
  configured: "Configured",
  observed: "Observed",
  members: "Represented IDs",
  inspect: "Inspect",
  selection: "Selection evidence",
  noSelection: "Select a node or connection to inspect its IDs.",
  depth: (level: string, max: string) => `Detail level ${level} of ${max}`,
  less: "Less detail",
  more: "More detail",
  empty: "No topology nodes.",
  noEdges: "No connections at this scope.",
  loading: "Loading topology…",
  error: "Topology could not be loaded.",
  connection: (source: string, target: string, kind: string) =>
    `${source} → ${target} · ${kind}`
};

export type TopologyTableMessages = typeof english;

const korean: TopologyTableMessages = {
  graph: "방향 그래프",
  fit: "그래프 맞춤",
  tables: "그래프 표로 보기",
  accelerationUnavailable:
    "가속 렌더링을 사용할 수 없습니다. 기본 그래프 또는 전체 표를 이용하세요.",
  zoomIn: "확대",
  zoomOut: "축소",
  resetView: "뷰 초기화",
  focusSelection: "선택 항목 확대",
  graphHelp:
    "노드나 화살표를 선택하거나 아래 표를 이용하세요. 그래프를 스크롤하면 모든 노드를 볼 수 있습니다. 표시 숫자는 포함된 ID 수이며 트래픽이 아닙니다.",
  acceleratedHelp:
    "가속 그래프에서는 끌어서 이동하고 스크롤하거나 두 손가락으로 확대·축소하세요. 노드나 화살표 또는 아래 표에서 선택하세요. 수치는 트래픽이 아닌 ID 개수입니다.",
  graphLimit:
    "이 범위는 그래프 미리 보기 한계를 초과합니다. 전체 표를 사용하거나 상세 수준을 낮추세요.",
  nodes: "토폴로지 노드",
  connections: "방향 연결",
  node: "노드",
  parent: "상위 노드",
  root: "루트",
  source: "출발",
  target: "대상",
  kind: "연결 유형",
  configured: "설정됨",
  observed: "관측됨",
  members: "포함된 ID",
  inspect: "확인",
  selection: "선택 증거",
  noSelection: "노드 또는 연결을 선택하여 ID를 확인하세요.",
  depth: (level, max) => `상세 수준 ${level}/${max}`,
  less: "상세 수준 낮추기",
  more: "상세 수준 높이기",
  empty: "토폴로지 노드가 없습니다.",
  noEdges: "이 범위에 연결이 없습니다.",
  loading: "토폴로지 로딩 중…",
  error: "토폴로지를 불러올 수 없습니다.",
  connection: (source, target, kind) => `${source} → ${target} · ${kind}`
};

export const topologyMessages = (
  lang: string,
  overrides?: Partial<TopologyTableMessages>
) => ({
  ...(lang.startsWith("ko") ? korean : english),
  ...overrides
});

const english = {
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

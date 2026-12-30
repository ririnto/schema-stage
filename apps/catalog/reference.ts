import { locale } from "./locale.ts";

type Reference = readonly [
  contract: string,
  purpose: string,
  states: string,
  interaction: string,
  host: string
];

const en = {
  text: [
    "text",
    "Display document headings, body copy and captions.",
    "Title, body, caption, semantic tone, literal or bound value.",
    "Static reading; no action.",
    "Supply safe plain text, bindings and the document language."
  ],
  group: [
    "group",
    "Arrange related nodes in a responsive section.",
    "Title, description, one to four columns, collapsed or expanded disclosure, host-owned modal or nonmodal contextual popover, conditional visibility.",
    "Native summary toggles by pointer or keyboard; modal focus and close requests use native dialog semantics; popover supports nonmodal contextual actions and dismissal requests.",
    "Choose content hierarchy and condition; own overlay open state and dismissal acceptance."
  ],
  metric: [
    "metric",
    "Present a labeled numeric or textual reading.",
    "Bound or literal value, semantic tone, optional annotation.",
    "Static reading; numeric values follow the locale.",
    "Supply measurement, unit and annotation."
  ],
  status: [
    "status",
    "Describe a state and optionally announce changes.",
    "Static, polite live status, assertive alert, semantic tone.",
    "Live regions convey changes without requiring focus.",
    "Keep IDs and accessible names stable; choose urgency thoughtfully."
  ],
  progress: [
    "progress",
    "Show the completion of an ongoing task.",
    "Determinate percentage from zero to 100, indeterminate state, semantic tone and annotation.",
    "Native accessible progressbar with no focus or action. An unknown percentage does not imply zero.",
    "Supply truthful progress and update the document; use a status announcement if completion needs to be announced."
  ],
  link: [
    "link",
    "Navigate to a host-approved destination.",
    "Approved link or inert label; optional new tab from the host.",
    "Native link navigation by keyboard or pointer.",
    "Resolve destination identifiers to allowed URLs."
  ],
  theme: [
    "theme",
    "Choose a display appearance.",
    "System, light and dark.",
    "Native selection controls and visible current choice.",
    "Supply the initial theme and labels."
  ],
  button: [
    "button",
    "Dispatch a declared action.",
    "Normal, semantic tone, pressed, disabled.",
    "Native activation with Enter, Space or pointer.",
    "Authorize and execute the event; return new document state."
  ],
  grid: [
    "grid",
    "Explore a matrix of selectable cells.",
    "Column headers, cell labels, annotations, semantic tones, selected and disabled cells, current step.",
    "Focus and activate individual cells.",
    "Supply stable cell IDs and interpret declared selection events."
  ],
  table: [
    "table",
    "Read structured records and invoke row actions.",
    "Rows, empty state, cell value, link, date-time, semantic tone, row actions.",
    "Native reading order and keyboard-accessible actions.",
    "Supply records, approved links and authorization for actions."
  ],
  "data-grid": [
    "table.dataGrid",
    "Explore dense records while keeping source identities intact.",
    "Virtual scrolling, optional flat-source pagination, host-loaded versioned blocks, sorting, filtering, visibility, host-owned flat views, grouping and totals, pivot, tree, range selection, copy and paste preview, local XLSX export, column resize, reorder and pinning.",
    "Keyboard and pointer selection; controls for sorting, filtering, paging, hierarchy and column layout.",
    "Own source data and remote queries, editing, permission-scoped clipboard and workbook export, saved views, and layout policies; handle row actions."
  ],
  scatter: [
    "scatter",
    "Plot explicit quantitative observations against two declared axes.",
    "Signed observations, overlapping counts, selected and disabled points, empty and read-only views.",
    "Pointer markers and native coordinate table; overlap exposes members without selecting one.",
    "Provide domains, units and stable observation IDs; accept selection by returning the document."
  ],
  heatmap: [
    "heatmap",
    "Compare a rectangular matrix of explicitly supplied numeric readings.",
    "Measured zero, stale last value, missing, paused, error, empty matrix, selection and disabled cells, declared numerical range.",
    "Native semantic table or keyboard-navigable selectable grid, local scrolling and stable row and column headers.",
    "Supply complete authorized cells and units; authorize selection, aggregate measurements and supply accepted state."
  ],
  chart: [
    "chart",
    "Compare selectable quantitative columns.",
    "Labeled points, selected and disabled points, semantic tones.",
    "Select a point by keyboard or pointer.",
    "Map stable point IDs to business meaning and interpret events."
  ],
  timeline: [
    "timeline",
    "Read observations on a shared time axis.",
    "Full and compact displays, measured zero, missing sample, pause, cursor, pinned preview and optional host-controlled sample interval.",
    "Navigate and pin readings or choose an interval with native endpoint controls.",
    "Supply timestamps, series, units and optional controlled cursor."
  ],
  form: [
    "form",
    "Collect schema-directed values before submission.",
    "Scalar text, numeric and boolean fields, single and multiple choices, multiline notes, date-time, conditional visibility, disabled and required fields, validation and changed-document review. The state gallery shows independent component specimens and a live composed form.",
    "Native labeled inputs, real focus and reset, keyboard submission and validation feedback; disabled values are excluded from submission (not a read-only value contract).",
    "Supply schema and business rules; persist only validated authorized submissions."
  ],
  slot: [
    "slot",
    "Embed an optional trusted host interface.",
    "Mounted content or plain fallback.",
    "Interaction is provided by the mounted component.",
    "Register trusted content by document and slot IDs; release resources on unmount."
  ],
  topology: [
    "host slot · topologyGraph / topologyTable",
    "Inspect directed relationships at explicit semantic hierarchy levels.",
    "Overview to detailed nodes, directed native graph, configured and observed connections, internal loops, original member IDs, table-only and dense fallback, loading, error and empty states.",
    "Shared pointer graph selection and native keyboard depth and evidence tables. Bounded SVG baseline; no accelerated planar renderer selected.",
    "Supply authorized nodes, hierarchy and edges; interpret selection, measurements and actions."
  ],
  spatial: [
    "host slot · spatial prototype",
    "Explore host-supplied three-dimensional observations.",
    "Perspective view, selected point, zoom, rotation, and accessible coordinate table; table remains available when WebGL is unavailable.",
    "Pointer selection and camera controls; keyboard selection via the coordinate table.",
    "Map stable IDs to finite coordinates, authorize actions and handle selection. Hardware-backed performance evidence is still pending."
  ]
} satisfies Record<string, Reference>;

const ko: Record<keyof typeof en, Reference> = {
  text: [
    "text",
    "문서 제목, 본문, 설명을 표시합니다.",
    "제목, 본문, 설명, 의미 색상, 직접 값 또는 바인딩 값.",
    "읽기 전용이며 동작이 없습니다.",
    "일반 텍스트, 바인딩 및 문서 언어를 제공합니다."
  ],
  group: [
    "group",
    "관련 노드를 반응형 섹션으로 구성합니다.",
    "제목, 설명, 1~4열, 접기·펼치기, 호스트 제어 모달 또는 비모달 문맥 팝오버, 조건부 표시.",
    "키보드와 포인터로 기본 펼침 영역을 조작하고, 모달은 기본 대화상자 초점 및 닫기 요청을 사용하고 팝오버는 비모달 문맥 동작 및 닫기 요청을 제공합니다.",
    "콘텐츠 계층과 조건을 결정하고 오버레이 열림 상태 및 닫기 수락을 관리합니다."
  ],
  metric: [
    "metric",
    "레이블이 있는 수치 또는 텍스트 측정값을 표시합니다.",
    "직접 값 또는 바인딩 값, 의미 색상, 선택적 보조 설명.",
    "읽기 전용이며 수치는 언어 설정에 맞춰 표시합니다.",
    "측정값, 단위 및 보조 설명을 제공합니다."
  ],
  status: [
    "status",
    "상태를 나타내며 필요한 경우 변경을 알립니다.",
    "정적 상태, 일반 알림, 긴급 경고, 의미 색상.",
    "라이브 영역이 초점 이동 없이 변경을 전달합니다.",
    "ID와 접근 가능한 이름을 유지하고 알림의 긴급도를 선택합니다."
  ],
  progress: [
    "progress",
    "진행 중인 작업의 완료 정도를 표시합니다.",
    "0~100% 진행률, 진행률 미정, 의미 색상, 보조 설명.",
    "기본 접근 가능한 진행률 표시이며 초점 이동이나 동작이 없습니다. 미정 상태는 0%와 구분합니다.",
    "실제 진행률로 문서를 갱신하고 완료 알림이 필요하면 상태 알림을 사용합니다."
  ],
  link: [
    "link",
    "호스트가 허용한 대상을 엽니다.",
    "허용된 링크 또는 비활성 레이블, 호스트에서 새 탭 지정 가능.",
    "키보드 또는 포인터로 기본 링크를 엽니다.",
    "대상 ID를 허용된 URL로 해석합니다."
  ],
  theme: [
    "theme",
    "화면 표시 모드를 선택합니다.",
    "시스템, 라이트, 다크.",
    "기본 선택 컨트롤이 현재 선택을 표시합니다.",
    "초기 테마와 레이블을 제공합니다."
  ],
  button: [
    "button",
    "선언된 동작을 발행합니다.",
    "기본, 의미 색상, 눌림, 비활성화.",
    "Enter, Space 또는 포인터로 실행합니다.",
    "이벤트 권한을 확인하고 실행한 뒤 새 문서 상태를 반환합니다."
  ],
  grid: [
    "grid",
    "선택 가능한 셀 행렬을 탐색합니다.",
    "열 제목, 셀 레이블, 보조 설명, 의미 색상, 선택, 비활성화, 현재 단계.",
    "개별 셀에 초점을 이동하고 실행합니다.",
    "안정적인 셀 ID를 제공하고 선택 이벤트를 해석합니다."
  ],
  table: [
    "table",
    "구조화된 레코드를 읽고 행 동작을 실행합니다.",
    "행, 빈 상태, 셀 값, 링크, 날짜·시간, 의미 색상, 행 동작.",
    "기본 읽기 순서와 키보드 접근 가능한 동작.",
    "레코드, 허용된 링크 및 동작 권한을 제공합니다."
  ],
  "data-grid": [
    "table.dataGrid",
    "원본 레코드의 식별자를 유지하며 많은 데이터를 탐색합니다.",
    "가상 스크롤, 일반 그리드의 선택적 페이지 구분, 호스트 버전 기반 블록, 정렬, 검색, 열 표시, 호스트 관리 보기, 그룹 및 합계, 피벗, 트리, 범위 선택, 복사 및 붙여넣기 미리보기, 로컬 XLSX 내보내기, 열 크기·순서·고정.",
    "키보드와 포인터 선택, 정렬·검색·페이지·계층·열 구성 조작.",
    "원본 데이터와 원격 질의, 편집, 권한 기반 클립보드와 통합 문서 내보내기, 저장된 보기 및 레이아웃 정책을 관리하고 행 동작을 처리합니다."
  ],
  scatter: [
    "scatter",
    "두 수치 축에 명시적인 관측값을 표시합니다.",
    "부호 있는 관측값, 겹침 수, 선택 및 비활성화, 빈 상태와 읽기 전용 보기.",
    "표시점과 좌표 표를 사용하며 겹친 관측값을 임의로 선택하지 않습니다.",
    "축 범위와 단위 및 안정적인 ID를 제공하고 문서를 반환하여 선택을 승인합니다."
  ],
  heatmap: [
    "heatmap",
    "명시적으로 제공된 수치의 직사각형 행렬을 비교합니다.",
    "측정된 0, 오래된 값, 누락, 일시 중단, 오류, 빈 행렬, 선택 및 비활성 셀, 지정된 수치 범위.",
    "기본 의미 표 또는 키보드로 탐색 가능한 선택 그리드, 내부 스크롤, 안정적인 행·열 제목.",
    "권한이 있는 모든 셀과 단위를 제공하고 선택을 승인하며 측정값을 집계합니다."
  ],
  chart: [
    "chart",
    "선택 가능한 수치 막대그래프를 비교합니다.",
    "레이블이 있는 포인트, 선택, 비활성화, 의미 색상.",
    "키보드 또는 포인터로 포인트를 선택합니다.",
    "안정적인 포인트 ID의 업무 의미를 정의하고 이벤트를 처리합니다."
  ],
  timeline: [
    "timeline",
    "공유 시간축에서 관측값을 읽습니다.",
    "상세·간결 표시, 실제 0, 누락, 일시 정지, 커서, 고정 미리보기 및 선택적 호스트 제어 샘플 범위.",
    "타임라인 시간을 탐색·고정하고 기본 시작·끝 조작으로 범위를 선택합니다.",
    "타임스탬프, 시계열, 단위 및 선택적 외부 커서 또는 수락된 범위를 제공합니다."
  ],
  form: [
    "form",
    "제출 전 스키마에 따라 값을 입력합니다.",
    "문자열, 숫자, 불리언, 단일·다중 선택, 여러 줄 텍스트, 날짜·시간, 조건부 표시, 비활성화, 필수, 검증 및 문서 변경 검토. 상태 갤러리는 독립적인 컴포넌트와 실제 조작 가능한 구성 예제를 보여 줍니다.",
    "레이블이 연결된 기본 입력, 실제 초점과 초기화, 키보드 제출, 검증 결과를 확인합니다. 비활성 값은 제출에서 제외되며 읽기 전용 값 규약과 다릅니다.",
    "스키마와 업무 규칙을 제공하고 권한 및 검증을 확인한 제출만 저장합니다."
  ],
  slot: [
    "slot",
    "신뢰할 수 있는 호스트 인터페이스를 포함합니다.",
    "마운트된 콘텐츠 또는 대체 텍스트.",
    "마운트된 컴포넌트가 상호작용을 제공합니다.",
    "문서 및 슬롯 ID로 콘텐츠를 등록하고 언마운트 시 자원을 해제합니다."
  ],
  topology: [
    "host slot · topologyGraph / topologyTable",
    "의미 계층별 방향 관계를 확인합니다.",
    "전체 개요부터 상세 노드, 방향 그래프, 설정·관측 연결 구분, 내부 루프, 원본 ID, 표 전용 및 밀집 범위 대체 보기, 로딩·오류·빈 상태.",
    "그래프 포인터 선택과 기본 키보드 상세 조작 및 증거 표를 공유합니다. 제한된 SVG 기준 구현이며 가속 평면 렌더러는 선정하지 않았습니다.",
    "권한이 있는 노드, 계층, 연결을 제공하고 선택, 측정 및 동작을 해석합니다."
  ],
  spatial: [
    "host slot · spatial prototype",
    "호스트가 제공한 3차원 관측값을 탐색합니다.",
    "원근 뷰, 포인트 선택, 확대·축소, 회전, 접근 가능한 좌표 표. WebGL을 사용할 수 없어도 표를 제공합니다.",
    "포인터 선택과 카메라 제어, 좌표 표를 통한 키보드 선택.",
    "안정적인 ID와 유한한 좌표를 매핑하고 선택 및 권한을 처리합니다. 실제 하드웨어 성능 검증은 아직 진행 전입니다."
  ]
};

const references: ReadonlyMap<string, Reference> = new Map(
  Object.entries(locale === "ko" ? ko : en)
);

export const componentReference = (id: string): Reference => {
  const result = references.get(id);
  if (!result) {
    throw new Error(`Missing component reference: ${id}`);
  }
  return result;
};

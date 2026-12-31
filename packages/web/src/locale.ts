const english = {
  progressIndeterminate: "In progress",
  progressPercent: (value: string) => `${value}%`,
  invalidDocument: "Unable to display this document.",
  required: "This field is required.",
  confirm: "Check this box to confirm.",
  invalidValue: "Enter a valid value.",
  tooShort: (count: number, formatted: string) =>
    `Enter at least ${formatted} ${count === 1 ? "character" : "characters"}.`,
  tooLong: (count: number, formatted: string) =>
    `Enter no more than ${formatted} ${count === 1 ? "character" : "characters"}.`,
  tooFewChoices: (count: number, formatted: string) =>
    `Choose at least ${formatted} ${count === 1 ? "option" : "options"}.`,
  staleChoices: "Some selections are no longer available. Update your choices.",
  selectOption: "Select an option",
  unavailableOption: "Selection unavailable",
  localTime: " (local time)",
  utcTime: " (UTC)",
  nonexistentTime: "This time does not exist. Choose another time.",
  ambiguousTime: "This time occurs twice. Choose the UTC offset.",
  chooseOffset: "Choose an offset",
  preciseTimeInput: "Use precise input",
  calendarTimeInput: "Use calendar input",
  changedFields: "The fields changed. Review them before submitting.",
  acceptChanges: "Accept changes",
  submissionFailed: "Submission failed. Try again.",
  heatmapStates: {
    measured: "Measured",
    stale: "Stale",
    missing: "Missing",
    paused: "Paused",
    error: "Error"
  },
  scatterEmpty: "No observations.",
  scatterPoint: "Observation",
  scatterAction: "Action",
  scatterChoose: "Select",
  scatterSelected: "Selected",
  scatterDisabled: "Selection unavailable",
  scatterReadHelp:
    "Scroll the plot locally. Exact coordinates are listed in the table.",
  scatterReadings: "Exact coordinates",
  scatterHelp:
    "Scroll the plot locally. Select a marker or use the coordinate table. Counted markers reveal individual observations in the table.",
  scatterOverlap: (count: string) => `${count} overlapping observations`,
  scatterSelect: (name: string) => `Select ${name}`,
  heatmapEmpty: "No measurements.",
  heatmapSelection: (reading: string) => `Selected: ${reading}`,
  heatmapRange: "Measurement range",
  heatmapRows: "Rows",
  heatmapHelp: "Use the arrow keys to move and Enter to request selection.",
  missingReading: (unit: string) => `Missing (${unit})`,
  resumed: "Resumed",
  preview: "Preview",
  latest: "Latest",
  pinned: "Pinned",
  timelineExplore: "Use ← → to explore.",
  timelinePin: "Click, tap or press Enter to pin.",
  timelineEscape: "Escape resets.",
  timelineEscapeToPin: (at: string) =>
    `Pinned ${at}. Escape returns to the pin.`,
  timelineReset: "Reset",
  timelineRange: "Selected time interval",
  timelineRangeStart: "Range start",
  timelineRangeEnd: "Range end",
  timelineRangeSelect: "Select visible interval",
  timelineRangeClear: "Clear interval",
  timelineRangeEmpty: "No interval selected.",
  timelineRangeUnavailable:
    "The selected interval is outside the available samples.",
  timelineUnpin: "Unpin",
  timelineButton: (summary: string) => `Pin reading, ${summary}`,
  valueOnly: "Value only",
  gridFilter: "Filter rows",
  gridDensity: "Density",
  gridDensityCompact: "Compact",
  gridDensityComfortable: "Comfortable",
  gridDensitySpacious: "Spacious",
  gridColumns: "Columns",
  moveColumn: (label: string) => `Move ${label}`,
  columnOrderHelp:
    "Drag a move button, or activate it and use the arrow keys or move buttons. Press Enter to apply or Escape to cancel.",
  columnOrderPosition: (label: string, position: string, total: string) =>
    `${label}: position ${position} of ${total}`,
  columnOrderEarlier: "Move earlier",
  columnOrderLater: "Move later",
  columnOrderApply: "Apply order",
  columnOrderCancel: "Cancel",
  pinColumn: (label: string) => `Pin ${label}`,
  gridPinLimited:
    "Some pinned columns scroll to leave room for the other columns.",
  resizeColumn: (label: string) => `Resize ${label}`,
  columnPixels: (pixels: string) => `${pixels} pixels`,
  gridSortable: "Sortable",
  gridEmpty: "No matching rows.",
  pivotDescription: (row: string, column: string, summary: string) =>
    `${summary} by ${row} and ${column}`,
  pivotCount: "Row count",
  pivotSum: (column: string) => `${column} sum`,
  pivotTotal: "Total",
  pivotEmpty: "No matching rows",
  pivotPrevious: "Previous columns",
  gridPreviousPage: "Previous page",
  gridBlockLoading: "Loading source rows…",
  gridBlockError: "Source rows could not be loaded.",
  gridBlockRetry: "Retry loading",
  gridBlockUnavailable:
    "The source block requires an empty paginated table and a valid source.",
  gridNextPage: "Next page",
  gridPage: (
    page: string,
    pages: string,
    first: string,
    last: string,
    total: string
  ) => `Page ${page} of ${pages} · Rows ${first}–${last} of ${total}`,
  pivotNext: "Next columns",
  pivotColumnPage: (first: string, last: string, total: string) =>
    `Columns ${first}–${last} of ${total}`,
  gridTreeHelp:
    "With a row focused, use Up and Down to move, Right to expand or enter a branch, and Left to collapse or go to its parent.",
  gridTreeToggle: (expanded: boolean, label: string) =>
    expanded ? `Collapse ${label}` : `Expand ${label}`,
  gridRangeHelp:
    "Use arrow keys to move and Shift with arrow keys to extend. You can also drag across cells.",
  gridRangeEmpty: "No cells selected",
  copySelection: "Copy selection",
  exportGrid: (rows: number, formatted: string) =>
    `Export ${formatted} ${rows === 1 ? "row" : "rows"} (.xlsx)`,
  exportGridCsv: (rows: number, formatted: string) =>
    `Export ${formatted} ${rows === 1 ? "row" : "rows"} (.csv)`,
  exportCsvPending: "Preparing CSV…",
  exportCsvSucceeded: "CSV download requested.",
  exportCsvFailed: "Could not create the CSV.",
  exportPending: "Preparing workbook…",
  exportSucceeded: "Workbook download requested.",
  exportFailed: "Could not create the workbook.",
  exportInvalid: "The view contains unsupported text or numbers.",
  exportTooLarge:
    "The view exceeds the export limits. Filter the rows or hide columns.",
  pasteHelp: "Paste plain text from a focused grid cell.",
  pastePreview: "Paste preview",
  pasteRow: "Row",
  pasteColumn: "Column",
  pasteText: "Proposed text",
  pasteApply: "Apply paste",
  pasteCancel: "Cancel paste",
  pasteRejected: "Paste rejected. No changes applied.",
  pasteApplied: "Paste applied.",
  pasteStale: "The grid changed. Paste again.",
  copyPending: "Copying selection…",
  copySucceeded: "Selection copied.",
  copyFailed: "Could not copy the selection.",
  copyUnavailable: "Clipboard is unavailable.",
  gridRangeCount: (rows: string, columns: string) =>
    `Selection: ${rows} × ${columns} (rows × columns)`,
  gridGroupLabel: (column: string, value: string) => `${column}: ${value}`,
  gridGroupCount: (count: number, formatted: string) =>
    `${formatted} ${count === 1 ? "row" : "rows"}`,
  gridGroupSum: (column: string, sum: string) => `${column} total: ${sum}`,
  gridGroupMissing: "No value",
  gridGroupBlank: "Blank",
  gridGroupText: (value: string) => `Text ${value}`,
  gridGroupNumber: (value: string) => `Number ${value}`,
  gridGroupBoolean: (value: string) => `Boolean ${value}`,
  gridCount: (shown: string, total: string) => `${shown} of ${total} rows`
};

export type SchemaStageMessages = typeof english;

const korean: SchemaStageMessages = {
  progressIndeterminate: "진행 중",
  progressPercent: (value) => `${value}%`,
  invalidDocument: "이 문서를 표시할 수 없습니다.",
  required: "필수 항목입니다.",
  confirm: "확인란에 체크하세요.",
  invalidValue: "올바른 값을 입력하세요.",
  tooShort: (_, count) => `${count}자 이상 입력하세요.`,
  tooLong: (_, count) => `${count}자 이하로 입력하세요.`,
  tooFewChoices: (_, count) => `옵션을 ${count}개 이상 선택하세요.`,
  staleChoices: "일부 선택 항목을 더 이상 사용할 수 없습니다. 다시 선택하세요.",
  selectOption: "옵션 선택",
  unavailableOption: "사용할 수 없는 선택 항목",
  localTime: " (현지 시간)",
  utcTime: " (UTC)",
  nonexistentTime: "존재하지 않는 시간입니다. 다른 시간을 선택하세요.",
  ambiguousTime: "이 시간이 두 번 발생합니다. UTC 오프셋을 선택하세요.",
  chooseOffset: "오프셋 선택",
  preciseTimeInput: "정밀 입력 사용",
  calendarTimeInput: "달력 입력 사용",
  changedFields: "입력 항목이 변경되었습니다. 제출하기 전에 확인하세요.",
  acceptChanges: "변경 사항 확인",
  submissionFailed: "제출에 실패했습니다. 다시 시도하세요.",
  heatmapStates: {
    measured: "측정됨",
    stale: "오래된 값",
    missing: "데이터 없음",
    paused: "일시 중단",
    error: "오류"
  },
  scatterEmpty: "관측값이 없습니다.",
  scatterPoint: "관측값",
  scatterAction: "동작",
  scatterChoose: "선택",
  scatterSelected: "선택됨",
  scatterDisabled: "선택 불가",
  scatterReadHelp:
    "그래프 내부를 스크롤할 수 있습니다. 표에서 정확한 좌표를 확인하세요.",
  scatterReadings: "정확한 좌표",
  scatterHelp:
    "그래프 내부를 스크롤할 수 있습니다. 표시점 또는 좌표 표에서 선택하세요. 겹친 표시점은 표에서 개별 관측값을 확인할 수 있습니다.",
  scatterOverlap: (count) => `겹친 관측값 ${count}개`,
  scatterSelect: (name) => `${name} 선택`,
  heatmapEmpty: "측정값이 없습니다.",
  heatmapSelection: (reading) => `선택: ${reading}`,
  heatmapRange: "측정 범위",
  heatmapRows: "행",
  heatmapHelp: "방향 키로 이동하고 Enter로 선택을 요청하세요.",
  missingReading: (unit) => `데이터 없음 (${unit})`,
  resumed: "측정 재개",
  preview: "미리 보기",
  latest: "최신",
  pinned: "고정",
  timelineExplore: "← → 키로 탐색하세요.",
  timelinePin: "클릭하거나 탭하거나 Enter 키를 눌러 고정하세요.",
  timelineEscape: "Esc 키를 누르면 초기화됩니다.",
  timelineEscapeToPin: (at) =>
    `${at}에 고정됨. Esc 키를 누르면 고정된 시점으로 돌아갑니다.`,
  timelineReset: "초기화",
  timelineRange: "선택 시간 범위",
  timelineRangeStart: "범위 시작",
  timelineRangeEnd: "범위 끝",
  timelineRangeSelect: "표시 범위 선택",
  timelineRangeClear: "범위 해제",
  timelineRangeEmpty: "선택한 범위가 없습니다.",
  timelineRangeUnavailable: "선택한 범위가 사용 가능한 샘플을 벗어났습니다.",
  timelineUnpin: "고정 해제",
  timelineButton: (summary) => `측정값 고정, ${summary}`,
  valueOnly: "값만 표시",
  gridFilter: "행 필터",
  gridDensity: "밀도",
  gridDensityCompact: "좁게",
  gridDensityComfortable: "보통",
  gridDensitySpacious: "넓게",
  gridColumns: "열 표시",
  moveColumn: (label) => `${label} 이동`,
  columnOrderHelp:
    "이동 버튼을 드래그하거나 선택한 뒤 방향키나 이동 버튼을 사용하세요. Enter로 적용하고 Escape로 취소할 수 있습니다.",
  columnOrderPosition: (label, position, total) =>
    `${label}: ${total}개 중 ${position}번째`,
  columnOrderEarlier: "앞으로 이동",
  columnOrderLater: "뒤로 이동",
  columnOrderApply: "순서 적용",
  columnOrderCancel: "취소",
  pinColumn: (label) => `${label} 고정`,
  gridPinLimited: "다른 열을 볼 수 있도록 일부 고정 열은 함께 스크롤됩니다.",
  resizeColumn: (label) => `${label} 너비 조정`,
  columnPixels: (pixels) => `${pixels}픽셀`,
  gridSortable: "정렬 가능",
  gridEmpty: "일치하는 행이 없습니다.",
  pivotDescription: (row, column, summary) =>
    `${row} 및 ${column}별 ${summary}`,
  pivotCount: "행 수",
  pivotSum: (column) => `${column} 합계`,
  pivotTotal: "합계",
  pivotEmpty: "일치하는 행 없음",
  pivotPrevious: "이전 열",
  gridPreviousPage: "이전 페이지",
  gridBlockLoading: "원본 행을 불러오는 중…",
  gridBlockError: "원본 행을 불러올 수 없습니다.",
  gridBlockRetry: "다시 불러오기",
  gridBlockUnavailable:
    "원본 블록에는 빈 페이지 구분 표와 유효한 원본이 필요합니다.",
  gridNextPage: "다음 페이지",
  gridPage: (page, pages, first, last, total) =>
    `${page}/${pages} 페이지 · 전체 ${total}개 중 ${first}–${last}행`,
  pivotNext: "다음 열",
  pivotColumnPage: (first, last, total) =>
    `전체 ${total}개 열 중 ${first}–${last}열`,
  gridTreeHelp:
    "행에 초점을 둔 상태에서 위·아래 방향키로 이동하고, 오른쪽으로 펼치거나 하위로, 왼쪽으로 접거나 상위로 이동하세요.",
  gridTreeToggle: (expanded, label) =>
    expanded ? `${label} 접기` : `${label} 펼치기`,
  gridRangeHelp:
    "방향키로 이동하고 Shift와 방향키로 범위를 확장하세요. 셀을 드래그할 수도 있습니다.",
  gridRangeEmpty: "선택된 셀이 없습니다",
  copySelection: "선택 범위 복사",
  exportGrid: (_, formatted) => `${formatted}행 내보내기 (.xlsx)`,
  exportGridCsv: (_, formatted) => `${formatted}행 내보내기 (.csv)`,
  exportCsvPending: "CSV 준비 중…",
  exportCsvSucceeded: "CSV 다운로드를 요청했습니다.",
  exportCsvFailed: "CSV를 만들지 못했습니다.",
  exportPending: "통합 문서 준비 중…",
  exportSucceeded: "통합 문서 다운로드를 요청했습니다.",
  exportFailed: "통합 문서를 만들지 못했습니다.",
  exportInvalid: "지원하지 않는 텍스트 또는 숫자가 있습니다.",
  exportTooLarge:
    "내보내기 크기 한도를 초과했습니다. 행을 검색하거나 열을 숨기세요.",
  pasteHelp: "선택한 셀에서 일반 텍스트를 붙여넣으세요.",
  pastePreview: "붙여넣기 미리보기",
  pasteRow: "행",
  pasteColumn: "열",
  pasteText: "변경할 텍스트",
  pasteApply: "붙여넣기 적용",
  pasteCancel: "붙여넣기 취소",
  pasteRejected: "붙여넣기가 거부되었습니다. 변경되지 않았습니다.",
  pasteApplied: "붙여넣었습니다.",
  pasteStale: "그리드가 변경되었습니다. 다시 붙여넣으세요.",
  copyPending: "선택 범위를 복사하는 중…",
  copySucceeded: "선택 범위를 복사했습니다.",
  copyFailed: "선택 범위를 복사하지 못했습니다.",
  copyUnavailable: "클립보드를 사용할 수 없습니다.",
  gridRangeCount: (rows, columns) => `선택 범위: ${rows}행 × ${columns}열`,
  gridGroupLabel: (column, value) => `${column}: ${value}`,
  gridGroupCount: (_, formatted) => `${formatted}개 행`,
  gridGroupSum: (column, sum) => `${column} 합계: ${sum}`,
  gridGroupMissing: "값 없음",
  gridGroupBlank: "빈 값",
  gridGroupText: (value) => `텍스트 ${value}`,
  gridGroupNumber: (value) => `숫자 ${value}`,
  gridGroupBoolean: (value) => `논리값 ${value}`,
  gridCount: (shown, total) => `전체 ${total}개 중 ${shown}개 행`
};

const languageTag = (locale: string | undefined) => {
  if (locale !== undefined) {
    try {
      const tag = new Intl.Locale(locale);
      if (tag.language === "en" || tag.language === "ko") {
        return tag.toString();
      }
    } catch {
      return "en";
    }
  }
  return "en";
};

export const stageLocale = (
  locale?: string,
  overrides?: Partial<SchemaStageMessages>
) => {
  const lang = languageTag(locale);
  const messages = {
    ...(lang.startsWith("ko") ? korean : english),
    ...overrides
  };
  const numbers =
    lang === "en"
      ? undefined
      : new Intl.NumberFormat(lang, {
          maximumSignificantDigits: 21
        });
  const number = (value: number) => numbers?.format(value) ?? String(value);
  const time = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang, { timeZone: "UTC", ...options });
  const date = lang === "en" ? undefined : time({ dateStyle: "medium" });
  const clock = lang === "en" ? undefined : time({ timeStyle: "medium" });
  const shortClock = lang === "en" ? undefined : time({ timeStyle: "short" });
  return { lang, messages, number, date, clock, shortClock };
};

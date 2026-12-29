const english = {
  idle: "",
  loading: "Loading document…",
  sending: "Sending… Other actions are paused.",
  updated: "Updated",
  received: "Received",
  invalid: "Invalid Stage document.",
  unavailable: "Could not load the document.",
  unconfirmed: "Could not confirm the result.",
  reloadFailed: "Reload failed. The result is still unknown.",
  accessEnded: "Access to this view ended.",
  accessEndedUnconfirmed:
    "Access to this view ended. The result is still unknown.",
  language: "Language",
  examples: "Examples",
  matrix: "Matrix",
  notes: "Notes",
  timeline: "Timeline",
  examplesHint: "Files stay in this tab. See events below.",
  returnToHost: "Return to host",
  reloadDocument: "Reload document",
  reloadOrSignIn:
    "Use Reload document to check again, or reload the page to sign in.",
  sendingPaused: "Sending paused. Use Reload document.",
  checkAgain: "Use Reload document to check again.",
  tryControls: "Open a Stage JSON file to try its controls and inspect events.",
  reloadOrPreview:
    "Reload the document or open a local JSON file to preview it.",
  chooseFile: "Choose JSON file",
  localFile: "Local file",
  host: "Host",
  offline: "Offline preview",
  openFile: "Open file",
  localDocument: "Local document",
  localPrivacy: "Local preview · Files and events stay in this tab.",
  previewDocument: "Preview a document",
  noDocument: "No document available",
  latestEvent: "Latest event",
  noEvents: "No events yet.",
  scrollHorizontally: "Scroll horizontally for more columns."
};

export type ViewerMessages = typeof english;

export const viewerMessages = {
  en: english,
  ko: {
    idle: "",
    loading: "문서를 불러오는 중…",
    sending: "전송 중… 다른 작업은 일시 중지됩니다.",
    updated: "업데이트됨",
    received: "수신됨",
    invalid: "올바른 Stage 문서가 아닙니다.",
    unavailable: "문서를 불러올 수 없습니다.",
    unconfirmed: "결과를 확인할 수 없습니다.",
    reloadFailed: "다시 불러오지 못했습니다. 아직 결과를 확인할 수 없습니다.",
    accessEnded: "이 화면에 대한 접근이 종료되었습니다.",
    accessEndedUnconfirmed:
      "이 화면에 대한 접근이 종료되었으며 결과를 확인할 수 없습니다.",
    language: "언어",
    examples: "예제",
    matrix: "매트릭스",
    notes: "메모",
    timeline: "타임라인",
    examplesHint: "파일은 이 탭에만 남습니다. 아래에서 이벤트를 확인하세요.",
    returnToHost: "호스트로 돌아가기",
    reloadDocument: "문서 다시 불러오기",
    reloadOrSignIn:
      "문서를 다시 불러와 확인하거나 페이지를 새로고침하여 로그인하세요.",
    sendingPaused: "전송이 일시 중지되었습니다. 문서를 다시 불러오세요.",
    checkAgain: "문서를 다시 불러와 확인하세요.",
    tryControls: "Stage JSON 파일을 열어 기능을 사용하고 이벤트를 확인하세요.",
    reloadOrPreview:
      "문서를 다시 불러오거나 로컬 JSON 파일을 열어 미리 보세요.",
    chooseFile: "JSON 파일 선택",
    localFile: "로컬 파일",
    host: "호스트",
    offline: "오프라인 미리 보기",
    openFile: "파일 열기",
    localDocument: "로컬 문서",
    localPrivacy: "로컬 미리 보기 · 파일과 이벤트는 이 탭에만 남습니다.",
    previewDocument: "문서 미리 보기",
    noDocument: "표시할 문서 없음",
    latestEvent: "최근 이벤트",
    noEvents: "아직 이벤트가 없습니다.",
    scrollHorizontally: "열을 더 보려면 가로로 스크롤하세요."
  }
} satisfies Record<string, ViewerMessages>;

export type ViewerLocale = keyof typeof viewerMessages;
export const languageKey = "schema-stage-language";

export const initialLocale = (): ViewerLocale => {
  try {
    const saved = sessionStorage.getItem(languageKey);
    if (saved === "en" || saved === "ko") {
      return saved;
    }
  } catch {
    // File previews can have an opaque origin.
  }
  return document.documentElement.lang.split("-")[0].toLowerCase() === "ko"
    ? "ko"
    : "en";
};

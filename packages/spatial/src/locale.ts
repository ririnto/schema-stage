const en = {
  description:
    "Drag the plot to rotate. Select a point in the plot or use the coordinates table.",
  unavailable:
    "The 3D plot is unavailable. Select points from the coordinates table.",
  coordinates: "Point coordinates",
  point: "Point",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  reset: "Reset view",
  invalidPoints: "Provide 1 to 512 finite points with unique IDs and labels."
};

export type SpatialPlotMessages = typeof en;

const ko: SpatialPlotMessages = {
  description:
    "그래프를 드래그해 회전하세요. 그래프나 좌표 표에서 점을 선택할 수 있습니다.",
  unavailable: "3D 그래프를 사용할 수 없습니다. 좌표 표에서 점을 선택하세요.",
  coordinates: "점 좌표",
  point: "점",
  zoomIn: "확대",
  zoomOut: "축소",
  reset: "보기 초기화",
  invalidPoints:
    "고유한 ID와 이름이 있고 좌표가 유한한 점을 1개 이상 512개 이하로 입력하세요."
};

const catalog = { en, ko };

export const spatialMessages = (
  locale = "en",
  messages?: Partial<SpatialPlotMessages>
) => ({
  ...catalog[locale.toLowerCase().split("-")[0] === "ko" ? "ko" : "en"],
  ...messages
});

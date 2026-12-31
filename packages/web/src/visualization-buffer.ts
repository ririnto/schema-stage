const maximumPixelRatio = 2;
const maximumPixels = 4_194_304;

export const visualizationDrawingBuffer = (
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number
) => {
  const width = Math.max(1, cssWidth);
  const height = Math.max(1, cssHeight);
  const dpr = Math.min(Math.max(devicePixelRatio, 1), maximumPixelRatio);
  const pixelRatio = Math.min(dpr, Math.sqrt(maximumPixels / (width * height)));
  const drawingWidth = Math.max(1, Math.floor(width * pixelRatio));
  const drawingHeight = Math.max(1, Math.floor(height * pixelRatio));
  return {
    height: drawingHeight,
    pixelCount: drawingWidth * drawingHeight,
    pixelRatio,
    width: drawingWidth
  };
};

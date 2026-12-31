import { visualizationDrawingBuffer } from "@schema-stage/web";
import { expect, test } from "vitest";

test("preserves ordinary viewport detail and bounds a large drawing buffer", () => {
  const phone = visualizationDrawingBuffer(390, 844, 3);
  expect(phone).toEqual({
    height: 1688,
    width: 780,
    pixelRatio: 2,
    pixelCount: 1_316_640
  });
  const desktop = visualizationDrawingBuffer(7680, 4320, 2);
  expect(desktop.pixelCount).toBeLessThanOrEqual(4_194_304);
  expect(desktop.width / desktop.height).toBeCloseTo(7680 / 4320, 2);
});

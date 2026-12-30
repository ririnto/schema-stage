import { expect, test } from "vitest";

import { timelineRangeIndices } from "../packages/web/src/timeline-range.js";

const points = [
  { at: "2026-02-12T06:00:00Z" },
  { at: "2026-02-12T09:30:00Z" },
  { at: "2026-02-12T12:00:00Z" }
];

test("resolves exact canonical sample endpoints including a single sample", () => {
  expect(
    timelineRangeIndices(points, { start: points[0].at, end: points[2].at })
  ).toEqual({ start: 0, end: 2 });
  expect(
    timelineRangeIndices(points, { start: points[1].at, end: points[1].at })
  ).toEqual({ start: 1, end: 1 });
});

test("does not approximate, reorder or retain absent endpoints", () => {
  expect(timelineRangeIndices(points, null)).toBeNull();
  expect(
    timelineRangeIndices(points, { start: points[2].at, end: points[0].at })
  ).toBeNull();
  expect(
    timelineRangeIndices(points, {
      start: "2026-02-12T06:00:00.000Z",
      end: points[2].at
    })
  ).toBeNull();
  expect(
    timelineRangeIndices(points.slice(1), {
      start: points[0].at,
      end: points[2].at
    })
  ).toBeNull();
});

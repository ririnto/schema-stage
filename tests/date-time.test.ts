import { execFileSync } from "node:child_process";

import {
  formatExactTime,
  parseCivilDateTime,
  parseExactDateTime
} from "@schema-stage/core";
import { expect, it } from "vitest";

it("preserves exact fractions through calendar normalization and offset conversion", () => {
  const value = parseExactDateTime("2026-01-14T14:00:00.123456789+01:00");
  expect(value?.civil.base).toBe("2026-01-14T14:00:00");
  expect(value?.civil.fraction).toBe("123456789");
  expect(value?.instant).toBe(Date.UTC(2026, 0, 14, 13));
  expect(
    formatExactTime(value?.instant ?? Number.NaN, value?.civil.fraction ?? "")
  ).toBe("2026-01-14T13:00:00.123456789");
  const zero = parseCivilDateTime("2026-01-14T14:00");
  expect(
    formatExactTime(zero?.wall ?? Number.NaN, zero?.fraction ?? "", 0)
  ).toBe("2026-01-14T14:00:00");
  expect(formatExactTime(zero?.wall ?? Number.NaN, zero?.fraction ?? "")).toBe(
    "2026-01-14T14:00:00.000"
  );
});

it.each([
  "2026-02-29T12:30:00.123456789",
  "2026-01-01T24:00:00",
  "2026-01-01T12:30:00+99:00"
])("rejects impossible dates or times: %s", (value) => {
  expect(parseExactDateTime(value)).toBeUndefined();
});

it("enumerates repeated local instants and rejects a clock gap in the real timezone", () => {
  const source = `
    import {parseCivilDateTime, localDateTimeInstants, formatExactTime, localDateTimeWall} from "@schema-stage/core";
    const gap = parseCivilDateTime("2026-03-08T02:30:00.123456789");
    const repeat = parseCivilDateTime("2026-11-01T01:30:00.987654321");
    const instants = localDateTimeInstants(repeat.wall);
    console.log(JSON.stringify({
      gap: localDateTimeInstants(gap.wall),
      instants: instants.map(value=>formatExactTime(value,repeat.fraction)+"Z"),
      wall: instants.map(value=>formatExactTime(localDateTimeWall(value),repeat.fraction))
    }));
  `;
  expect(
    JSON.parse(
      execFileSync(process.execPath, ["--input-type=module", "-e", source], {
        encoding: "utf-8",
        env: { ...process.env, TZ: "America/New_York" }
      })
    )
  ).toEqual({
    gap: [],
    instants: [
      "2026-11-01T05:30:00.987654321Z",
      "2026-11-01T06:30:00.987654321Z"
    ],
    wall: ["2026-11-01T01:30:00.987654321", "2026-11-01T01:30:00.987654321"]
  });
});

const minute = 60_000;
const day = 24 * 60 * minute;

export interface CivilDateTime {
  readonly base: string;
  readonly wall: number;
  readonly fraction: string;
}

export interface ExactDateTime {
  readonly civil: CivilDateTime;
  readonly instant?: number;
}

export const parseCivilDateTime = (
  value: string
): CivilDateTime | undefined => {
  const parts =
    /^(?<minute>\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(?<second>\d{2})(?:\.(?<fraction>\d+))?)?$/u.exec(
      value
    )?.groups;
  if (parts === undefined) {
    return undefined;
  }
  const base = `${parts.minute}:${parts.second ?? "00"}`;
  const wall = Date.parse(`${base}Z`);
  if (
    !Number.isFinite(wall) ||
    new Date(wall).toISOString().slice(0, 19) !== base
  ) {
    return undefined;
  }
  return { base, wall, fraction: parts.fraction ?? "" };
};

export const parseExactDateTime = (
  value: string
): ExactDateTime | undefined => {
  const suffix = /(?:Z|[+-]\d{2}:\d{2})$/u.exec(value)?.[0];
  const civil = parseCivilDateTime(
    suffix === undefined ? value : value.slice(0, -suffix.length)
  );
  if (civil === undefined) {
    return undefined;
  }
  if (suffix === undefined) {
    return { civil };
  }
  const instant = Date.parse(`${civil.base}${suffix}`);
  return Number.isFinite(instant) ? { civil, instant } : undefined;
};

export const localDateTimeWall = (instant: number) =>
  instant - new Date(instant).getTimezoneOffset() * minute;

export const localDateTimeInstants = (wall: number): number[] => {
  const offsets = new Set(
    [wall - day, wall, wall + day].map((time) =>
      new Date(time).getTimezoneOffset()
    )
  );
  const matches = [...offsets]
    .map((offset) => wall + offset * minute)
    .filter((instant) => localDateTimeWall(instant) === wall);
  matches.sort((left, right) => left - right);
  return matches;
};

export const formatExactTime = (
  wholeSecond: number,
  fraction: string,
  minimumFractionDigits = 3
): string => {
  const base = new Date(wholeSecond).toISOString().slice(0, 19);
  const digits = fraction.padEnd(minimumFractionDigits, "0");
  return digits === "" ? base : `${base}.${digits}`;
};

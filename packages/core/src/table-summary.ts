import type { resolveValue } from "./state.js";

export const tableDimension = (
  column: string,
  value: ReturnType<typeof resolveValue>
) => ({
  id: JSON.stringify([column, value ?? null]),
  value
});

export const addSummaryValue = (
  total: number | null,
  value: ReturnType<typeof resolveValue>
) => (typeof value === "number" ? (total ?? 0) + value : total);

export const summaryValue = (total: number | null) =>
  Number.isFinite(total) ? total : null;

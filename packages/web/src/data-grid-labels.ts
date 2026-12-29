import type { resolveValue } from "@schema-stage/core";

import type { TableView } from "./presentation.js";

type Value = ReturnType<typeof resolveValue>;

const valueLabel = (
  value: Value,
  { messages, number }: TableView["locale"]
) => {
  if (typeof value === "number") {
    return number(value);
  }
  if (typeof value === "string") {
    return value.trim() ? value : messages.gridGroupBlank;
  }
  return value === undefined ? messages.gridGroupMissing : String(value);
};

const typedValueLabel = (value: Value, { messages }: TableView["locale"]) => {
  if (typeof value === "string") {
    const literal = JSON.stringify(value).replaceAll(
      /[\s\p{M}\p{Cf}]/gu,
      (char) => `\\u{${char.codePointAt(0)?.toString(16)}}`
    );
    return messages.gridGroupText(literal);
  }
  if (typeof value === "number") {
    return messages.gridGroupNumber(String(value));
  }
  return value === undefined
    ? messages.gridGroupMissing
    : messages.gridGroupBoolean(String(value));
};

export const labelDimension = <Entry extends { value: Value }>(
  entries: readonly Entry[],
  locale: TableView["locale"]
) => {
  const labelled = entries.map((entry) => ({
    entry,
    label: valueLabel(entry.value, locale)
  }));
  const names = new Set(
    labelled.map(({ label }) =>
      label.normalize().replaceAll(/\s+/gu, " ").trim()
    )
  );
  return names.size === entries.length
    ? labelled
    : entries.map((entry) => ({
        entry,
        label: typedValueLabel(entry.value, locale)
      }));
};

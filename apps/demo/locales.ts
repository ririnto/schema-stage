import type {
  StageDocument,
  StageNode,
  StageProperty
} from "@schema-stage/core";

import strings from "./strings.json" with { type: "json" };

export type Locale = keyof typeof strings;
export const catalog = strings;

const translate = (locale: Locale, key: string, fallback: string) => {
  const labels: Record<string, string> = strings[locale].labels;
  return labels[key] ?? fallback;
};

export const display = (locale: Locale, value: string) =>
  translate(locale, `value.${value}`, value);

export const localize = (
  document: StageDocument,
  locale: Locale
): StageDocument => {
  if (locale === "en") {
    return document;
  }
  const { id } = document;
  const property = (name: string, field: StageProperty): StageProperty => {
    const key = `${id}.field.${name}`;
    const title = translate(locale, key, field.title);
    if (field.type === "string" && "oneOf" in field) {
      return {
        ...field,
        title,
        oneOf: field.oneOf.map((option) => ({
          ...option,
          title: translate(locale, `${key}.${option.const}`, option.title)
        }))
      };
    }
    return { ...field, title };
  };
  const annotation = (key: string, value?: string) =>
    value === undefined
      ? {}
      : { annotation: translate(locale, `${key}.annotation`, value) };
  const localizedText = (
    item: Extract<StageNode, { type: "text" }>,
    key: string
  ): StageNode => {
    if (item.id === "title") {
      return {
        ...item,
        value: id === "atlas" ? catalog[locale].atlas : catalog[locale].records
      };
    }
    return {
      ...item,
      value:
        typeof item.value === "string"
          ? translate(locale, key, item.value)
          : item.value
    };
  };
  const node = (item: StageNode): StageNode => {
    const key = `${id}.${item.id}`;
    switch (item.type) {
      case "group": {
        return { ...item, children: item.children.map(node) };
      }
      case "text": {
        return localizedText(item, key);
      }
      case "theme": {
        return {
          ...item,
          label: translate(locale, "appearance.label", item.label),
          oneOf: item.oneOf.map((option) => ({
            ...option,
            title: translate(locale, `appearance.${option.const}`, option.title)
          }))
        };
      }
      case "progress":
      case "metric": {
        return {
          ...item,
          label: translate(locale, key, item.label),
          ...annotation(key, item.annotation)
        };
      }
      case "grid":
      case "chart": {
        return { ...item, title: translate(locale, key, item.title) };
      }
      case "scatter": {
        return {
          ...item,
          title: translate(locale, key, item.title),
          xAxis: {
            ...item.xAxis,
            label: translate(locale, `${key}.x`, item.xAxis.label)
          },
          yAxis: {
            ...item.yAxis,
            label: translate(locale, `${key}.y`, item.yAxis.label)
          },
          points: item.points.map((point) => ({
            ...point,
            label: translate(locale, `${key}.${point.id}`, point.label)
          }))
        };
      }
      case "heatmap": {
        return {
          ...item,
          title: translate(locale, key, item.title),
          columns: item.columns.map((column) => ({
            ...column,
            label: translate(locale, `${key}.${column.id}`, column.label)
          })),
          rows: item.rows.map((row) => ({
            ...row,
            label: translate(locale, `${key}.${row.id}`, row.label)
          }))
        };
      }
      case "button": {
        return { ...item, label: translate(locale, key, item.label) };
      }
      case "form": {
        return {
          ...item,
          title: translate(locale, key, item.title),
          submit: translate(locale, `${key}.submit`, item.submit)
        };
      }
      case "table": {
        return {
          ...item,
          title: translate(locale, key, item.title),
          empty: translate(locale, `${key}.empty`, item.empty ?? ""),
          actionsLabel: translate(
            locale,
            `${key}.actions`,
            item.actionsLabel ?? ""
          ),
          columns: item.columns.map((column) => ({
            ...column,
            label: translate(locale, `${key}.${column.id}`, column.label)
          })),
          rows: item.rows.map((row) => ({
            ...row,
            cells: row.cells.map((cell) => ({
              ...cell,
              value:
                typeof cell.value === "string"
                  ? display(locale, cell.value)
                  : cell.value
            })),
            actions: row.actions?.map((action) => ({
              ...action,
              label: translate(locale, `${key}.${action.event}`, action.label)
            }))
          }))
        };
      }
      case "link":
      case "slot":
      case "status":
      case "timeline": {
        return item;
      }
      default: {
        const unsupported: never = item;
        throw new TypeError(String(unsupported));
      }
    }
  };
  return {
    ...document,
    schema: {
      ...document.schema,
      properties: Object.fromEntries(
        Object.entries(document.schema.properties).map(([name, field]) => [
          name,
          property(name, field)
        ])
      )
    },
    layout: document.layout.map(node)
  };
};

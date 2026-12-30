import { stageDocument } from "./contract.js";
import type {
  StageCondition,
  StageDisplayValue,
  StageDocument,
  StageNode,
  StageProperty
} from "./contract.js";
import {
  choiceOptions,
  compileTextPattern,
  parseFieldValue,
  propertyName
} from "./state.js";
import { tableRowChildren } from "./table-tree.js";
import { textLengthRanges } from "./text-length.js";

const requireValid = (condition: boolean, message: string): void => {
  if (!condition) {
    throw new TypeError(message);
  }
};

const checkJson = (input: unknown, depth = 0): void => {
  requireValid(depth <= 64, "Document exceeds the maximum nesting depth.");
  if (input !== null && typeof input === "object") {
    const prototype: unknown = Object.getPrototypeOf(input);
    requireValid(
      Array.isArray(input) ||
        prototype === Object.prototype ||
        prototype === null,
      "Expected plain JSON data."
    );
    for (const [key, value] of Object.entries(input)) {
      requireValid(
        !Object.hasOwn(Object.prototype, key) && key !== "prototype",
        "Unsafe object key."
      );
      checkJson(value, depth + 1);
    }
  } else {
    requireValid(
      input === null ||
        typeof input === "string" ||
        typeof input === "boolean" ||
        Number.isFinite(input),
      "Expected a JSON scalar."
    );
  }
};

const unique = (items: (string | number)[], context: string) => {
  requireValid(new Set(items).size === items.length, `Duplicate ${context}.`);
};

const checkProperty = (name: string, property: StageProperty) => {
  if ("pattern" in property && property.pattern !== undefined) {
    requireValid(
      compileTextPattern(property.pattern) !== undefined,
      `Invalid regular expression in pattern for ${name}.`
    );
  }
  if (property.default !== undefined) {
    requireValid(
      parseFieldValue(property, property.default) !== undefined,
      `Invalid default for ${name}.`
    );
  }
  const options = choiceOptions(property);
  if (options) {
    unique(
      options.map((option) => option.const),
      `choice for ${name}`
    );
    requireValid(
      property.type !== "array" || (property.minItems ?? 0) <= options.length,
      `Invalid minimum selection count for ${name}.`
    );
  } else if (property.type === "string" && !("format" in property)) {
    requireValid(
      textLengthRanges(property).length > 0,
      `Invalid length range for ${name}.`
    );
  } else if (
    !("oneOf" in property) &&
    (property.type === "integer" || property.type === "number")
  ) {
    const { minimum, maximum } = property;
    requireValid(
      minimum === undefined || maximum === undefined || minimum <= maximum,
      `Invalid range for ${name}.`
    );
  }
};

const checkRowHierarchy = ({
  dataGrid,
  columns,
  rows
}: Extract<StageNode, { type: "table" }>) => {
  if (typeof dataGrid === "object" && "tree" in dataGrid) {
    const { column } = dataGrid.tree;
    requireValid(
      columns.some(({ id }) => id === column),
      `Unknown hierarchy column ${column}.`
    );
    tableRowChildren(rows);
  } else {
    requireValid(
      rows.every(({ parent }) => parent === undefined),
      "Row parents require a data grid tree."
    );
  }
};

const checkScatter = ({
  xAxis,
  yAxis,
  points
}: Extract<StageNode, { type: "scatter" }>) => {
  for (const axis of [xAxis, yAxis]) {
    requireValid(
      axis.maximum > axis.minimum &&
        Number.isFinite(axis.maximum - axis.minimum),
      "Invalid scatter domain."
    );
  }
  unique(
    points.map(({ id }) => id),
    "scatter point id"
  );
  requireValid(
    points.filter(({ selected }) => selected === true).length <= 1,
    "Only one scatter point can be selected."
  );
  for (const { id, x, y } of points) {
    requireValid(
      x >= xAxis.minimum &&
        x <= xAxis.maximum &&
        y >= yAxis.minimum &&
        y <= yAxis.maximum,
      `Scatter point ${id} is outside its domain.`
    );
  }
};

const checkHeatmap = ({
  range,
  columns,
  rows
}: Extract<StageNode, { type: "heatmap" }>) => {
  requireValid(
    range.maximum > range.minimum &&
      Number.isFinite(range.maximum - range.minimum),
    "Invalid heatmap range."
  );
  const columnIds = new Set(columns.map(({ id }) => id));
  requireValid(
    columnIds.size === columns.length,
    "Duplicate heatmap column id."
  );
  unique(
    rows.map(({ id }) => id),
    "heatmap row id"
  );
  unique(
    rows.flatMap(({ cells }) => cells.map(({ id }) => id)),
    "heatmap cell id"
  );
  let selected = 0;
  for (const { id, cells } of rows) {
    requireValid(
      cells.length === columns.length,
      `Incomplete heatmap row ${id}.`
    );
    unique(
      cells.map(({ column }) => column),
      "heatmap cell column"
    );
    for (const cell of cells) {
      requireValid(
        columnIds.has(cell.column),
        `Unknown heatmap column ${cell.column}.`
      );
      if ("value" in cell) {
        requireValid(
          cell.value >= range.minimum && cell.value <= range.maximum,
          `Heatmap cell ${cell.id} is outside the declared range.`
        );
      }
      if (cell.selected === true) {
        selected += 1;
      }
    }
  }
  requireValid(selected <= 1, "Only one heatmap cell can be selected.");
};

const checkTimeline = ({
  compact,
  points,
  series
}: Extract<StageNode, { type: "timeline" }>) => {
  const ids = new Set<string>();
  let previous = "";
  for (const { id, at } of points) {
    requireValid(!ids.has(id), `Duplicate point id ${id}.`);
    requireValid(at > previous, "Timeline times must strictly increase.");
    ids.add(id);
    previous = at;
  }
  const seriesIds = series.map(({ id }) => id);
  unique(seriesIds, "series id");
  if (compact) {
    unique(compact.sparklines, "sparkline series id");
    for (const id of compact.sparklines) {
      requireValid(seriesIds.includes(id), `Unknown sparkline series ${id}.`);
    }
  }
  for (const { id, samples } of series) {
    const byPoint = new Map(samples.map((sample) => [sample.point, sample]));
    requireValid(
      byPoint.size === samples.length,
      `Duplicate sample for ${id}.`
    );
    for (const point of byPoint.keys()) {
      requireValid(ids.has(point), `Unknown timeline point ${point}.`);
    }
    let measured = false;
    for (const point of ids) {
      const sample = byPoint.get(point);
      if (sample && sample.value !== null && sample.breakBefore) {
        requireValid(
          measured,
          `Missing preceding measurement for ${id} at ${point}.`
        );
      }
      measured = typeof sample?.value === "number";
    }
  }
};

const checkLayout = (document: StageDocument) => {
  const { properties } = document.schema;
  const events = new Set(document.events);
  const ids = new Set<string>();
  const controls = new Map<string, boolean>();
  const dependencies = new Set<string>();
  let hasTheme = false;
  let hasOpenDialog = false;
  let hasOpenPopover = false;

  const binding = (ref: string) => {
    const name = propertyName(ref);
    requireValid(Object.hasOwn(properties, name), `Unknown binding ${ref}.`);
    return name;
  };

  const checkDisplay = (value: StageDisplayValue) => {
    if (typeof value === "object") {
      const name = binding(value.ref);
      requireValid(
        properties[name].type !== "array",
        `Display needs a scalar property for ${name}.`
      );
      requireValid(
        document.data[name] !== undefined ||
          properties[name].default !== undefined,
        `Missing display value for ${name}.`
      );
    }
  };

  const checkCondition = (condition?: StageCondition) => {
    if (condition) {
      const name = binding(condition.ref);
      requireValid(
        parseFieldValue(properties[name], condition.const) !== undefined,
        `Invalid condition for ${name}.`
      );
      dependencies.add(name);
    }
  };

  const checkEvent = (event: string) => {
    requireValid(events.has(event), `Undeclared event ${event}.`);
  };

  const checkForm = (
    node: Extract<StageNode, { type: "form" }>,
    conditional: boolean
  ) => {
    for (const field of node.fields) {
      const name = binding(field.ref);
      const property = properties[name];
      requireValid(
        !field.timeZone || "format" in property,
        `Time zone requires a date-time field ${name}.`
      );
      requireValid(
        field.multiline === undefined ||
          (property.type === "string" &&
            !("format" in property) &&
            !("oneOf" in property)),
        `Multiline requires a plain string field ${name}.`
      );
      requireValid(!controls.has(name), `Duplicate form field ${name}.`);
      controls.set(name, !conditional && !node.when && !field.when);
      checkCondition(field.when);
    }
  };

  const checkTable = (node: Extract<StageNode, { type: "table" }>) => {
    unique(
      node.columns.map((column) => column.id),
      "column id"
    );
    if (typeof node.dataGrid === "object") {
      const columns = new Set(node.columns.map(({ id }) => id));
      const display =
        "columns" in node.dataGrid ? (node.dataGrid.columns ?? []) : [];
      unique(
        display.map(({ id }) => id),
        "data grid column id"
      );
      for (const { id } of display) {
        requireValid(columns.has(id), `Unknown data grid column ${id}.`);
      }
      if ("pivot" in node.dataGrid) {
        const { row, column, summary } = node.dataGrid.pivot;
        requireValid(columns.has(row), `Unknown pivot row column ${row}.`);
        requireValid(columns.has(column), `Unknown pivot column ${column}.`);
        requireValid(
          row !== column,
          "Pivot dimensions must use different columns."
        );
        if (summary.type === "sum") {
          requireValid(
            columns.has(summary.column),
            `Unknown sum column ${summary.column}.`
          );
        }
      }
      const groupBy =
        "groupBy" in node.dataGrid ? node.dataGrid.groupBy : undefined;
      if (groupBy) {
        requireValid(
          columns.has(groupBy.column),
          `Unknown grouping column ${groupBy.column}.`
        );
        unique(
          groupBy.summaries.map((summary) =>
            summary.type === "count" ? "count" : `sum:${summary.column}`
          ),
          "group summary"
        );
        for (const summary of groupBy.summaries) {
          if (summary.type === "sum") {
            requireValid(
              columns.has(summary.column),
              `Unknown sum column ${summary.column}.`
            );
          }
        }
      }
    }
    unique(
      node.rows.map((row) => row.id),
      "row id"
    );
    checkRowHierarchy(node);
    for (const row of node.rows) {
      requireValid(
        row.cells.length === node.columns.length,
        `Wrong number of cells for ${row.id}.`
      );
      const rowEvents = row.actions?.map(({ event }) => event) ?? [];
      requireValid(
        rowEvents.length === 0 || node.actionsLabel !== undefined,
        "Row actions need a column label."
      );
      for (const cell of row.cells) {
        if ("event" in cell) {
          rowEvents.push(cell.event);
        } else {
          checkDisplay(cell.value);
        }
      }
      unique(rowEvents, "row event");
      for (const event of rowEvents) {
        checkEvent(event);
      }
    }
  };

  const checkGroup = (
    node: Extract<StageNode, { type: "group" }>,
    withinDialog: boolean
  ) => {
    const { dialog, popover } = node;
    if (popover) {
      requireValid(!withinDialog, "Nested popover groups are not supported.");
      requireValid(node.title !== undefined, "A popover group needs a title.");
      requireValid(
        !dialog && !node.disclosure,
        "A popover cannot also be a dialog or disclosure."
      );
      checkEvent(popover.trigger.event);
      checkEvent(popover.close.event);
      if (popover.open) {
        requireValid(
          !hasOpenDialog && !hasOpenPopover,
          "Only one overlay group can be open."
        );
        hasOpenPopover = true;
      }
      return true;
    }
    if (!dialog) {
      return withinDialog;
    }
    requireValid(!withinDialog, "Nested modal groups are not supported.");
    requireValid(node.title !== undefined, "A modal group needs a title.");
    requireValid(
      node.disclosure === undefined,
      "A modal group cannot also be a disclosure."
    );
    checkEvent(dialog.close.event);
    if (dialog.open) {
      requireValid(!hasOpenDialog, "Only one modal group can be open.");
      requireValid(!hasOpenPopover, "Only one overlay group can be open.");
      hasOpenDialog = true;
    }
    return true;
  };

  const registerNode = (node: StageNode) => {
    requireValid(!ids.has(node.id), `Duplicate node id ${node.id}.`);
    ids.add(node.id);
    if ("event" in node && node.event !== undefined) {
      checkEvent(node.event);
    }
    checkCondition(node.when);
  };

  const visit = (
    node: StageNode,
    conditional: boolean,
    withinDialog: boolean
  ) => {
    registerNode(node);
    switch (node.type) {
      case "group": {
        const modal = checkGroup(node, withinDialog);
        for (const child of node.children) {
          visit(child, conditional || Boolean(node.when), modal);
        }
        break;
      }
      case "form": {
        checkForm(node, conditional);
        break;
      }
      case "metric":
      case "text": {
        checkDisplay(node.value);
        break;
      }
      case "grid": {
        requireValid(
          !node.headers || node.headers.length === node.columns,
          "Wrong number of grid headers."
        );
        unique(
          node.cells.map((cell) => cell.id),
          "cell id"
        );
        break;
      }
      case "chart": {
        unique(
          node.points.map((point) => point.id),
          "point id"
        );
        break;
      }
      case "scatter": {
        checkScatter(node);
        break;
      }
      case "heatmap": {
        checkHeatmap(node);
        break;
      }
      case "timeline": {
        checkTimeline(node);
        break;
      }
      case "table": {
        checkTable(node);
        break;
      }
      case "theme": {
        requireValid(!hasTheme, "Only one theme control is allowed.");
        hasTheme = true;
        unique(
          node.oneOf.map((option) => option.const),
          "theme mode"
        );
        break;
      }
      case "button":
      case "link":
      case "slot":
      case "progress":
      case "status": {
        break;
      }
      default: {
        throw new TypeError("Unknown stage node.");
      }
    }
  };
  for (const node of document.layout) {
    visit(node, false, false);
  }
  for (const name of dependencies) {
    requireValid(
      controls.get(name) ??
        (document.data[name] !== undefined ||
          properties[name].default !== undefined),
      `Condition needs an unconditional source for ${name}.`
    );
  }
};

export const parseStageDocument = (input: unknown): StageDocument => {
  checkJson(input);
  const result = stageDocument.safeParse(input);
  if (!result.success) {
    const [issue] = result.error.issues;
    throw new TypeError(
      `Invalid stage document at ${issue.path.join(".") || "root"} (${issue.code}).`
    );
  }
  const document = result.data;
  const { properties, required = [] } = document.schema;
  unique(document.events, "event id");
  unique(required, "required field");
  for (const name of required) {
    requireValid(
      Object.hasOwn(properties, name),
      `Unknown required field ${name}.`
    );
  }
  for (const [name, property] of Object.entries(properties)) {
    checkProperty(name, property);
  }
  for (const [name, value] of Object.entries(document.data)) {
    requireValid(
      Object.hasOwn(properties, name) &&
        parseFieldValue(properties[name], value) !== undefined,
      `Invalid data for ${name}.`
    );
  }
  checkLayout(document);
  return document;
};

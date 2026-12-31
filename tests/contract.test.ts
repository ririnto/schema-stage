import { parseStageDocument } from "@schema-stage/core";
import meta from "@schema-stage/core/meta-schema.json" with { type: "json" };
import schema from "@schema-stage/core/schema.json" with { type: "json" };
import { renderStageMarkup } from "@schema-stage/web/server";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";

import calendarFilters from "../examples/choices.json" with { type: "json" };
import controls from "../examples/controls.json" with { type: "json" };
import filtered from "../examples/filtered.json" with { type: "json" };
import firstReading from "../examples/first-reading.json" with { type: "json" };
import matrix from "../examples/matrix.json" with { type: "json" };
import notes from "../examples/notes.json" with { type: "json" };
import schedule from "../examples/schedule.json" with { type: "json" };
import steps from "../examples/steps.json" with { type: "json" };
import timeline from "../examples/timeline.json" with { type: "json" };

const ajv = new Ajv2020({ strict: true });
const validate = ajv.compile(schema);
const validateMeta = ajv.compile(meta);
const button = { id: "send", type: "button", label: "Send", event: "send" };
const base = {
  version: 1,
  id: "sample",
  events: ["send"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {}
  },
  data: {},
  layout: [button]
};
const text = { id: "copy", type: "text", value: "Test" };
const link = {
  id: "help",
  type: "link",
  label: "Help",
  destination: "guide.start"
};
const statusNode = { id: "state", type: "status", label: "Ready" };
const grid = {
  type: "grid",
  id: "board",
  title: "Grid",
  columns: 2,
  event: "send",
  cells: [{ id: "a", label: "A" }]
};
const table = {
  type: "table",
  id: "table",
  title: "Rows",
  columns: [{ id: "a", label: "A" }],
  rows: [{ id: "row", cells: [{ value: 42 }] }]
};
const rowAction = (pressed: unknown) => ({
  ...table,
  actionsLabel: "Actions",
  rows: [
    {
      ...table.rows[0],
      actions: [{ label: "Open", event: "send", pressed }]
    }
  ]
});

describe("the shipped draft 2020-12 contract", () => {
  it.each([
    matrix,
    filtered,
    controls,
    schedule,
    notes,
    steps,
    timeline,
    firstReading,
    calendarFilters,
    base
  ])("accepts $id with both validators", (document) => {
    expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
    expect(
      validateMeta(document.schema),
      JSON.stringify(validateMeta.errors)
    ).toBe(true);
    expect(ajv.validateSchema(document.schema)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it("checks a group's optional disclosure through both validators", () => {
    const group = { type: "group", id: "options", children: [button] };
    for (const disclosure of [
      { label: "Options" },
      { label: "Options", initiallyOpen: true }
    ]) {
      const document = { ...base, layout: [{ ...group, disclosure }] };
      expect(validate(document)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
    }
    for (const disclosure of [
      { label: " " },
      { label: "Options", initiallyOpen: "true" },
      { label: "Options", event: "send" }
    ]) {
      const document = { ...base, layout: [{ ...group, disclosure }] };
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  });

  it("accepts declarative slots but not executable input", () => {
    const slot = { type: "slot", id: "score", fallback: "Score unavailable" };
    const document = { ...base, layout: [slot] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    for (const invalid of [
      { ...slot, src: "player.js" },
      { ...slot, props: { autoPlay: true } },
      { ...slot, fallback: " " }
    ]) {
      const invalidDocument = { ...base, layout: [invalid] };
      expect(validate(invalidDocument)).toBe(false);
      expect(() => parseStageDocument(invalidDocument)).toThrow(TypeError);
    }
  });

  it("accepts links and optional polite status updates without events", () => {
    const document = {
      ...base,
      events: [],
      layout: [
        link,
        statusNode,
        { ...statusNode, id: "update", live: { mode: "polite" } },
        {
          ...statusNode,
          id: "named",
          live: { mode: "assertive", name: "Progress" }
        }
      ]
    };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it("accepts nonblank context on grid cells", () => {
    const cells = [{ id: "a", label: "Open", labelContext: "午前" }];
    const document = { ...base, layout: [{ ...grid, cells }] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });
  it.each(["", " \t\n", null, false, 1, { text: "Morning" }])(
    "rejects invalid grid label context %j",
    (labelContext) => {
      const cells = [{ id: "a", label: "Open", labelContext }];
      const document = { ...base, layout: [{ ...grid, cells }] };
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );
  it.each(["page", "step", "location", "date", "time", "true"])(
    "allows one current cell per grid for %s",
    (current) => {
      const cells = [{ id: "a", label: "A", current, selected: true }];
      const document = {
        ...base,
        layout: [
          { ...grid, cells },
          { ...grid, id: "other", cells }
        ]
      };
      expect(validate(document)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
    }
  );
  it.each(["", "false", "today", "DATE", true, false, null, 1])(
    "rejects an invalid current token %j",
    (current) => {
      const document = {
        ...base,
        layout: [{ ...grid, cells: [{ id: "a", label: "A", current }] }]
      };
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );
  it.each([
    { version: 2 },
    { layout: [{ ...text, value: { ref: "#/properties/constructor" } }] },
    { url: "unavailable" },
    { events: ["next/path"] },
    { layout: [{ ...button, html: "<em>text</em>" }] },
    { layout: [{ ...button, script: "noop" }] },
    { layout: [{ ...button, credentials: "none" }] },
    { layout: [{ ...button, fetch: {} }] },
    { layout: [{ ...button, when: { expression: "value" } }] },
    { layout: [{ ...text, value: { ref: "#/properties/options/0" } }] },
    { layout: [{ ...text, value: { ref: "https://example.invalid/data" } }] },
    { layout: [{ ...button, type: "custom" }] },
    { layout: [{ type: "link", id: "help", label: "Help" }] },
    { layout: [{ ...link, label: " " }] },
    { layout: [{ ...link, destination: "https://example.invalid" }] },
    { layout: [{ ...link, destination: "/path" }] },
    { layout: [{ ...link, destination: "constructor" }] },
    { layout: [{ ...link, href: "/path" }] },
    { layout: [{ ...link, target: "_blank" }] },
    { layout: [{ ...link, rel: "opener" }] },
    { layout: [{ ...link, event: "send" }] },
    { layout: [{ ...statusNode, live: "polite" }] },
    { layout: [{ ...statusNode, live: { mode: "loud" } }] },
    { layout: [{ ...statusNode, live: { name: "Progress" } }] },
    { layout: [{ ...statusNode, live: { mode: "polite", name: " " } }] },
    { layout: [{ ...statusNode, live: { mode: "polite", extra: true } }] },
    { layout: [{ ...statusNode, live: true }] },
    { layout: [{ ...grid, columns: 0 }] },
    {
      layout: [
        {
          ...grid,
          cells: [
            { id: "a", label: "A", current: "date" },
            { id: "b", label: "B", current: "step", disabled: true }
          ]
        }
      ]
    },
    {
      layout: [
        {
          type: "chart",
          id: "chart",
          title: "Chart",
          points: [{ id: "a", label: "A", value: 1, current: "step" }]
        }
      ]
    },
    {
      layout: [
        {
          type: "chart",
          id: "chart",
          title: "Chart",
          points: [{ id: "a", label: "A", value: 1, labelContext: "Morning" }]
        }
      ]
    },
    { schema: { ...base.schema, additionalProperties: true } },
    {
      schema: {
        ...base.schema,
        properties: { choice: { $ref: "other.json" } }
      }
    },
    {
      schema: {
        ...base.schema,
        properties: {
          value: { type: "string", title: "Value", contentEncoding: "base64" }
        }
      }
    }
  ])("rejects unsupported structure %j", (change) => {
    const document = { ...base, ...change };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

describe("multiple choices", () => {
  const { kinds } = calendarFilters.schema.properties;

  it.each([{ value: ["earnings", "earnings"] }, { value: ["earnings", 2] }])(
    "rejects malformed data $value",
    ({ value }) => {
      const input = { ...calendarFilters, data: { kinds: value } };
      expect(validate(input)).toBe(false);
      expect(() => parseStageDocument(input)).toThrow(TypeError);
    }
  );

  it("checks initial and default values against the declared choices", () => {
    for (const value of ["earnings", ["other"]]) {
      const input = { ...calendarFilters, data: { kinds: value } };
      expect(validate(input)).toBe(true);
      expect(() => parseStageDocument(input)).toThrow(TypeError);
    }
    expect(() =>
      parseStageDocument({
        ...calendarFilters,
        schema: {
          ...calendarFilters.schema,
          properties: { kinds: { ...kinds, default: [] } }
        }
      })
    ).toThrow(TypeError);
    expect(() =>
      parseStageDocument({
        ...calendarFilters,
        schema: {
          ...calendarFilters.schema,
          properties: {
            kinds: {
              ...kinds,
              items: {
                oneOf: [
                  kinds.items.oneOf[0],
                  { const: "earnings", title: "Other" }
                ]
              }
            }
          }
        }
      })
    ).toThrow(TypeError);
  });

  it("keeps arrays out of display and condition bindings", () => {
    const ref = "#/properties/kinds";
    for (const node of [
      { ...text, value: { ref } },
      { ...text, when: { ref, const: "earnings" } }
    ]) {
      expect(() =>
        parseStageDocument({ ...calendarFilters, layout: [node] })
      ).toThrow(TypeError);
    }
    const layout = [{ ...text, value: ["earnings"] }];
    const input = { ...calendarFilters, layout };
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });
});

describe("host-controlled action pressed state", () => {
  it.each([true, false])(
    "accepts pressed %s on buttons and row actions with both validators",
    (pressed) => {
      const document = {
        ...base,
        layout: [{ ...button, pressed }, rowAction(pressed)]
      };
      expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
    }
  );

  it.each(["true", 1, null, {}])(
    "rejects non-boolean pressed %j at both action positions",
    (pressed) => {
      for (const node of [{ ...button, pressed }, rowAction(pressed)]) {
        const document = { ...base, layout: [node] };
        expect(validate(document)).toBe(false);
        expect(() => parseStageDocument(document)).toThrow(TypeError);
      }
    }
  );
});

const withGridColumns = (columns: { id: string; minWidth?: number }[]) => ({
  ...base,
  layout: [{ ...table, dataGrid: { columns } }]
});

describe("data grid column layout", () => {
  it("accepts an order referencing declared column IDs and bounded widths", () => {
    const document = withGridColumns([{ id: "a", minWidth: 240 }]);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it("uses the same cell order in the server-rendered table", () => {
    const document = {
      ...base,
      layout: [
        {
          ...table,
          columns: [...table.columns, { id: "b", label: "B" }],
          rows: [{ id: "row", cells: [{ value: 42 }, { value: 73 }] }],
          dataGrid: { columns: [{ id: "b" }] }
        }
      ]
    };
    const markup = renderStageMarkup({ document }, "grid-layout");
    expect(markup).toMatch(
      /<th scope="col">B<\/th>\s*<th scope="col">A<\/th>/u
    );
    expect(markup).toMatch(
      /data-label="B"[^>]*>\s*<span>73<\/span>[\s\S]*data-label="A"[^>]*>\s*<span>42<\/span>/u
    );
  });

  it.each([95, 961, 96.5])(
    "rejects invalid minimum column width %s",
    (minWidth) => {
      const document = withGridColumns([{ id: "a", minWidth }]);
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );

  it("rejects unknown or repeated column IDs", () => {
    expect(() =>
      parseStageDocument(withGridColumns([{ id: "missing" }]))
    ).toThrow("Unknown data grid column missing.");
    expect(() =>
      parseStageDocument(withGridColumns([{ id: "a" }, { id: "a" }]))
    ).toThrow(/Duplicate data grid column id/u);
  });
});

describe("data grid cell range", () => {
  it.each([
    { cellRange: true },
    { cellRange: true, columns: [{ id: "a" }] },
    {
      cellRange: true,
      groupBy: { column: "a", summaries: [{ type: "count" }] }
    }
  ])("accepts %j and keeps a plain server table", (dataGrid) => {
    const document = { ...base, layout: [{ ...table, dataGrid }] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    const markup = renderStageMarkup({ document }, "range");
    expect(markup).toContain("<table");
    expect(markup).not.toContain('role="grid"');
  });

  it.each([
    { cellRange: false },
    {
      cellRange: true,
      pivot: { row: "a", column: "b", summary: { type: "count" } }
    }
  ])("rejects %j", (dataGrid) => {
    const document = { ...base, layout: [{ ...table, dataGrid }] };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

const treeGrid = { tree: { column: "a" } };

const hierarchy = (
  parents: (string | undefined)[],
  dataGrid: unknown = treeGrid
) => ({
  ...base,
  layout: [
    {
      ...table,
      dataGrid,
      rows: parents.map((parent, index) => ({
        id: `r${index}`,
        ...(parent === undefined ? {} : { parent }),
        cells: [{ value: `Row ${index}` }]
      }))
    }
  ]
});

describe("data grid tree", () => {
  it("uses existing row IDs as hierarchy identities and renders all rows in preorder on the server", () => {
    const input = hierarchy(["r2", "r0", undefined]);
    expect(validate(input)).toBe(true);
    const document = parseStageDocument(input);
    const markup = renderStageMarkup({ document }, "hierarchy");
    expect(markup).toMatch(/Row 2[\s\S]*Row 0[\s\S]*Row 1/u);
  });

  it.each([
    [["r9", undefined], /Unknown parent r9/u],
    [["r0"], /cycle/u],
    [["r1", "r0"], /cycle/u],
    [[undefined, "r2", "r1", "r1"], /cycle/u]
  ] as const)("rejects invalid references %j", (parents, message) => {
    expect(() => parseStageDocument(hierarchy([...parents]))).toThrow(message);
  });

  it("validates a deep hierarchy iteratively", () => {
    const input = hierarchy(
      Array.from({ length: 1000 }, (_, index) =>
        index === 999 ? undefined : `r${index + 1}`
      )
    );
    expect(parseStageDocument(input)).toEqual(input);
  });

  it("requires a declared tree column and makes grouping and pivot separate projections", () => {
    expect(() =>
      parseStageDocument(
        hierarchy([undefined], { tree: { column: "missing" } })
      )
    ).toThrow("Unknown hierarchy column missing.");
    expect(() =>
      parseStageDocument(hierarchy([undefined, "r0"], true))
    ).toThrow("Row parents require a data grid tree.");
    expect(
      validate(
        hierarchy([undefined], {
          tree: { column: "a" },
          groupBy: { column: "a", summaries: [{ type: "count" }] }
        })
      )
    ).toBe(false);
    expect(
      validate(
        hierarchy([undefined], {
          tree: { column: "a" },
          pivot: { row: "a", column: "b", summary: { type: "count" } }
        })
      )
    ).toBe(false);
  });
});

describe("table cell actions", () => {
  it("accepts multiple cell actions without an action column or changing input", () => {
    const cells = Object.freeze([
      Object.freeze({ value: "Submission 1", event: "send" }),
      Object.freeze({ value: 0, event: "inspect", disabled: true })
    ]);
    const document = {
      ...base,
      events: ["send", "inspect"],
      layout: [
        {
          ...table,
          columns: [...table.columns, { id: "b", label: "B" }],
          rows: Object.freeze([Object.freeze({ id: "row", cells })])
        }
      ]
    };
    expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it.each([
    { value: "  ", event: "send" },
    { value: { ref: "#/properties/identifier" }, event: "send" },
    { value: "Open", disabled: true }
  ])("rejects invalid cell action %j with both validators", (cell) => {
    const document = {
      ...base,
      schema: {
        ...base.schema,
        properties: { identifier: { type: "string", title: "Identifier" } }
      },
      data: { identifier: "" },
      layout: [{ ...table, rows: [{ id: "row", cells: [cell] }] }]
    };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });

  it("requires declared events and a distinct event for each action in a row", () => {
    const row = { id: "row", cells: [{ value: "Open", event: "open" }] };
    const layout = [{ ...table, rows: [row] }];
    expect(() => parseStageDocument({ ...base, layout })).toThrow(TypeError);
    const duplicate = { ...row, actions: [{ label: "Open", event: "open" }] };
    expect(() =>
      parseStageDocument({
        ...base,
        events: ["open"],
        layout: [{ ...table, actionsLabel: "Actions", rows: [duplicate] }]
      })
    ).toThrow(TypeError);
  });
});

describe("table link cells", () => {
  const cell = { value: "Open submission", destination: "submission-1" };

  it("accepts a destination ID and link text without a Stage event", () => {
    const document = {
      ...base,
      events: [],
      layout: [{ ...table, rows: [{ id: "row", cells: [cell] }] }]
    };
    expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it.each([
    { ...cell, destination: "/files/one/" },
    { ...cell, href: "/files/one/" },
    { ...cell, value: " " },
    { ...cell, event: "send" },
    { ...cell, dateTime: "2026-11-17" }
  ])("rejects an invalid link cell %j with both validators", (invalid) => {
    const document = {
      ...base,
      layout: [{ ...table, rows: [{ id: "row", cells: [invalid] }] }]
    };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

describe("table time cells", () => {
  it.each(["2026-11-17T19:34:08.120400+09:00", " 11/17/2026 "])(
    "keeps the host-supplied dateTime %j and its display text",
    (dateTime) => {
      const cells = [
        {
          value: "2026. 11. 17. 오후 7:34",
          dateTime,
          lang: "ko",
          tone: "accent"
        }
      ];
      const document = {
        ...base,
        layout: [{ ...table, rows: [{ id: "row", cells }] }]
      };
      expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
    }
  );

  it.each([
    { value: "Nov 17", dateTime: " \t" },
    { value: "Nov 17", dateTime: 42 },
    { value: "Nov 17", dateTime: "2026-11-17", lang: " " },
    { value: "Nov 17", dateTime: "2026-11-17", lang: 42 },
    { value: " ", dateTime: "2026-11-17" },
    { value: "Nov 17", dateTime: "2026-11-17", event: "send" }
  ])("rejects an invalid time cell %j with both validators", (cell) => {
    const document = {
      ...base,
      layout: [{ ...table, rows: [{ id: "row", cells: [cell] }] }]
    };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

describe("the standalone field meta-schema", () => {
  it("describes a schema, not a document or a data instance", () => {
    expect(validateMeta(controls)).toBe(false);
    expect(validateMeta(controls.data)).toBe(false);
    expect(validate(controls.schema)).toBe(false);
    expect(validateMeta(meta.examples[0])).toBe(true);
    expect(validate(schema.examples[0])).toBe(true);
    expect(ajv.validateSchema(meta.examples[0])).toBe(true);
  });

  it.each([
    { type: "integer", default: 1.5 },
    { type: "integer", oneOf: [{ const: 1.5, title: "Half" }] },
    { type: "integer", default: 9_007_199_254_740_992 },
    { type: "boolean", default: 0 },
    { type: "boolean", const: false },
    { type: "boolean", const: "true" },
    { type: "boolean", const: true, default: false },
    { type: "string", const: true },
    { type: "string", multiline: true },
    { type: "boolean", oneOf: [{ const: false, title: "Off" }] },
    { type: "string", format: "date-time", default: "2025-02-29T12:30:00Z" },
    { type: "string", format: "date-time", default: "2025-01-01T12:30:00" },
    { type: "string", format: "date-time", default: "2025-01-01T12:30Z" },
    { type: "string", format: "date-time", minLength: 0 },
    {
      type: "string",
      format: "date-time",
      oneOf: [{ const: "today", title: "Now" }]
    },
    { type: "string", format: "email" },
    { type: "string", maxLength: 4, oneOf: [{ const: "a", title: "A" }] },
    { type: "string", minLength: -1 },
    { type: "string", oneOf: [{ const: " ", title: "Blank" }] },
    { type: "string", oneOf: [] },
    {
      type: "string",
      oneOf: [
        { const: "a", title: "A" },
        { const: "a", title: "A" }
      ]
    },
    { type: "number", minimum: 0, oneOf: [{ const: 1, title: "One" }] },
    { type: "number", oneOf: [{ const: "1", title: "One" }] },
    { type: "integer", maximum: 0, oneOf: [{ const: 0, title: "Zero" }] },
    { type: "object", properties: {} },
    { type: "array" },
    { type: "number", pattern: "^1" }
  ])("rejects unsupported field %j at both schema boundaries", (property) => {
    const fields = {
      ...base.schema,
      properties: { item: { title: "Item", ...property } }
    };
    const document = { ...base, schema: fields };
    expect(validateMeta(fields)).toBe(false);
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });

  it.each([
    { $schema: "https://json-schema.org/draft-07/schema#" },
    { additionalProperties: true },
    { properties: { prototype: { type: "boolean", title: "Flag" } } },
    { required: ["label", "label"] },
    { $ref: "other.json" }
  ])("rejects unsupported schema structure %j", (change) => {
    const fields = { ...controls.schema, ...change };
    expect(validateMeta(fields)).toBe(false);
    expect(validate({ ...controls, schema: fields })).toBe(false);
    expect(() => parseStageDocument({ ...controls, schema: fields })).toThrow(
      TypeError
    );
  });

  it("makes each supported property discoverable by its control", () => {
    const used = new Set<string>();
    const properties = {
      ...controls.schema.properties,
      ...calendarFilters.schema.properties
    };
    for (const field of Object.values(properties)) {
      const matches = meta.$defs.Property.oneOf.filter(
        ({ $ref }) => ajv.getSchema(meta.$id + $ref)?.(field) === true
      );
      expect(matches).toHaveLength(1);
      used.add(matches[0].$ref);
    }
    expect(used.size).toBe(meta.$defs.Property.oneOf.length);
  });

  it("exposes each layout node as a named branch of the full schema", () => {
    const nodeTypes = schema.$defs.Node.oneOf.map(
      (node) => node.properties.type.const
    );
    expect(new Set(nodeTypes).size).toBe(nodeTypes.length);
    expect(nodeTypes).toEqual(
      expect.arrayContaining([
        "group",
        "form",
        "chart",
        "timeline",
        "table",
        "link",
        "status"
      ])
    );
    expect(meta.$defs).not.toHaveProperty("Node");
  });
});

const withLabel = (property: Record<string, unknown>, data = {}) => ({
  ...base,
  schema: {
    ...base.schema,
    properties: { label: { type: "string", title: "Label", ...property } }
  },
  data
});

describe("composed string length constraints", () => {
  const composed = {
    type: "string",
    title: "Label",
    maxLength: 6,
    allOf: [{ minLength: 1 }],
    anyOf: [{ maxLength: 1 }, { minLength: 3, maxLength: 4 }, { minLength: 4 }]
  };
  it("accepts the documented shape through the meta-schema, document schema and parser", () => {
    const document = withLabel(
      { ...composed, default: "🌿", examples: ["ox", "oak"] },
      { label: "leaf" }
    );
    expect(validateMeta(document.schema)).toBe(true);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it.each([
    { allOf: [] },
    { anyOf: [] },
    { allOf: { minLength: 1 } },
    { anyOf: [{}] },
    { allOf: [{ maxLength: -1 }] },
    { anyOf: [{ minLength: 1.5 }] },
    { allOf: [{ maxLength: 9_007_199_254_740_992 }] },
    { anyOf: [{ minLength: 1, pattern: "^a" }] },
    { allOf: [{ anyOf: [{ minLength: 1 }] }] },
    { anyOf: [{ $ref: "#/schema" }] },
    { examples: [42] },
    { format: "date-time", allOf: [{ minLength: 1 }] },
    { oneOf: [{ const: "leaf", title: "Leaf" }], anyOf: [{ maxLength: 4 }] },
    { type: "number", allOf: [{ minimum: 1 }] }
  ])(
    "rejects unsupported composition %j at both schema boundaries",
    (property) => {
      const document = withLabel(property);
      expect(validateMeta(document.schema)).toBe(false);
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );

  it.each([
    { anyOf: [{ minLength: 5, maxLength: 3 }, { maxLength: 1 }] },
    { minLength: 3, allOf: [{ maxLength: 2 }] },
    { allOf: [{ maxLength: 2 }], anyOf: [{ minLength: 3 }, { minLength: 4 }] }
  ])("rejects reversed or unsatisfiable lengths %j", (property) => {
    expect(() => parseStageDocument(withLabel(property))).toThrow(TypeError);
  });

  it("checks both initial data and defaults against the effective lengths", () => {
    expect(() =>
      parseStageDocument(
        withLabel({ ...composed, default: "ox" }, { label: "oak" })
      )
    ).toThrow(TypeError);
    expect(() =>
      parseStageDocument(
        withLabel(
          { ...composed, default: "oak", examples: ["ox"] },
          { label: "ox" }
        )
      )
    ).toThrow(TypeError);
  });
});

describe("text patterns", () => {
  it.each([
    { pattern: "\\p{L}🌱", value: "1あ🌱2" },
    { pattern: "", value: "" }
  ])("accepts a matching string for $pattern", ({ pattern, value }) => {
    const document = withLabel({ pattern, default: value }, { label: value });
    expect(validateMeta(document.schema)).toBe(true);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it.each([
    { pattern: 42 },
    { pattern: "^a", format: "date-time" },
    { pattern: "^a", oneOf: [{ const: "a", title: "A" }] }
  ])("rejects unsupported pattern configuration %j", (property) => {
    const document = withLabel(property);
    expect(validateMeta(document.schema)).toBe(false);
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });

  it("identifies an invalid pattern even when the field has a default", () => {
    expect(() =>
      parseStageDocument(withLabel({ pattern: "[", default: "a" }))
    ).toThrow(/Invalid.*pattern.*label/u);
  });

  it("requires initial data and defaults to match the pattern and length", () => {
    const pattern = "^A[0-9]+$";
    expect(() =>
      parseStageDocument(withLabel({ pattern, default: "B12" }))
    ).toThrow(/Invalid default for label/u);
    expect(() =>
      parseStageDocument(withLabel({ pattern }, { label: "xA12" }))
    ).toThrow(/Invalid data for label/u);
    expect(() =>
      parseStageDocument(withLabel({ pattern, minLength: 4 }, { label: "A12" }))
    ).toThrow(/Invalid data for label/u);
  });
});

describe("timeline measurements", () => {
  const first = { id: "a", at: "2024-02-29T23:59:59Z" };
  const last = { id: "b", at: "2024-03-01T00:00:00Z" };
  const reading = { point: "b", value: 0 };
  const row = { id: "air", label: "Air", unit: "°C", samples: [reading] };
  const node = {
    type: "timeline",
    id: "weather",
    title: "Weather",
    points: [first, last],
    series: [row]
  };

  it.each([
    { sparklines: ["surface"] },
    { sparklines: ["air"], showLatest: true },
    { sparklines: [] },
    { sparklines: [], showLatest: true }
  ])("preserves compact series order and readings with %j", (compact) => {
    const series = [row, { ...row, id: "surface", label: "Surface" }];
    const input = { ...base, layout: [{ ...node, series, compact }] };
    expect(validate(input)).toBe(true);
    expect(parseStageDocument(input)).toEqual(input);
  });

  it.each([false, 1, "true", null, { action: "preview" }])(
    "rejects unsupported previewWhilePinned settings %j",
    (previewWhilePinned) => {
      const input = { ...base, layout: [{ ...node, previewWhilePinned }] };
      expect(validate(input)).toBe(false);
      expect(() => parseStageDocument(input)).toThrow(TypeError);
    }
  );

  it("keeps zero, null and omitted readings distinct across independent timelines", () => {
    const samples = [reading, { point: "a", value: null }];
    const document = {
      ...base,
      layout: [
        node,
        { ...node, id: "second", event: "send", series: [{ ...row, samples }] }
      ]
    };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
  });

  it.each([
    { points: [] },
    { points: Array.from({ length: 2049 }, () => first) },
    ...[
      "2023-02-29T00:00:00Z",
      "2024-03-01T00:00:00+01:00",
      "2024-03-01T00:00Z",
      "2024-03-01T00:00:00.123Z"
    ].map((at) => ({ points: [first, { ...last, at }] })),
    { compact: true },
    { compact: {} },
    { compact: { sparklines: "air" } },
    { compact: { showLatest: true } },
    { compact: { sparklines: [], showLatest: false } },
    { compact: { sparklines: ["air"], showLatest: "true" } },
    { compact: { sparklines: [], showLatest: null } },
    { showLatest: true },
    { compact: { sparklines: [" "] } },
    { compact: { sparklines: ["air", "air"] } },
    { compact: { sparklines: ["air"], extra: true } },
    { compact: { sparklines: Array.from({ length: 9 }, (_, i) => `s${i}`) } },
    { series: [] },
    { series: Array.from({ length: 9 }, () => row) },
    { series: [{ ...row, unit: " " }] },
    { series: [{ ...row, samples: [] }] },
    {
      series: [{ ...row, samples: Array.from({ length: 2049 }, () => reading) }]
    },
    { series: [{ ...row, samples: [{ point: "a" }] }] },
    { series: [{ ...row, samples: [{ ...reading, value: "0" }] }] },
    { series: [{ ...row, samples: [{ ...reading, extra: true }] }] }
  ])("rejects malformed or unbounded input %# in both validators", (change) => {
    const input = { ...base, layout: [{ ...node, ...change }] };
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });

  it.each([
    { points: [first] },
    { points: [last, first] },
    { points: [first, { ...last, at: first.at }] },
    { points: [first, { ...last, id: first.id }] },
    { compact: { sparklines: ["other"] } },
    { series: [row, row] },
    { series: [{ ...row, samples: [reading, { ...reading, value: null }] }] },
    { series: [{ ...row, samples: [{ point: "other", value: -1 }] }] },
    { event: "unknown" }
  ])("rejects conflicting times or references %#", (change) => {
    expect(() =>
      parseStageDocument({ ...base, layout: [{ ...node, ...change }] })
    ).toThrow(TypeError);
  });

  const before = { point: "a", value: -1 };
  const resumed = { ...reading, breakBefore: true };
  const withSamples = (samples: unknown[]) => ({
    ...base,
    layout: [{ ...node, series: [{ ...row, samples }] }]
  });

  it("preserves the raw measurement alongside a bounded readout", () => {
    const input = withSamples([
      before,
      { ...resumed, value: 12.34567, display: "𝟙".repeat(64) }
    ]);
    expect(validate(input)).toBe(true);
    expect(parseStageDocument(input)).toEqual(input);
  });

  it.each([
    "",
    "  \t",
    "1".repeat(65),
    null,
    0,
    false,
    { ref: "#/properties/value" }
  ])("rejects invalid sample display %j", (display) => {
    const input = withSamples([{ ...reading, display }]);
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });

  it("rejects a readout on a missing sample", () => {
    const input = withSamples([{ ...reading, value: null, display: "0" }]);
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });

  it("allows a break before the final zero even with reversed samples one second apart", () => {
    const input = withSamples([resumed, before]);
    expect(validate(input)).toBe(true);
    expect(parseStageDocument(input)).toEqual(input);
  });

  it.each([false, null, 1, "true", {}])(
    "rejects an invalid break marker %j",
    (breakBefore) => {
      const input = withSamples([before, { ...reading, breakBefore }]);
      expect(validate(input)).toBe(false);
      expect(() => parseStageDocument(input)).toThrow(TypeError);
    }
  );

  it("rejects a break on a null measurement", () => {
    const input = withSamples([before, { ...resumed, value: null }]);
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });

  it.each([
    [{ ...before, breakBefore: true }, reading],
    [resumed],
    [{ ...before, value: null }, resumed],
    [before, { ...resumed, point: "unknown" }],
    [before, reading, resumed]
  ])("rejects an unresolved or duplicate break boundary %#", (...samples) => {
    expect(() => parseStageDocument(withSamples(samples))).toThrow(TypeError);
  });

  it("keeps null out of ordinary bar charts", () => {
    const chart = {
      type: "chart",
      id: "bars",
      title: "Bars",
      points: [{ id: "a", label: "A", value: null }]
    };
    const input = { ...base, layout: [chart] };
    expect(validate(input)).toBe(false);
    expect(() => parseStageDocument(input)).toThrow(TypeError);
  });
});

describe("bindings and event semantics", () => {
  it.each<Record<string, unknown>>([
    { events: [] },
    { events: ["send", "send"] },
    { layout: [button, { ...button, label: "Changed" }] },
    {
      layout: [
        {
          type: "group",
          id: "outer",
          children: [{ ...button, event: "other" }]
        }
      ]
    },
    {
      layout: [
        { ...button, when: { ref: "#/properties/missing", const: true } }
      ]
    },
    { layout: [{ ...text, value: { ref: "#/properties/absent" } }] },
    { layout: [{ ...grid, headers: ["One"] }] },
    { layout: [{ ...grid, cells: [...grid.cells, ...grid.cells] }] },
    { layout: [{ ...table, rows: [{ id: "empty", cells: [] }] }] },
    {
      layout: [
        {
          ...table,
          actionsLabel: "Actions",
          rows: [
            { ...table.rows[0], actions: [{ label: "Click", event: "other" }] }
          ]
        }
      ]
    },
    { schema: { ...base.schema, required: ["unknown"] } },
    { data: { extra: true } },
    { data: Object.fromEntries([["__proto__", true]]) },
    { data: { constructor: false } },
    { data: { prototype: false } },
    { data: { extra: undefined } }
  ])("rejects unsafe or inconsistent input %j", (change) => {
    expect(() => parseStageDocument({ ...base, ...change })).toThrow(TypeError);
  });

  it.each([
    { type: "number", minimum: 10, maximum: 5 },
    { type: "integer", minimum: 1, default: 0 },
    { type: "string", minLength: 3, maxLength: 1 },
    { type: "string", oneOf: [{ const: "x", title: "X" }], default: "y" },
    {
      type: "string",
      oneOf: [
        { const: "x", title: "First" },
        { const: "x", title: "Second" }
      ]
    }
  ])("checks relationships beyond structural validation for %j", (property) => {
    const fields = {
      ...base.schema,
      properties: { key: { ...property, title: "Key" } }
    };
    const document = { ...base, schema: fields };
    expect(validateMeta(fields)).toBe(true);
    expect(validate(document)).toBe(true);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });

  it.each(["name~", "name~2", "name/part", "name%2Fpart"])(
    "rejects malformed bindings %s",
    (token) => {
      const document = {
        ...base,
        layout: [{ ...text, value: { ref: `#/properties/${token}` } }]
      };
      expect(validate(document)).toBe(false);
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );

  it("rejects supplied data outside the option list, even when a valid default exists", () => {
    const choice = {
      type: "string",
      title: "Kind",
      oneOf: [{ const: "one", title: "One" }],
      default: "one"
    };
    expect(() =>
      parseStageDocument({
        ...base,
        schema: { ...base.schema, properties: { kind: choice } },
        data: { kind: "other" }
      })
    ).toThrow(TypeError);
  });

  it("rejects conditional bindings that depend on themselves", () => {
    const ref = "#/properties/visible";
    expect(() =>
      parseStageDocument({
        ...base,
        schema: {
          ...base.schema,
          properties: {
            visible: { type: "boolean", title: "Visible", default: true }
          }
        },
        layout: [
          {
            type: "form",
            id: "form",
            title: "Settings",
            submit: "Save",
            event: "send",
            fields: [{ ref, when: { ref, const: true } }]
          }
        ]
      })
    ).toThrow(TypeError);
  });
});

it.each([
  { reset: "" },
  { disabled: "true" },
  { submitDisabled: 1 },
  { fields: [{ ref: "#/properties/start", timeZone: "unknown" }] },
  { fields: [{ ref: "#/properties/start", disabled: "false" }] },
  { fields: [{ ref: "#/properties/note", multiline: "true" }] }
])("rejects invalid form controls %j", (change) => {
  const view = { ...schedule, layout: [{ ...schedule.layout[0], ...change }] };
  expect(validate(view)).toBe(false);
  expect(() => parseStageDocument(view)).toThrow(TypeError);
});

it("keeps time-zone presentation on date-time bindings only", () => {
  const view = {
    ...schedule,
    layout: [
      {
        ...schedule.layout[0],
        fields: [{ ref: "#/properties/note", timeZone: "local" }]
      }
    ]
  };
  expect(validate(view)).toBe(true);
  expect(() => parseStageDocument(view)).toThrow("date-time");
  expect(
    validateMeta({
      ...schedule.schema,
      properties: {
        start: { ...schedule.schema.properties.start, timeZone: "local" }
      }
    })
  ).toBe(false);
});

it.each([
  { type: "boolean" },
  { type: "integer" },
  { type: "number" },
  { type: "string", format: "date-time" },
  { type: "string", oneOf: [{ const: "a", title: "A" }] }
])("rejects a multiline declaration on %j even when false", (property) => {
  const view = {
    ...base,
    schema: {
      ...base.schema,
      properties: { field: { ...property, title: "Field" } }
    },
    layout: [
      {
        type: "form",
        id: "settings",
        title: "Settings",
        submit: "Save",
        event: "send",
        fields: [{ ref: "#/properties/field", multiline: false }]
      }
    ]
  };
  expect(validate(view)).toBe(true);
  expect(() => parseStageDocument(view)).toThrow("plain string");
});

it("uses the standard boolean const constraint for supplied values", () => {
  const fields = {
    ...base.schema,
    properties: {
      confirmed: {
        type: "boolean",
        const: true,
        default: true,
        title: "Confirm"
      },
      enabled: { type: "boolean", title: "Enabled" }
    },
    required: ["confirmed", "enabled"]
  };
  const view = { ...base, schema: fields, data: { enabled: false } };
  expect(validateMeta(fields)).toBe(true);
  expect(validate(view)).toBe(true);
  expect(parseStageDocument(view)).toEqual(view);
  const validateValues = ajv.compile(fields);
  expect(validateValues(view.data)).toBe(false);
  expect(validateValues({ enabled: false, confirmed: false })).toBe(false);
  expect(validateValues({ enabled: false, confirmed: true })).toBe(true);
  expect(() =>
    parseStageDocument({ ...view, data: { ...view.data, confirmed: false } })
  ).toThrow("Invalid data for confirmed");
});

describe("flat source grid page size", () => {
  it.each([
    { pageSize: 1 },
    { pageSize: 250, columns: [{ id: "a" }], cellRange: true }
  ])("accepts %j", (dataGrid) => {
    const document = { ...base, layout: [{ ...table, dataGrid }] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    expect(renderStageMarkup({ document }, "page")).toContain("<table");
  });
  it.each([
    { pageSize: 0 },
    { pageSize: 251 },
    { pageSize: 2.5 },
    { pageSize: 20, tree: { column: "a" } },
    { pageSize: 20, groupBy: { column: "a", summaries: [{ type: "count" }] } },
    {
      pageSize: 20,
      pivot: { row: "a", column: "b", summary: { type: "count" } }
    }
  ])("rejects %j", (dataGrid) => {
    const document = { ...base, layout: [{ ...table, dataGrid }] };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

describe("progress node", () => {
  it.each([0, 42.5, 100, undefined])(
    "accepts progress %s and renders native markup",
    (value) => {
      const node = {
        type: "progress",
        id: "upload",
        label: "Upload",
        ...(value === undefined ? {} : { value }),
        annotation: "Archive"
      };
      const document = { ...base, layout: [node] };
      expect(validate(document)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
      const markup = renderStageMarkup({ document }, "preview");
      expect(markup).toContain("<progress");
      expect(markup).toContain('max="100"');
      const nativeValue = /<progress[^>]*\svalue="(?<value>[^"]*)"/u.exec(
        markup
      )?.groups?.value;
      expect(nativeValue).toBe(value === undefined ? undefined : String(value));
    }
  );
  it.each([-1, 101, "42", null, {}])("rejects invalid progress %j", (value) => {
    const document = {
      ...base,
      layout: [{ type: "progress", id: "upload", label: "Upload", value }]
    };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

const withModal = (layout: unknown[]) => ({
  ...base,
  events: ["close"],
  layout
});

describe("host-controlled modal groups", () => {
  const modal = {
    type: "group",
    id: "details",
    title: "Details",
    description: "Review reading",
    dialog: { open: true, close: { label: "Close", event: "close" } },
    children: [{ type: "text", id: "reading", value: "18 °C" }]
  };
  it("accepts a named modal and keeps server markup closed", () => {
    const document = withModal([modal]);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    const markup = renderStageMarkup({ document }, "modal");
    const opening = /<dialog[^>]*>/u.exec(markup)?.[0];
    expect(opening).toContain('data-stage-open="true"');
    expect(opening).not.toMatch(/\sopen(?:\s|=|>)/u);
    expect(opening).toContain("aria-labelledby");
  });
  it.each([
    { ...modal, title: undefined },
    { ...modal, disclosure: { label: "Details" } }
  ])("rejects structural modal conflict %j", (node) => {
    const document = withModal([node]);
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
  it("checks declared close events, no nested modal, and only one open modal", () => {
    expect(() =>
      parseStageDocument({ ...withModal([modal]), events: [] })
    ).toThrow("Undeclared event close.");
    const second = {
      ...modal,
      id: "other",
      children: [{ type: "text", id: "other-reading", value: "20 °C" }]
    };
    expect(() => parseStageDocument(withModal([modal, second]))).toThrow(
      "Only one modal group can be open."
    );
    expect(() =>
      parseStageDocument(
        withModal([
          {
            ...modal,
            children: [{ ...second, dialog: { ...second.dialog, open: false } }]
          }
        ])
      )
    ).toThrow("Nested modal groups are not supported.");
    const closed = { ...second, dialog: { ...second.dialog, open: false } };
    expect(() => parseStageDocument(withModal([modal, closed]))).not.toThrow();
  });
});

const withPopover = (layout: unknown[]) => ({
  ...base,
  events: ["open", "close"],
  layout
});

describe("host-controlled popover groups", () => {
  const popover = {
    type: "group",
    id: "details",
    title: "Details",
    description: "Additional evidence",
    popover: {
      open: true,
      trigger: { label: "Show details", event: "open" },
      close: { label: "Close", event: "close" }
    },
    children: [{ type: "text", id: "reading", value: "18 °C" }]
  };
  it("accepts a named nonmodal popover and prerenders it closed", () => {
    const document = withPopover([popover]);
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    const markup = renderStageMarkup({ document }, "popover");
    expect(markup).toContain('popover="manual"');
    expect(markup).toContain('aria-controls="popover-details:popover"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain("data-inline-open");
  });
  it.each([
    { ...popover, title: undefined },
    { ...popover, disclosure: { label: "Details" } },
    {
      ...popover,
      dialog: { open: false, close: { label: "Close", event: "close" } }
    }
  ])("rejects structurally incompatible popover %j", (node) => {
    const document = withPopover([node]);
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
  it("rejects undeclared events, nested overlays and multiple accepted open overlays", () => {
    expect(() =>
      parseStageDocument({ ...withPopover([popover]), events: ["close"] })
    ).toThrow("Undeclared event open.");
    const other = {
      ...popover,
      id: "other",
      children: [{ type: "text", id: "other-reading", value: "20 °C" }]
    };
    expect(() => parseStageDocument(withPopover([popover, other]))).toThrow(
      "Only one overlay group can be open."
    );
    expect(() =>
      parseStageDocument(
        withPopover([
          {
            ...popover,
            children: [{ ...other, popover: { ...other.popover, open: false } }]
          }
        ])
      )
    ).toThrow("Nested popover groups are not supported.");
    const modal = {
      type: "group",
      id: "modal",
      title: "Modal",
      dialog: { open: true, close: { label: "Close", event: "close" } },
      children: [{ type: "text", id: "modal-reading", value: "20 °C" }]
    };
    expect(() => parseStageDocument(withPopover([popover, modal]))).toThrow(
      "Only one overlay group can be open."
    );
    expect(() => parseStageDocument(withPopover([modal, popover]))).toThrow(
      "Only one overlay group can be open."
    );
  });
});

describe("measurement heatmaps", () => {
  const matrixNode = {
    type: "heatmap",
    id: "matrix",
    title: "Availability",
    unit: "%",
    range: { minimum: 0, maximum: 100 },
    event: "send",
    columns: [
      { id: "a", label: "A" },
      { id: "b", label: "B" }
    ],
    rows: [
      {
        id: "north",
        label: "North",
        cells: [
          { id: "b1", column: "b", state: "missing" },
          { id: "a1", column: "a", state: "measured", value: 0, selected: true }
        ]
      }
    ]
  };

  it("accepts an explicit rectangle and renders selected zero separately from missing data in declared column order", () => {
    const document = { ...base, layout: [matrixNode] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    const markup = renderStageMarkup({ document }, "preview");
    expect(markup).toContain('role="grid"');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain('scope="col"');
    expect(markup).toContain('scope="row"');
    expect(markup).toContain('aria-label="North, A, 0 %, Measured"');
    expect(markup).toContain('aria-label="North, B, Missing"');
    expect(markup.indexOf('data-heatmap-cell="a1"')).toBeLessThan(
      markup.indexOf('data-heatmap-cell="b1"')
    );
    expect(markup.match(/tabindex="0"/gu)).toHaveLength(1);
  });

  it.each([
    { state: "missing", value: 0 },
    { state: "paused", value: 0 },
    { state: "error", value: 0 },
    { state: "stale" },
    { state: "measured" }
  ])("rejects invalid state/value pair %j", (reading) => {
    const document = {
      ...base,
      layout: [
        {
          ...matrixNode,
          rows: [
            {
              id: "north",
              label: "North",
              cells: [
                { id: "a1", column: "a", ...reading },
                { id: "b1", column: "b", state: "missing" }
              ]
            }
          ]
        }
      ]
    };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });

  it.each([
    { minimum: 0, maximum: 0 },
    { minimum: 1, maximum: 0 },
    { minimum: -Number.MAX_VALUE, maximum: Number.MAX_VALUE }
  ])("rejects invalid numerical range %j", (range) => {
    expect(() =>
      parseStageDocument({ ...base, layout: [{ ...matrixNode, range }] })
    ).toThrow(TypeError);
  });

  it.each([
    [{ id: "a1", column: "a", state: "measured", value: 0 }],
    [
      { id: "a1", column: "a", state: "error" },
      { id: "b1", column: "a", state: "paused" }
    ],
    [
      { id: "a1", column: "a", state: "error" },
      { id: "a1", column: "b", state: "paused" }
    ],
    [
      { id: "a1", column: "a", state: "stale", value: 101 },
      { id: "b1", column: "b", state: "paused" }
    ],
    [
      { id: "a1", column: "a", state: "error", selected: true },
      { id: "b1", column: "b", state: "paused", selected: true }
    ],
    [
      { id: "a1", column: "a", state: "error" },
      { id: "b1", column: "unknown", state: "paused" }
    ]
  ])(
    "rejects mismatched, duplicate, out-of-range or multiple selected cells %j",
    (...cells) => {
      const document = {
        ...base,
        layout: [{ ...matrixNode, rows: [{ id: "row", label: "Row", cells }] }]
      };
      expect(() => parseStageDocument(document)).toThrow(TypeError);
    }
  );

  it("renders an empty read-only matrix separately from a missing cell", () => {
    const { event: _event, ...node } = matrixNode;
    const document = { ...base, events: [], layout: [{ ...node, rows: [] }] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    expect(renderStageMarkup({ document }, "preview")).toContain(
      "No measurements."
    );
  });
});

describe("planar scatter observations", () => {
  const scatter = {
    type: "scatter",
    id: "deviation",
    title: "Deviation",
    event: "send",
    xAxis: { label: "Temperature", unit: "°C", minimum: -10, maximum: 10 },
    yAxis: { label: "Pressure", unit: "kPa", minimum: -20, maximum: 20 },
    points: [
      { id: "origin", label: "Origin", x: 0, y: 0, selected: true },
      { id: "negative", label: "Negative", x: -4, y: -8 },
      { id: "same", label: "Same coordinates", x: -4, y: -8 }
    ]
  };

  it("validates signed coordinates and renders exact readings and overlap count", () => {
    const document = { ...base, layout: [scatter] };
    expect(validate(document)).toBe(true);
    expect(parseStageDocument(document)).toEqual(document);
    const markup = renderStageMarkup({ document }, "preview");
    expect(markup).toContain("Temperature (°C)");
    expect(markup).toContain("Pressure (kPa)");
    expect(markup).toContain("2 overlapping observations");
    expect(markup).toContain(
      "Select Negative, Temperature (°C): -4, Pressure (kPa): -8"
    );
    expect(markup).toContain('aria-pressed="true"');
  });

  it.each([
    { minimum: 0, maximum: 0 },
    { minimum: 1, maximum: 0 },
    { minimum: -Number.MAX_VALUE, maximum: Number.MAX_VALUE },
    { minimum: 0, maximum: Infinity }
  ])("rejects invalid axis domains %j", (range) => {
    expect(() =>
      parseStageDocument({
        ...base,
        layout: [{ ...scatter, xAxis: { ...scatter.xAxis, ...range } }]
      })
    ).toThrow(TypeError);
  });

  it.each([
    [{ id: "a", label: "A", x: -11, y: 0 }],
    [{ id: "a", label: "A", x: 0, y: 21 }],
    [{ id: "a", label: "A", x: 0, y: Number.NaN }],
    [
      { id: "a", label: "A", x: 0, y: 0 },
      { id: "a", label: "B", x: 1, y: 1 }
    ],
    [
      { id: "a", label: "A", x: 0, y: 0, selected: true },
      { id: "b", label: "B", x: 0, y: 0, selected: true }
    ]
  ])("rejects invalid point observations", (...points) => {
    expect(() =>
      parseStageDocument({ ...base, layout: [{ ...scatter, points }] })
    ).toThrow(TypeError);
  });

  it("renders an empty read-only scatter separately from zero", () => {
    const { event: _event, ...readonly } = scatter;
    const document = {
      ...base,
      events: [],
      layout: [{ ...readonly, points: [] }]
    };
    expect(validate(document)).toBe(true);
    expect(renderStageMarkup({ document }, "preview")).toContain(
      "No observations."
    );
  });
});

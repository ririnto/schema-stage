import { parseStageDocument } from "@schema-stage/core";
import schema from "@schema-stage/core/schema.json" with { type: "json" };
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";

import filtered from "../examples/filtered.json" with { type: "json" };
import matrix from "../examples/matrix.json" with { type: "json" };

const validate = new Ajv2020().compile(schema);
const button = { id: "send", type: "button", label: "Send", event: "send" };
const base = {
  version: 1,
  id: "sample",
  events: ["send"],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {},
  },
  data: {},
  layout: [button],
};
const text = { id: "copy", type: "text", value: "Test" };
const grid = {
  type: "grid",
  id: "board",
  title: "Grid",
  columns: 2,
  event: "send",
  cells: [{ id: "a", label: "A" }],
};
const table = {
  type: "table",
  id: "table",
  title: "Rows",
  columns: [{ id: "a", label: "A" }],
  rows: [{ id: "row", cells: [{ value: 42 }] }],
};

describe("the shipped draft 2020-12 contract", () => {
  it.each([matrix, filtered, base])(
    "accepts $id with both validators",
    (document) => {
      expect(validate(document), JSON.stringify(validate.errors)).toBe(true);
      expect(parseStageDocument(document)).toEqual(document);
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
    { layout: [{ ...grid, columns: 0 }] },
    { schema: { ...base.schema, additionalProperties: true } },
    {
      schema: {
        ...base.schema,
        properties: { choice: { $ref: "other.json" } },
      },
    },
    {
      schema: {
        ...base.schema,
        properties: {
          value: { type: "string", title: "Value", pattern: "unsafe" },
        },
      },
    },
  ])("rejects unsupported structure %j", (change) => {
    const document = { ...base, ...change };
    expect(validate(document)).toBe(false);
    expect(() => parseStageDocument(document)).toThrow(TypeError);
  });
});

describe("bindings and event semantics", () => {
  it.each([
    { events: [] },
    { events: ["send", "send"] },
    { layout: [button, { ...button, label: "Changed" }] },
    {
      layout: [
        {
          type: "group",
          id: "outer",
          children: [{ ...button, event: "other" }],
        },
      ],
    },
    {
      layout: [
        { ...button, when: { ref: "#/properties/missing", const: true } },
      ],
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
            { ...table.rows[0], actions: [{ label: "Click", event: "other" }] },
          ],
        },
      ],
    },
    { schema: { ...base.schema, required: ["unknown"] } },
    { data: { extra: true } },
    { data: JSON.parse('{"__proto__":true}') },
    { data: { constructor: false } },
    { data: { prototype: false } },
    { data: { extra: undefined } },
  ])("rejects unsafe or inconsistent input %j", (change) => {
    expect(() => parseStageDocument({ ...base, ...change })).toThrow(TypeError);
  });

  it.each([
    { type: "integer", default: 1.5 },
    { type: "number", minimum: 10, maximum: 5 },
    { type: "boolean", default: 0 },
    { type: "string", oneOf: [{ const: "x", title: "X" }], default: "y" },
    {
      type: "string",
      oneOf: [
        { const: "x", title: "First" },
        { const: "x", title: "Second" },
      ],
    },
    { type: "string", format: "date-time", default: "2025-02-29T12:30:00Z" },
    { type: "string", format: "date-time", default: "2025-01-01T12:30:00" },
    { type: "string", format: "date-time", default: "2025-01-01T12:30Z" },
  ])("rejects invalid property %j", (property) => {
    expect(() =>
      parseStageDocument({
        ...base,
        schema: {
          ...base.schema,
          properties: { key: { ...property, title: "Key" } },
        },
      })
    ).toThrow(TypeError);
  });

  it("rejects supplied data outside the option list, even when a valid default exists", () => {
    const choice = {
      type: "string",
      title: "Kind",
      oneOf: [{ const: "one", title: "One" }],
      default: "one",
    };
    expect(() =>
      parseStageDocument({
        ...base,
        schema: { ...base.schema, properties: { kind: choice } },
        data: { kind: "other" },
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
            visible: { type: "boolean", title: "Visible", default: true },
          },
        },
        layout: [
          {
            type: "form",
            id: "form",
            title: "Settings",
            submit: "Save",
            event: "send",
            fields: [{ ref, when: { ref, const: true } }],
          },
        ],
      })
    ).toThrow(TypeError);
  });
});

import {
  createDraft,
  getFormState,
  matchesCondition,
  resolveValue,
  parseStageDocument,
  reconcileDraft,
  updateDraft,
} from "@schema-stage/core";
import { describe, expect, it } from "vitest";

import example from "../examples/controls.json" with { type: "json" };

const controls = [
  { ref: "#/properties/scope" },
  { ref: "#/properties/count" },
  { ref: "#/properties/enabled" },
  {
    ref: "#/properties/after",
    when: { ref: "#/properties/enabled", const: true },
  },
];
const choices = [
  { const: "wide", title: "Everything" },
  { const: "narrow", title: "Selection" },
];
const documentFor = (options = choices, fields = controls) =>
  parseStageDocument({
    version: 1,
    id: "filters",
    events: ["apply"],
    schema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      additionalProperties: false,
      properties: {
        scope: {
          type: "string",
          title: "Scope",
          default: "wide",
          oneOf: options,
        },
        count: {
          type: "integer",
          title: "Count",
          minimum: 0,
          maximum: 10,
          default: 5,
        },
        enabled: { type: "boolean", title: "Limit", default: false },
        after: { type: "string", title: "After", format: "date-time" },
      },
      required: ["scope", "enabled", "after"],
    },
    data: { count: 0 },
    layout: [
      {
        type: "form",
        id: "options",
        event: "apply",
        title: "Options",
        submit: "Run",
        fields,
      },
    ],
  });

describe("form drafts", () => {
  it("keeps a valid selection through presentation changes and submitted zero and false values", () => {
    const draft = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: "narrow",
    });
    const next = reconcileDraft(
      draft,
      documentFor(
        [{ const: "narrow", title: "New label" }, choices[0]],
        [controls[3], controls[0], controls[2], controls[1]]
      )
    );
    expect(getFormState(next, "options").event).toEqual({
      type: "submit",
      event: "apply",
      source: "options",
      values: { count: 0, enabled: false, scope: "narrow" },
    });
  });

  it("blocks a dropped choice until an explicit valid edit, even with a valid default", () => {
    const draft = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: "narrow",
    });
    const next = reconcileDraft(draft, documentFor([choices[0]]));
    expect(getFormState(next, "options").event).toBeUndefined();
    const edited = updateDraft(next, { field: "scope", value: "wide" });
    expect(getFormState(edited, "options").event?.values.scope).toBe("wide");
  });

  it("does not ignore a removed field when the property still exists", () => {
    const draft = createDraft(documentFor());
    const next = reconcileDraft(draft, documentFor(choices, controls.slice(1)));
    expect(getFormState(next, "options").event).toBeUndefined();
    const accepted = updateDraft(next, { accept: "options" });
    expect(getFormState(accepted, "options").event?.values).toEqual({
      count: 0,
      enabled: false,
    });
  });

  it("validates active fields and omits conditionally hidden fields", () => {
    const enabled = updateDraft(createDraft(documentFor()), {
      field: "enabled",
      value: true,
    });
    expect(getFormState(enabled, "options").event).toBeUndefined();
    const dated = updateDraft(enabled, {
      field: "after",
      value: "2025-01-02T03:04:00+02:00",
    });
    expect(getFormState(dated, "options").event?.values.after).toBe(
      "2025-01-02T03:04:00+02:00"
    );
    const hidden = updateDraft(dated, { field: "enabled", value: false });
    expect(getFormState(hidden, "options").event?.values).not.toHaveProperty(
      "after"
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, "2", -1, 11, 3.5])(
    "blocks invalid optional numeric input %s",
    (value) => {
      const changed = updateDraft(createDraft(documentFor()), {
        field: "count",
        value,
      });
      expect(getFormState(changed, "options").event).toBeUndefined();
    }
  );

  it("never reapplies defaults after a clear but resets with a new document id", () => {
    const empty = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: undefined,
    });
    expect(
      getFormState(reconcileDraft(empty, documentFor()), "options").event
    ).toBeUndefined();
    const other = reconcileDraft(empty, { ...documentFor(), id: "another" });
    expect(getFormState(other, "options").event?.values.scope).toBe("wide");
  });
});

it("requires review if replacement data changes which filters are submitted", () => {
  const fields = controls.filter(
    (field) => field.ref !== "#/properties/enabled"
  );
  const before = documentFor(choices, fields);
  before.data.enabled = true;
  before.data.after = "2025-01-01T01:00:00Z";
  const original = createDraft(before);
  const hidden = reconcileDraft(original, documentFor(choices, fields));
  expect(getFormState(hidden, "options").event).toBeUndefined();
  const reviewed = updateDraft(hidden, { accept: "options" });
  expect(getFormState(reviewed, "options").event?.values).not.toHaveProperty(
    "after"
  );
  const visible = reconcileDraft(reviewed, before);
  expect(getFormState(visible, "options").event).toBeUndefined();
});

it("lets a newly added control use its own default only after review", () => {
  const before = documentFor(choices, controls.slice(1));
  before.schema.properties.scope = { type: "string", title: "Scope" };
  const changed = reconcileDraft(createDraft(before), documentFor());
  expect(getFormState(changed, "options").event).toBeUndefined();
  expect(
    getFormState(updateDraft(changed, { accept: "options" }), "options").event
      ?.values.scope
  ).toBe("wide");
});

it("does not prepare an event for a form in a hidden group", () => {
  const source = documentFor();
  const document = parseStageDocument({
    ...source,
    data: { ...source.data, shown: false },
    schema: {
      ...source.schema,
      properties: {
        ...source.schema.properties,
        shown: { type: "boolean", title: "Show" },
      },
    },
    layout: [
      {
        type: "group",
        id: "parent",
        when: { ref: "#/properties/shown", const: true },
        children: [
          {
            type: "form",
            id: "options",
            title: "Scope",
            submit: "Run",
            event: "apply",
            fields: [controls[0]],
          },
        ],
      },
    ],
  });
  expect(getFormState(createDraft(document), "options").event).toBeUndefined();
});

it("round-trips escaped property names in controls, conditions, and submitted values", () => {
  const key = "style/name~1";
  const binding = { ref: "#/properties/style~1name~01" } as const;
  const draft = createDraft(parseStageDocument(example));
  expect(resolveValue(draft, binding)).toBe("bold");
  expect(matchesCondition(draft, { ...binding, const: "bold" })).toBe(true);
  expect(
    getFormState(draft, "settings").fields.find((field) => field.name === key)
      ?.required
  ).toBe(true);
  const next = updateDraft(draft, { field: key, value: "plain" });
  expect(getFormState(next, "settings").event?.values[key]).toBe("plain");
  expect(matchesCondition(next, { ...binding, const: "bold" })).toBe(false);
});

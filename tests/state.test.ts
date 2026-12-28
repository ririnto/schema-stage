import {
  createDraft,
  getFormState,
  matchesCondition,
  resolveValue,
  parseStageDocument,
  reconcileDraft,
  updateDraft
} from "@schema-stage/core";
import type { StageCondition, StageProperty } from "@schema-stage/core";
import { describe, expect, it } from "vitest";

import calendarFilters from "../examples/choices.json" with { type: "json" };
import example from "../examples/controls.json" with { type: "json" };

const controls = [
  { ref: "#/properties/scope" },
  { ref: "#/properties/count" },
  { ref: "#/properties/enabled" },
  {
    ref: "#/properties/after",
    when: { ref: "#/properties/enabled", const: true }
  }
];
const choices = [
  { const: "wide", title: "Everything" },
  { const: "narrow", title: "Selection" }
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
          oneOf: options
        },
        count: {
          type: "integer",
          title: "Count",
          minimum: 0,
          maximum: 10,
          default: 5
        },
        enabled: { type: "boolean", title: "Limit", default: false },
        after: { type: "string", title: "After", format: "date-time" }
      },
      required: ["scope", "enabled", "after"]
    },
    data: { count: 0 },
    layout: [
      {
        type: "form",
        id: "options",
        event: "apply",
        title: "Options",
        submit: "Run",
        fields
      }
    ]
  });

const confirmation = {
  type: "boolean",
  title: "Confirm",
  const: true
} as const;
const ordinaryBoolean = { type: "boolean", title: "Confirm" } as const;
const confirmationDocument = (
  property: StageProperty = confirmation,
  required = true,
  disabled = false
) => {
  const source = documentFor();
  return parseStageDocument({
    ...source,
    schema: {
      ...source.schema,
      properties: { confirmed: property },
      required: required ? ["confirmed"] : []
    },
    data: {},
    layout: [
      {
        type: "form",
        id: "options",
        title: "Options",
        event: "apply",
        submit: "Save",
        reset: "Restore",
        fields: [{ ref: "#/properties/confirmed", disabled }]
      }
    ]
  });
};

describe("form drafts", () => {
  it("keeps a valid selection through presentation changes and submitted zero and false values", () => {
    const draft = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: "narrow"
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
      values: { count: 0, enabled: false, scope: "narrow" }
    });
  });

  it("blocks a dropped choice until an explicit valid edit, even with a valid default", () => {
    const draft = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: "narrow"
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
      enabled: false
    });
  });

  it("validates active fields and omits conditionally hidden fields", () => {
    const enabled = updateDraft(createDraft(documentFor()), {
      field: "enabled",
      value: true
    });
    expect(getFormState(enabled, "options").event).toBeUndefined();
    const dated = updateDraft(enabled, {
      field: "after",
      value: "2025-01-02T03:04:00+02:00"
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
        value
      });
      expect(getFormState(changed, "options").event).toBeUndefined();
    }
  );

  it("never reapplies defaults after a clear but resets with a new document id", () => {
    const empty = updateDraft(createDraft(documentFor()), {
      field: "scope",
      value: undefined
    });
    expect(
      getFormState(reconcileDraft(empty, documentFor()), "options").event
    ).toBeUndefined();
    const other = reconcileDraft(empty, { ...documentFor(), id: "another" });
    expect(getFormState(other, "options").event?.values.scope).toBe("wide");
  });
});

describe("multiple choices", () => {
  it("keeps array edits and submissions independent from host input", () => {
    const input = ["earnings"];
    const document = parseStageDocument({
      ...calendarFilters,
      data: { kinds: input }
    });
    const draft = createDraft(document);
    input.push("filings");
    const edited = updateDraft(draft, { field: "kinds", value: input });
    input.push("meetings");
    const state = getFormState(edited, "filters");
    expect(state.event?.values).toEqual({ kinds: ["earnings", "filings"] });
    expect(state.event?.values.kinds).not.toBe(edited.values.kinds);
    expect(getFormState(draft, "filters").event?.values).toEqual({
      kinds: ["earnings"]
    });
    expect(
      getFormState(updateDraft(edited, { reset: "filters" }), "filters").event
        ?.values
    ).toEqual({ kinds: ["earnings"] });
    expect(resolveValue(edited, { ref: "#/properties/kinds" })).toBeUndefined();
  });

  it("reconciles equivalent arrays and keeps an invalidated edit until reset", () => {
    const { kinds } = calendarFilters.schema.properties;
    const draft = updateDraft(
      createDraft(parseStageDocument(calendarFilters)),
      {
        field: "kinds",
        value: ["earnings", "filings"]
      }
    );
    const equivalent = reconcileDraft(
      draft,
      parseStageDocument({
        ...calendarFilters,
        schema: {
          ...calendarFilters.schema,
          properties: {
            kinds: {
              ...kinds,
              items: {
                oneOf: [
                  kinds.items.oneOf[2],
                  kinds.items.oneOf[1],
                  kinds.items.oneOf[0]
                ]
              }
            }
          }
        }
      })
    );
    expect(getFormState(equivalent, "filters").event?.values).toEqual({
      kinds: ["earnings", "filings"]
    });
    const restricted = reconcileDraft(
      equivalent,
      parseStageDocument({
        ...calendarFilters,
        schema: {
          ...calendarFilters.schema,
          properties: {
            kinds: {
              ...kinds,
              items: { oneOf: [kinds.items.oneOf[0], kinds.items.oneOf[2]] }
            }
          }
        }
      })
    );
    const { event, fields } = getFormState(restricted, "filters");
    expect(event).toBeUndefined();
    expect(fields[0].value).toEqual(["earnings", "filings"]);
    expect(
      getFormState(updateDraft(restricted, { reset: "filters" }), "filters")
        .event?.values
    ).toEqual({ kinds: ["earnings"] });
  });

  it("distinguishes absent and empty choices and omits a disabled group", () => {
    const { minItems, ...kinds } = calendarFilters.schema.properties.kinds;
    expect(minItems).toBe(1);
    const optional = {
      ...calendarFilters,
      schema: {
        ...calendarFilters.schema,
        properties: { kinds },
        required: []
      },
      data: {}
    };
    const draft = createDraft(parseStageDocument(optional));
    expect(getFormState(draft, "filters").event?.values).toEqual({});
    const empty = updateDraft(draft, { field: "kinds", value: [] });
    expect(getFormState(empty, "filters").event?.values).toEqual({ kinds: [] });

    const required = createDraft(
      parseStageDocument({
        ...optional,
        schema: { ...optional.schema, required: ["kinds"] }
      })
    );
    expect(getFormState(required, "filters").event).toBeUndefined();
    expect(
      getFormState(
        updateDraft(required, { field: "kinds", value: [] }),
        "filters"
      ).event?.values
    ).toEqual({ kinds: [] });

    const disabled = createDraft(
      parseStageDocument({
        ...optional,
        data: { kinds: ["earnings"] },
        layout: [
          {
            ...calendarFilters.layout[0],
            fields: [{ ref: "#/properties/kinds", disabled: true }]
          }
        ]
      })
    );
    expect(getFormState(disabled, "filters").event?.values).toEqual({});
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

it("requires every ancestor condition for a form without affecting sibling forms", () => {
  const source = documentFor(choices, [controls[0]]);
  const document = parseStageDocument({
    ...source,
    data: { ...source.data, shown: true, enabled: true },
    schema: {
      ...source.schema,
      properties: {
        ...source.schema.properties,
        shown: { type: "boolean", title: "Show" }
      }
    },
    layout: [
      {
        type: "group",
        id: "parent",
        when: { ref: "#/properties/shown", const: true },
        children: [
          {
            type: "group",
            id: "details",
            when: { ref: "#/properties/enabled", const: true },
            children: source.layout
          }
        ]
      },
      {
        type: "form",
        id: "sibling",
        title: "Count",
        submit: "Run",
        event: "apply",
        fields: [controls[1]]
      }
    ]
  });
  const original = structuredClone(document);
  const draft = createDraft(document);
  expect([...draft.forms.keys()]).toEqual(["options", "sibling"]);
  expect(getFormState(draft, "options").event?.values).toEqual({
    scope: "wide"
  });
  const hiddenParent = createDraft({
    ...document,
    data: { ...document.data, shown: false }
  });
  const hiddenDetails = createDraft({
    ...document,
    data: { ...document.data, enabled: false }
  });
  expect(getFormState(hiddenParent, "options").event).toBeUndefined();
  expect(getFormState(hiddenDetails, "options").event).toBeUndefined();
  expect(getFormState(hiddenDetails, "sibling").event?.values).toEqual({
    count: 0
  });
  expect(document).toEqual(original);
});

const shown: StageCondition = { ref: "#/properties/shown", const: true };
const enabled: StageCondition = { ref: "#/properties/enabled", const: true };

const conditionedDocument = (form: StageCondition, group?: StageCondition) => {
  const source = documentFor(choices, [controls[0]]);
  return parseStageDocument({
    ...source,
    data: { ...source.data, shown: true, enabled: true },
    schema: {
      ...source.schema,
      properties: {
        ...source.schema.properties,
        shown: { type: "boolean", title: "Show" }
      }
    },
    layout: [
      {
        type: "group",
        id: "parent",
        ...(group && { when: group }),
        children: [{ ...source.layout[0], when: form }]
      }
    ]
  });
};

it.each([
  ["form", conditionedDocument(shown), conditionedDocument(enabled)],
  [
    "ancestor",
    conditionedDocument(shown, enabled),
    conditionedDocument(shown, shown)
  ]
])(
  "requires review when the %s condition changes while the form stays visible",
  (_, before, after) => {
    const draft = updateDraft(createDraft(before), {
      field: "scope",
      value: "narrow"
    });
    expect(getFormState(draft, "options").event?.values.scope).toBe("narrow");

    const next = reconcileDraft(draft, after);
    expect(getFormState(next, "options").changed).toBe(true);
    expect(getFormState(next, "options").event).toBeUndefined();

    const reviewed = updateDraft(next, { accept: "options" });
    expect(getFormState(reviewed, "options").event?.values.scope).toBe(
      "narrow"
    );
  }
);

it("preserves submission when the same form conditions move between ancestors", () => {
  const before = conditionedDocument(shown, enabled);
  const after = conditionedDocument(enabled, shown);
  const draft = updateDraft(createDraft(before), {
    field: "scope",
    value: "narrow"
  });
  const next = reconcileDraft(draft, after);
  expect(getFormState(next, "options").changed).toBe(false);
  expect(getFormState(next, "options").event?.values.scope).toBe("narrow");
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

it("refreshes unedited data but keeps explicit edits for review", () => {
  const original = createDraft(documentFor());
  const replacement = documentFor();
  replacement.data.count = 7;
  const next = reconcileDraft(original, replacement);
  expect(next.values.count).toBe(7);
  expect(getFormState(next, "options").event).toBeUndefined();
  const edited = updateDraft(original, { field: "count", value: 2 });
  const reviewed = updateDraft(reconcileDraft(edited, replacement), {
    accept: "options"
  });
  expect(getFormState(reviewed, "options").event?.values.count).toBe(2);
});

it("rejects edits outside active controls and undeclared resets", () => {
  const view = documentFor(choices, controls.slice(1));
  const draft = createDraft(view);
  for (const field of ["scope", "unknown", "after"]) {
    expect(() => updateDraft(draft, { field, value: "test" })).toThrow(
      TypeError
    );
  }
  expect(() => updateDraft(draft, { reset: "options" })).toThrow(TypeError);
  expect(() => updateDraft(draft, { accept: "unknown" })).toThrow(TypeError);
});

it("resets only the requested form, including its hidden fields", () => {
  const source = documentFor();
  const view = parseStageDocument({
    ...source,
    layout: [
      { ...source.layout[0], fields: controls.slice(1), reset: "Restore" },
      { ...source.layout[0], id: "other", fields: controls.slice(0, 1) }
    ]
  });
  let draft = createDraft(view);
  draft = updateDraft(draft, { field: "scope", value: "narrow" });
  draft = updateDraft(draft, { field: "enabled", value: true });
  draft = updateDraft(draft, { field: "after", value: "2026-11-01T01:00:00Z" });
  draft = updateDraft(draft, { field: "count", value: 4 });
  draft = updateDraft(draft, { field: "enabled", value: false });
  const reset = updateDraft(draft, { reset: "options" });
  expect(reset.values.after).toBeUndefined();
  expect(getFormState(reset, "options").event?.values).toEqual({
    enabled: false,
    count: 0
  });
  expect(getFormState(reset, "other").event?.values.scope).toBe("narrow");
});

it("does not substitute a default for an unavailable initial choice", () => {
  const original = documentFor();
  original.data.scope = "narrow";
  const draft = reconcileDraft(
    createDraft(original),
    documentFor([choices[0]])
  );
  const reviewed = updateDraft(draft, { accept: "options" });
  expect(reviewed.values.scope).toBe("narrow");
  expect(getFormState(reviewed, "options").event).toBeUndefined();
});

it("requires review when the same binding changes its definition", () => {
  const original = documentFor();
  const replacement = documentFor();
  replacement.schema.properties.count = { type: "number", title: "Amount" };
  const draft = reconcileDraft(createDraft(original), replacement);
  expect(getFormState(draft, "options").changed).toBe(true);
  expect(getFormState(draft, "options").event).toBeUndefined();
});

it("refreshes an unedited valid choice and reviews changed choice sets", () => {
  const original = createDraft(documentFor());
  const replacement = documentFor();
  replacement.data.scope = "narrow";
  const next = reconcileDraft(original, replacement);
  expect(getFormState(next, "options").event).toBeUndefined();
  expect(
    getFormState(updateDraft(next, { accept: "options" }), "options").event
      ?.values.scope
  ).toBe("narrow");
  expect(
    getFormState(reconcileDraft(original, documentFor([choices[0]])), "options")
      .changed
  ).toBe(true);
});

it("omits disabled required fields and rejects disabled operations", () => {
  const source = documentFor();
  const view = parseStageDocument({
    ...source,
    layout: [
      {
        ...source.layout[0],
        fields: [{ ...controls[0], disabled: true }, ...controls.slice(1)],
        reset: "Restore"
      }
    ]
  });
  const draft = createDraft(view);
  expect(getFormState(draft, "options").event?.values).toEqual({
    count: 0,
    enabled: false
  });
  expect(() => updateDraft(draft, { field: "scope", value: "narrow" })).toThrow(
    TypeError
  );
  const locked = createDraft(
    parseStageDocument({
      ...view,
      layout: [{ ...view.layout[0], disabled: true }]
    })
  );
  expect(getFormState(locked, "options").event).toBeUndefined();
  expect(() => updateDraft(locked, { reset: "options" })).toThrow(TypeError);
  expect(() => updateDraft(locked, { field: "count", value: 4 })).toThrow(
    TypeError
  );
});

it("requires review after bounds change and discards edits moved to a different form", () => {
  const draft = updateDraft(createDraft(documentFor()), {
    field: "count",
    value: 4
  });
  const replacement = documentFor();
  replacement.schema.properties.count = {
    type: "integer",
    title: "Count",
    maximum: 6
  };
  expect(
    getFormState(reconcileDraft(draft, replacement), "options").changed
  ).toBe(true);
  const moved = reconcileDraft(
    draft,
    parseStageDocument({
      ...replacement,
      layout: [{ ...replacement.layout[0], id: "newForm" }]
    })
  );
  expect(
    getFormState(updateDraft(moved, { accept: "newForm" }), "newForm").event
      ?.values.count
  ).toBe(0);
});

it("requires an affirmative value without initializing a confirmation from const", () => {
  const draft = createDraft(confirmationDocument());
  expect(getFormState(draft, "options")).toMatchObject({
    event: undefined,
    fields: [{ value: undefined, required: true, invalid: true }]
  });
  const rejected = updateDraft(draft, { field: "confirmed", value: false });
  expect(getFormState(rejected, "options").event).toBeUndefined();
  const confirmed = updateDraft(rejected, { field: "confirmed", value: true });
  expect(getFormState(confirmed, "options").event?.values).toEqual({
    confirmed: true
  });
  const reset = updateDraft(confirmed, { reset: "options" });
  expect(getFormState(reset, "options").event).toBeUndefined();
  expect(getFormState(reset, "options").fields[0].value).toBeUndefined();
});

it("accepts false for an ordinary required boolean", () => {
  const draft = createDraft(confirmationDocument(ordinaryBoolean));
  expect(getFormState(draft, "options").event).toBeUndefined();
  const answered = updateDraft(draft, { field: "confirmed", value: false });
  expect(getFormState(answered, "options").event?.values).toEqual({
    confirmed: false
  });
});

it("uses explicitly declared true data and defaults and omits disabled confirmation", () => {
  const doc = confirmationDocument();
  const draft = createDraft(
    parseStageDocument({ ...doc, data: { confirmed: true } })
  );
  const withDefault = createDraft(
    confirmationDocument({ ...confirmation, default: true })
  );
  expect(getFormState(draft, "options").event?.values).toEqual({
    confirmed: true
  });
  expect(getFormState(withDefault, "options").event?.values).toEqual({
    confirmed: true
  });
  const disabled = createDraft(
    confirmationDocument({ ...confirmation, default: true }, true, true)
  );
  expect(getFormState(disabled, "options").event?.values).toEqual({});
  expect(() =>
    updateDraft(disabled, { field: "confirmed", value: false })
  ).toThrow(TypeError);
});

it("omits an absent optional confirmation and rejects an explicit false draft", () => {
  const draft = createDraft(confirmationDocument(confirmation, false));
  expect(getFormState(draft, "options").event?.values).toEqual({});
  const rejected = updateDraft(draft, { field: "confirmed", value: false });
  expect(getFormState(rejected, "options").event).toBeUndefined();
  const cleared = updateDraft(rejected, {
    field: "confirmed",
    value: undefined
  });
  expect(getFormState(cleared, "options").event?.values).toEqual({});
});

it.each([
  ["an ordinary boolean", ordinaryBoolean, true],
  ["an optional confirmation", confirmation, false]
] as const)(
  "drops an earlier affirmative edit on %s before requiring confirmation",
  (_, property, required) => {
    const draft = updateDraft(
      createDraft(confirmationDocument(property, required)),
      { field: "confirmed", value: true }
    );
    const next = reconcileDraft(draft, confirmationDocument());
    expect(getFormState(next, "options").changed).toBe(true);
    const reviewed = updateDraft(next, { accept: "options" });
    expect(getFormState(reviewed, "options").event).toBeUndefined();
    expect(getFormState(reviewed, "options").fields[0].value).toBeUndefined();
    const renewed = updateDraft(reviewed, { field: "confirmed", value: true });
    expect(getFormState(renewed, "options").event?.values).toEqual({
      confirmed: true
    });
  }
);

it("uses fresh initial data when a definition begins requiring confirmation", () => {
  const draft = updateDraft(
    createDraft(confirmationDocument(ordinaryBoolean)),
    { field: "confirmed", value: false }
  );
  const next = reconcileDraft(
    draft,
    parseStageDocument({
      ...confirmationDocument(),
      data: { confirmed: true }
    })
  );
  expect(getFormState(next, "options").event).toBeUndefined();
  const reviewed = updateDraft(next, { accept: "options" });
  expect(getFormState(reviewed, "options").event?.values).toEqual({
    confirmed: true
  });
});

it("keeps multiline edits through review and validates their code-point length", () => {
  const source = confirmationDocument({
    type: "string",
    title: "Notes",
    minLength: 3,
    maxLength: 4
  });
  const multiline = parseStageDocument({
    ...source,
    layout: [
      {
        ...source.layout[0],
        fields: [{ ref: "#/properties/confirmed", multiline: true }]
      }
    ]
  });
  const draft = createDraft(multiline);
  expect(getFormState(draft, "options").fields[0].multiline).toBe(true);
  for (const value of ["😀\n", "😀\nabc"]) {
    expect(
      getFormState(updateDraft(draft, { field: "confirmed", value }), "options")
        .event
    ).toBeUndefined();
  }
  const edited = updateDraft(draft, { field: "confirmed", value: "😀\nab" });
  expect(getFormState(edited, "options").event?.values).toEqual({
    confirmed: "😀\nab"
  });
  const next = reconcileDraft(edited, source);
  expect(getFormState(next, "options").event).toBeUndefined();
  const reviewed = updateDraft(next, { accept: "options" });
  expect(getFormState(reviewed, "options").event?.values).toEqual({
    confirmed: "😀\nab"
  });
});

const labelDocument = (constraints: Record<string, unknown>) =>
  parseStageDocument({
    ...example,
    events: ["save"],
    schema: {
      ...example.schema,
      properties: {
        label: { type: "string", title: "Label", ...constraints }
      },
      required: ["label"]
    },
    data: {},
    layout: [
      {
        type: "form",
        id: "label-form",
        title: "Label",
        event: "save",
        submit: "Save",
        fields: [{ ref: "#/properties/label" }]
      }
    ]
  });

it("requires review when a replacement changes a text pattern", () => {
  const draft = updateDraft(
    createDraft(labelDocument({ pattern: "[A-Z][0-9]" })),
    { field: "label", value: "A1" }
  );
  const unchanged = reconcileDraft(
    draft,
    labelDocument({ pattern: "[A-Z][0-9]" })
  );
  expect(getFormState(unchanged, "label-form").event?.values).toEqual({
    label: "A1"
  });

  const replacement = labelDocument({ pattern: "^A[0-9]$" });
  const next = reconcileDraft(draft, replacement);
  expect(getFormState(next, "label-form").changed).toBe(true);
  expect(getFormState(next, "label-form").event).toBeUndefined();
  const reviewed = updateDraft(next, { accept: "label-form" });
  expect(getFormState(reviewed, "label-form").event?.values).toEqual({
    label: "A1"
  });
});

describe("composed string length constraints in drafts", () => {
  const property = {
    maxLength: 6,
    allOf: [{ minLength: 1 }],
    anyOf: [{ maxLength: 1 }, { minLength: 3, maxLength: 4 }, { minLength: 4 }]
  };

  it.each([
    ["🌿", true],
    ["🍃a", false],
    ["🌿ab", true],
    ["🌿abc", true],
    ["🌿abcde", true],
    ["🌿abcdef", false]
  ])(
    "submits %j only at an allowed Unicode code-point length",
    (value, allowed) => {
      const draft = updateDraft(createDraft(labelDocument(property)), {
        field: "label",
        value
      });
      expect(getFormState(draft, "label-form").event?.values.label).toBe(
        allowed ? value : undefined
      );
    }
  );

  it("keeps edits ready to submit when only examples change", () => {
    const draft = updateDraft(createDraft(labelDocument(property)), {
      field: "label",
      value: "leaf"
    });
    const next = reconcileDraft(
      draft,
      labelDocument({ ...property, examples: ["oak"] })
    );
    expect(getFormState(next, "label-form").changed).toBe(false);
    expect(getFormState(next, "label-form").event?.values).toEqual({
      label: "leaf"
    });
  });

  it("keeps edits ready to submit after reordering or duplicating length branches", () => {
    const draft = updateDraft(createDraft(labelDocument(property)), {
      field: "label",
      value: "leaf"
    });
    const equivalent = labelDocument({
      ...property,
      allOf: [{ maxLength: 6, minLength: 1 }],
      anyOf: [
        { minLength: 4 },
        { maxLength: 1 },
        { minLength: 3, maxLength: 4 },
        { maxLength: 1 }
      ]
    });
    const next = reconcileDraft(draft, equivalent);
    expect(getFormState(next, "label-form").changed).toBe(false);
    expect(getFormState(next, "label-form").event?.values).toEqual({
      label: "leaf"
    });
  });

  it("keeps submission available when equivalent length ranges are combined", () => {
    const draft = updateDraft(createDraft(labelDocument(property)), {
      field: "label",
      value: "leaf"
    });
    const next = reconcileDraft(
      draft,
      labelDocument({
        minLength: 1,
        maxLength: 6,
        anyOf: [{ maxLength: 1 }, { minLength: 3 }]
      })
    );
    expect(getFormState(next, "label-form").event?.values).toEqual({
      label: "leaf"
    });
  });

  it("requires review when allowed lengths change even if an edit remains valid", () => {
    const draft = updateDraft(createDraft(labelDocument(property)), {
      field: "label",
      value: "leaf"
    });
    const replacement = labelDocument({
      ...property,
      allOf: [{ minLength: 4 }]
    });
    const next = reconcileDraft(draft, replacement);
    expect(getFormState(next, "label-form").changed).toBe(true);
    expect(getFormState(next, "label-form").event).toBeUndefined();
    const reviewed = updateDraft(next, { accept: "label-form" });
    expect(getFormState(reviewed, "label-form").event?.values).toEqual({
      label: "leaf"
    });
    const edited = updateDraft(reviewed, { field: "label", value: "oak" });
    expect(getFormState(edited, "label-form").event).toBeUndefined();
  });
});

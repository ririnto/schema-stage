import { z } from "zod";

import type {
  StageCondition,
  StageDocument,
  StageEvent,
  StageNode,
  StageProperty,
  StageValue,
  StageValues,
} from "./contract.js";

type Form = Extract<StageNode, { type: "form" }> & {
  conditions: StageCondition[];
};

export interface StageDraft {
  readonly document: StageDocument;
  readonly values: Readonly<Record<string, StageValue | undefined>>;
  readonly forms: ReadonlyMap<string, Form>;
  readonly changed: ReadonlySet<string>;
}

const timestamp = z.iso.datetime({ offset: true }).regex(/T\d{2}:\d{2}:\d{2}/u);

const parseString = (
  property: Extract<StageProperty, { type: "string" }>,
  value: unknown
) => {
  if (typeof value !== "string") {
    return;
  }
  if (property.format === "date-time") {
    return timestamp.safeParse(value).success ? value : undefined;
  }
  const { length } = [...value];
  return length >= (property.minLength ?? 0) &&
    length <= (property.maxLength ?? Infinity)
    ? value
    : undefined;
};

export const parseFieldValue = (
  property: StageProperty,
  value: unknown
): StageValue | undefined => {
  if (property.type === "boolean") {
    return typeof value === "boolean" ? value : undefined;
  }
  if (
    property.oneOf &&
    !property.oneOf.some((option) => option.const === value)
  ) {
    return undefined;
  }
  if (property.type === "string") {
    return parseString(property, value);
  }
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (property.type === "integer" && !Number.isSafeInteger(value))
  ) {
    return undefined;
  }
  return value >= (property.minimum ?? -Infinity) &&
    value <= (property.maximum ?? Infinity)
    ? value
    : undefined;
};

export const propertyName = (ref: string) => ref.slice("#/properties/".length);

export const resolveValue = (
  draft: StageDraft,
  input: StageValue | { ref: string }
) =>
  typeof input === "object" ? draft.values[propertyName(input.ref)] : input;

export const matchesCondition = (draft: StageDraft, when?: StageCondition) =>
  !when || resolveValue(draft, when) === when.const;

export const createDraft = (document: StageDocument): StageDraft => {
  const values: StageValues = { ...document.data };
  const forms = new Map<string, Form>();
  const collect = (nodes: StageNode[], ancestors: StageCondition[]) => {
    for (const node of nodes) {
      const conditions = node.when ? [...ancestors, node.when] : ancestors;
      if (node.type === "form") {
        forms.set(node.id, { ...node, conditions });
      } else if (node.type === "group") {
        collect(node.children, conditions);
      }
    }
  };
  collect(document.layout, []);
  for (const [name, property] of Object.entries(document.schema.properties)) {
    if (values[name] === undefined && property.default !== undefined) {
      values[name] = property.default;
    }
  }
  return { document, values, forms, changed: new Set() };
};

const visible = (draft: StageDraft, form: Form) =>
  form.conditions.every((condition) => matchesCondition(draft, condition));

const fieldsChanged = (draft: StageDraft, next: StageDraft, form: Form) => {
  const before = draft.forms.get(form.id);
  if (
    !before ||
    before.event !== form.event ||
    before.fields.length !== form.fields.length ||
    visible(draft, before) !== visible(next, form)
  ) {
    return true;
  }
  const previous = new Map(before.fields.map((field) => [field.ref, field]));
  return form.fields.some((field) => {
    const prior = previous.get(field.ref);
    return (
      !prior ||
      prior.when?.ref !== field.when?.ref ||
      prior.when?.const !== field.when?.const ||
      matchesCondition(draft, prior.when) !== matchesCondition(next, field.when)
    );
  });
};

export const reconcileDraft = (
  draft: StageDraft,
  document: StageDocument
): StageDraft => {
  if (draft.document === document) {
    return draft;
  }
  const fresh = createDraft(document);
  if (draft.document.id !== document.id) {
    return fresh;
  }
  const values = { ...fresh.values };
  const previous = new Set<string>();
  for (const form of draft.forms.values()) {
    for (const field of form.fields) {
      previous.add(field.ref);
    }
  }
  for (const form of fresh.forms.values()) {
    for (const { ref } of form.fields) {
      if (previous.has(ref)) {
        const name = propertyName(ref);
        values[name] = draft.values[name];
      }
    }
  }
  const changed = new Set<string>();
  const next = { ...fresh, values, changed };
  for (const form of next.forms.values()) {
    if (draft.changed.has(form.id) || fieldsChanged(draft, next, form)) {
      changed.add(form.id);
    }
  }
  return next;
};

export const updateDraft = (
  draft: StageDraft,
  edit: { field: string; value: StageValue | undefined } | { accept: string }
): StageDraft => {
  if ("accept" in edit) {
    const changed = new Set(draft.changed);
    changed.delete(edit.accept);
    return { ...draft, changed };
  }
  if (!Object.hasOwn(draft.document.schema.properties, edit.field)) {
    throw new TypeError("Unknown field.");
  }
  return { ...draft, values: { ...draft.values, [edit.field]: edit.value } };
};

export const getFormState = (draft: StageDraft, id: string) => {
  const form = draft.forms.get(id);
  if (!form) {
    throw new TypeError("Unknown form.");
  }
  const { properties, required } = draft.document.schema;
  const values: StageValues = {};
  const fields = form.fields
    .filter((field) => matchesCondition(draft, field.when))
    .map((field) => {
      const name = propertyName(field.ref);
      const property = properties[name];
      const value = draft.values[name];
      const parsed = parseFieldValue(property, value);
      const mandatory = required?.includes(name) ?? false;
      const invalid =
        (mandatory && (value === undefined || value === "")) ||
        (value !== undefined && parsed === undefined);
      if (parsed !== undefined) {
        values[name] = parsed;
      }
      return { name, property, value, required: mandatory, invalid };
    });
  const changed = draft.changed.has(id);
  const event: Extract<StageEvent, { type: "submit" }> | undefined =
    changed || !visible(draft, form) || fields.some((field) => field.invalid)
      ? undefined
      : { type: "submit", event: form.event, source: id, values };
  return { fields, changed, event };
};

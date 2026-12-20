import { timestamp } from "./contract.js";
import type {
  StageCondition,
  StageDocument,
  StageEvent,
  StageNode,
  StageProperty,
  StageValue,
  StageValues,
  TextProperty
} from "./contract.js";
import {
  matchesTextLength,
  textLengthConstraintsChanged
} from "./text-length.js";

type Form = Extract<StageNode, { type: "form" }> & {
  conditions: StageCondition[];
};

export interface StageDraft {
  readonly document: StageDocument;
  readonly values: Readonly<Record<string, StageValue | undefined>>;
  readonly forms: ReadonlyMap<string, Form>;
  readonly edited?: ReadonlySet<string>;
  readonly changed: ReadonlySet<string>;
}

const parseBoolean = (
  property: Extract<StageProperty, { type: "boolean" }>,
  value: unknown
) =>
  value === true || (value === false && property.const !== true)
    ? value
    : undefined;

export const compileTextPattern = (pattern: string): RegExp | undefined => {
  try {
    return new RegExp(pattern, "u");
  } catch {
    return undefined;
  }
};

export const parseFieldValue = (
  property: StageProperty,
  value: unknown
): StageValue | undefined => {
  if ("oneOf" in property) {
    return property.oneOf.find((option) => option.const === value)?.const;
  }
  if (property.type === "boolean") {
    return parseBoolean(property, value);
  }
  if ("format" in property) {
    return timestamp.safeParse(value).data;
  }
  if (property.type === "string") {
    if (typeof value !== "string") {
      return undefined;
    }
    const { length } = value.match(/./gsu) ?? [];
    return matchesTextLength(property, length) &&
      (property.pattern === undefined ||
        compileTextPattern(property.pattern)?.test(value) === true)
      ? value
      : undefined;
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

export const propertyName = (ref: string) =>
  ref.slice("#/properties/".length).replaceAll("~1", "/").replaceAll("~0", "~");

export const resolveValue = (
  draft: StageDraft,
  input: StageValue | { ref: string }
) =>
  typeof input === "object" ? draft.values[propertyName(input.ref)] : input;

export const matchesCondition = (draft: StageDraft, when?: StageCondition) =>
  !when || resolveValue(draft, when) === when.const;

const formEntries = function* formEntries(
  nodes: readonly StageNode[],
  ancestors: StageCondition[]
): Generator<readonly [string, Form], void> {
  for (const node of nodes) {
    const conditions = node.when ? [...ancestors, node.when] : ancestors;
    if (node.type === "form") {
      yield [node.id, { ...node, conditions }];
    } else if (node.type === "group") {
      yield* formEntries(node.children, conditions);
    }
  }
};

export const createDraft = (document: StageDocument): StageDraft => {
  const values: StageValues = { ...document.data };
  const forms = new Map(formEntries(document.layout, []));
  for (const [name, property] of Object.entries(document.schema.properties)) {
    if (values[name] === undefined && property.default !== undefined) {
      values[name] = property.default;
    }
  }
  return { document, values, forms, changed: new Set() };
};

const visible = (draft: StageDraft, form: Form) =>
  form.conditions.every((condition) => matchesCondition(draft, condition));

const initial = (document: StageDocument, name: string) =>
  document.data[name] ?? document.schema.properties[name].default;

const isTextProperty = (property: StageProperty): property is TextProperty =>
  property.type === "string" && !("format" in property || "oneOf" in property);

const constraintsChanged = (
  oldProperty: StageProperty,
  property: StageProperty
) => {
  if (isTextProperty(oldProperty) && isTextProperty(property)) {
    return (
      oldProperty.pattern !== property.pattern ||
      textLengthConstraintsChanged(oldProperty, property)
    );
  }
  return (
    oldProperty.type !== property.type ||
    ("minimum" in oldProperty ? oldProperty.minimum : undefined) !==
      ("minimum" in property ? property.minimum : undefined) ||
    ("maximum" in oldProperty ? oldProperty.maximum : undefined) !==
      ("maximum" in property ? property.maximum : undefined) ||
    "const" in oldProperty !== "const" in property ||
    "format" in oldProperty !== "format" in property ||
    "oneOf" in oldProperty !== "oneOf" in property
  );
};

const choicesChanged = (
  before: StageProperty,
  after: StageProperty,
  value: StageValue | undefined
) => {
  if (!("oneOf" in before && "oneOf" in after)) {
    return false;
  }
  const choices = new Set<StageValue>(
    after.oneOf.map((option) => option.const)
  );
  if (value !== undefined && !choices.has(value)) {
    return false;
  }
  return (
    choices.size !== before.oneOf.length ||
    before.oneOf.some((option) => !choices.has(option.const))
  );
};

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
    const name = propertyName(field.ref);
    const oldSchema = draft.document.schema;
    const { schema } = next.document;
    const oldProperty = oldSchema.properties[name];
    const property = schema.properties[name];
    return (
      !prior ||
      (prior.timeZone ?? "UTC") !== (field.timeZone ?? "UTC") ||
      Boolean(prior.multiline) !== Boolean(field.multiline) ||
      Boolean(prior.disabled) !== Boolean(field.disabled) ||
      initial(draft.document, name) !== initial(next.document, name) ||
      constraintsChanged(oldProperty, property) ||
      choicesChanged(oldProperty, property, next.values[name]) ||
      Boolean(oldSchema.required?.includes(name)) !==
        Boolean(schema.required?.includes(name)) ||
      prior.when?.ref !== field.when?.ref ||
      prior.when?.const !== field.when?.const ||
      matchesCondition(draft, prior.when) !== matchesCondition(next, field.when)
    );
  });
};

const requiresFreshConfirmation = (
  before: StageDocument["schema"],
  after: StageDocument["schema"],
  name: string
) => {
  const previous = before.properties[name];
  const next = after.properties[name];
  return (
    next.type === "boolean" &&
    next.const === true &&
    (previous.type !== "boolean" ||
      previous.const !== true ||
      (after.required?.includes(name) === true &&
        before.required?.includes(name) !== true))
  );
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
  const edited = new Set<string>();
  for (const form of fresh.forms.values()) {
    const previous = new Set(
      draft.forms.get(form.id)?.fields.map(({ ref }) => ref)
    );
    for (const { ref } of form.fields) {
      if (!previous.has(ref)) {
        continue;
      }
      const name = propertyName(ref);
      if (
        requiresFreshConfirmation(draft.document.schema, document.schema, name)
      ) {
        continue;
      }
      const property = document.schema.properties[name];
      const oldProperty = draft.document.schema.properties[name];
      if (draft.edited?.has(name) === true) {
        edited.add(name);
      }
      if (
        edited.has(name) ||
        ("oneOf" in oldProperty &&
          "oneOf" in property &&
          draft.values[name] !== undefined &&
          (parseFieldValue(property, draft.values[name]) === undefined ||
            draft.values[name] !== initial(draft.document, name)))
      ) {
        values[name] = draft.values[name];
      }
    }
  }
  const changed = new Set<string>();
  const next = { ...fresh, values, changed, edited };
  for (const form of next.forms.values()) {
    if (draft.changed.has(form.id) || fieldsChanged(draft, next, form)) {
      changed.add(form.id);
    }
  }
  return next;
};

export const updateDraft = (
  draft: StageDraft,
  edit:
    | { field: string; value: StageValue | undefined }
    | { accept: string }
    | { reset: string }
): StageDraft => {
  if ("field" in edit) {
    for (const form of draft.forms.values()) {
      const field = form.fields.find(
        ({ ref }) => propertyName(ref) === edit.field
      );
      if (
        field &&
        form.disabled !== true &&
        field.disabled !== true &&
        visible(draft, form) &&
        matchesCondition(draft, field.when)
      ) {
        return {
          ...draft,
          edited: new Set(draft.edited).add(edit.field),
          values: { ...draft.values, [edit.field]: edit.value }
        };
      }
    }
    throw new TypeError("Unknown or inactive field.");
  }
  const form = draft.forms.get("reset" in edit ? edit.reset : edit.accept);
  if (!form || form.disabled === true || !visible(draft, form)) {
    throw new TypeError("Unknown or inactive form.");
  }
  if ("reset" in edit) {
    if (form.reset === undefined) {
      throw new TypeError("Reset is not enabled.");
    }
    const values = { ...draft.values };
    const edited = new Set(draft.edited);
    for (const { ref } of form.fields) {
      const name = propertyName(ref);
      values[name] = initial(draft.document, name);
      edited.delete(name);
    }
    return { ...draft, values, edited };
  }
  const changed = new Set(draft.changed);
  changed.delete(form.id);
  return { ...draft, changed };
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
      const mandatory =
        field.disabled !== true && Boolean(required?.includes(name));
      const invalid =
        field.disabled !== true &&
        ((mandatory && (value === undefined || value === "")) ||
          (value !== undefined && parsed === undefined));
      if (field.disabled !== true && parsed !== undefined) {
        values[name] = parsed;
      }
      return {
        name,
        property,
        value,
        required: mandatory,
        invalid,
        timeZone: field.timeZone,
        multiline: field.multiline,
        disabled: form.disabled === true || field.disabled === true
      };
    });
  const changed = draft.changed.has(id);
  const event: Extract<StageEvent, { type: "submit" }> | undefined =
    form.disabled === true ||
    form.submitDisabled === true ||
    changed ||
    !visible(draft, form) ||
    fields.some((field) => field.invalid)
      ? undefined
      : { type: "submit", event: form.event, source: id, values };
  return { fields, changed, event };
};
